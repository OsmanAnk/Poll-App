import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { toSignal } from '@angular/core/rxjs-interop';
import { SurveyHeader } from '../../layout/survey-header/survey-header';
import { CreateSurvey, SurveyDraft } from '../home/create-survey/create-survey';
import { surveyHasEnded, watchSurveyDate } from '../../services/survey-deadline';
import type { SurveyAnswers, SurveyResults } from '../../services/survey-results';
import { SurveyStore } from '../../services/survey-store';

const resultsRefreshMs = 5_000;

@Component({
    selector: 'app-single-survey',
    imports: [SurveyHeader, CreateSurvey, RouterLink],
    templateUrl: './single-survey.html',
    styleUrl: './single-survey.scss',
})
export class SingleSurvey {
    private readonly surveyStore = inject(SurveyStore);
    private readonly router = inject(Router);
    private readonly params = toSignal(inject(ActivatedRoute).paramMap);
    private readonly today = watchSurveyDate();
    readonly isCreateOpen = signal(false);
    readonly survey = this.surveyStore.currentSurvey;
    readonly selectedAnswers = signal<SurveyAnswers>({});
    readonly submitting = signal(false);
    readonly submitted = signal(false);
    readonly votingClosed = computed(() => surveyHasEnded(this.survey()?.endDate ?? '', this.today()));
    readonly votingDisabled = computed(() => this.votingClosed() || this.submitting() || this.submitted());
    readonly submitError = signal('');
    readonly results = signal<SurveyResults | null>(null);
    readonly resultsError = signal(false);
    readonly resultsExpanded = signal(true);
    readonly loading = signal(false);
    readonly loadError = signal('');
    private readonly retry = signal(0);
    private readonly resultsRefresh = signal(0);
    private requestId: string | null = null;

    constructor() {
        effect(onCleanup => {
            const id = this.params()?.get('id');
            this.retry();
            if (!id) return;
            let active = true;
            onCleanup(() => { active = false; });
            this.survey.set(null);
            this.resetResponse();
            this.loadError.set('');
            this.loading.set(true);
            const numericId = Number(id);
            if (!Number.isSafeInteger(numericId) || numericId === 0) {
                this.loading.set(false);
                return;
            }
            void untracked(() => this.surveyStore.getSurvey(numericId))
                .then(survey => { if (active) this.survey.set(survey); })
                .catch(() => { if (active) this.loadError.set('Survey could not be loaded. Please try again.'); })
                .finally(() => { if (active) this.loading.set(false); });
        });

        effect(onCleanup => {
            const survey = this.survey();
            this.resultsRefresh();
            if (!survey) return;

            const controller = new AbortController();
            let fetching = false;
            const refresh = async () => {
                if (fetching) return;
                fetching = true;
                try {
                    const results = await this.surveyStore.getResults(survey, controller.signal);
                    if (controller.signal.aborted) return;
                    this.results.set(results);
                    this.resultsError.set(false);
                } catch {
                    if (!controller.signal.aborted) this.resultsError.set(true);
                } finally {
                    fetching = false;
                }
            };
            void refresh();
            const interval = setInterval(refresh, resultsRefreshMs);
            onCleanup(() => {
                clearInterval(interval);
                controller.abort();
            });
        });
    }

    retryLoading(): void {
        this.retry.update(value => value + 1);
    }

    refreshResults(): void {
        this.resultsRefresh.update(value => value + 1);
    }

    toggleResults(): void {
        this.resultsExpanded.update(expanded => !expanded);
    }

    resultPercentage(results: SurveyResults, questionId: number, answerId: number): number {
        if (results.participants === 0) return 0;
        const votes = results.counts[questionId]?.[answerId] ?? 0;
        return Math.round(100 * votes / results.participants);
    }

    answerLabel(index: number): string {
        return index < 26 ? String.fromCharCode(65 + index) : String(index + 1);
    }

    isAnswerSelected(questionId: number, answerId: number): boolean {
        return this.selectedAnswers()[questionId]?.includes(answerId) ?? false;
    }

    selectAnswer(question: SurveyDraft['questions'][number], answerId: number): void {
        this.selectedAnswers.update(selection => {
            const answers = selection[question.id] ?? [];
            const nextAnswers = question.multiple
                ? answers.includes(answerId) ? answers.filter(id => id !== answerId) : [...answers, answerId]
                : [answerId];
            return { ...selection, [question.id]: nextAnswers };
        });
    }

    async completeSurvey(): Promise<void> {
        const survey = this.survey();
        if (!survey || this.votingDisabled() || surveyHasEnded(survey.endDate)) return;

        const answers = this.selectedAnswers();
        if (!survey.questions.length || survey.questions.some(question => !answers[question.id]?.length)) {
            this.submitError.set('Please answer every question.');
            return;
        }

        this.submitError.set('');
        this.submitting.set(true);
        const requestId = this.requestId ??= crypto.randomUUID();
        try {
            const savedAnswers = await this.surveyStore.submitResponse(survey, requestId, answers);
            if (this.requestId !== requestId) return;
            this.selectedAnswers.set(savedAnswers);
            this.submitted.set(true);
            this.refreshResults();
        } catch {
            if (this.requestId === requestId) this.submitError.set('Your response could not be saved. Please try again.');
        } finally {
            if (this.requestId === requestId) this.submitting.set(false);
        }
    }

    publishSurvey(survey: SurveyDraft): void {
        this.surveyStore.currentSurvey.set(survey);
        this.resetResponse();
        this.isCreateOpen.set(false);
        void this.router.navigate(['/survey', survey.id]);
    }

    private resetResponse(): void {
        this.requestId = null;
        this.selectedAnswers.set({});
        this.submitting.set(false);
        this.submitted.set(false);
        this.submitError.set('');
        this.results.set(null);
        this.resultsError.set(false);
        this.resultsExpanded.set(true);
    }
}
