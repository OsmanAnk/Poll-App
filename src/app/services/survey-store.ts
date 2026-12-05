import { Injectable, inject, signal } from '@angular/core';
import { SurveyDraft } from '../pages/home/create-survey/create-survey';
import { createDemoSurveys, DemoSurveyResponses } from './demo-surveys';
import { Supabase } from './supabase';
import { surveyHasEnded } from './survey-deadline';
import { countSurveyResponse, validSurveyAnswers, type SurveyAnswers, type SurveyResults } from './survey-results';

interface SurveyRow {
    id: number;
    name: string;
    description: string | null;
    end_date: string | null;
    category: string;
    questions: (SurveyDraft['questions'][number] & { position: number })[];
}

const votePageSize = 500;
const publishFailureMessage = 'Your survey couldn’t be published. Your draft is still here. Please try again.';

function mapSurvey(row: SurveyRow): SurveyDraft {
    return {
        id: row.id,
        name: row.name,
        description: row.description ?? '',
        endDate: row.end_date ?? '',
        category: row.category,
        questions: [...row.questions].sort((a, b) => a.position - b.position).map(question => ({
            id: question.id,
            text: question.text,
            multiple: question.multiple,
            answers: question.answers ?? [],
        })),
    };
}

@Injectable({ providedIn: 'root' })
export class SurveyStore {
    private readonly supabase = inject(Supabase);
    private readonly demoSurveys = createDemoSurveys();
    private readonly demoResponses = new DemoSurveyResponses();
    readonly surveys = signal<SurveyDraft[]>(this.demoSurveys);
    readonly currentSurvey = signal<SurveyDraft | null>(null);
    readonly loading = signal(false);
    readonly loadError = signal('');
    private readonly localSurveys = new Map<number, SurveyDraft>();

    async loadSurveys(): Promise<void> {
        if (this.loading()) return;
        this.loading.set(true);
        this.loadError.set('');
        try {
            const { data, error } = await this.supabase.client
                .from('surveys')
                .select('id, name, description, end_date, category, questions(id, text, multiple, answers, position)')
                .order('created_at', { ascending: false });
            if (error) throw error;
            const surveys = (data as SurveyRow[]).map(mapSurvey);
            this.surveys.set([...this.localSurveys.values(), ...surveys, ...this.demoSurveys]);
        } catch {
            this.loadError.set('Published surveys could not be loaded. Please try again.');
        } finally {
            this.loading.set(false);
        }
    }

    async getSurvey(id: number): Promise<SurveyDraft | null> {
        const cached = this.surveys().find(survey => survey.id === id);
        if (cached) return cached;
        if (id < 1) return null;
        const { data, error } = await this.supabase.client
            .from('surveys')
            .select('id, name, description, end_date, category, questions(id, text, multiple, answers, position)')
            .eq('id', id)
            .maybeSingle();
        if (error) throw error;
        return data ? mapSurvey(data as SurveyRow) : null;
    }

    async submitResponse(survey: SurveyDraft, requestId: string, answers: SurveyAnswers): Promise<SurveyAnswers> {
        if (surveyHasEnded(survey.endDate)) throw new Error('Voting is closed for this survey.');
        if (survey.id < 0) return this.demoResponses.save(survey, requestId, answers);
        if (!validSurveyAnswers(survey, answers)) throw new Error('Invalid survey response.');

        const { error } = await this.supabase.client.from('survey_votes').insert({
            request_id: requestId, survey_id: survey.id, answers,
        });
        if (!error) return answers;
        if (error.code !== '23505') throw error;

        const { data, error: lookupError } = await this.supabase.client.from('survey_votes').select('answers')
            .eq('request_id', requestId).eq('survey_id', survey.id).maybeSingle();
        if (lookupError) throw lookupError;
        if (!data || !validSurveyAnswers(survey, data.answers)) throw error;
        return data.answers;
    }

    async getResults(survey: SurveyDraft, signal: AbortSignal): Promise<SurveyResults> {
        if (survey.id < 0) return this.demoResponses.results(survey);

        const results: SurveyResults = { participants: 0, counts: {} };
        let cursor: string | undefined;
        do {
            signal.throwIfAborted();
            let query = this.supabase.client.from('survey_votes').select('request_id, answers')
                .eq('survey_id', survey.id).order('request_id').limit(votePageSize).abortSignal(signal);
            if (cursor) query = query.gt('request_id', cursor);
            const { data, error } = await query;
            if (error) throw error;
            for (const vote of data) {
                if (validSurveyAnswers(survey, vote.answers)) countSurveyResponse(results, vote.answers);
            }
            cursor = data.at(-1)?.request_id;
        } while (cursor);
        return results;
    }

    async createSurvey(draft: SurveyDraft): Promise<SurveyDraft> {
        const { data: survey, error } = await this.supabase.client.from('surveys').insert({
            name: draft.name.trim(),
            description: draft.description.trim(),
            end_date: draft.endDate || null,
            category: draft.category,
        }).select('id').single();
        if (error) {
            throw new Error(publishFailureMessage, { cause: error });
        }
        try {
            const { data: questions, error: questionsError } = await this.supabase.client.from('questions')
                .insert(draft.questions.map((question, position) => ({
                    survey_id: survey.id,
                    text: question.text.trim(),
                    multiple: question.multiple,
                    answers: question.answers.map(answer => ({ ...answer, text: answer.text.trim() })),
                    position,
                })))
                .select('id, text, multiple, answers, position');
            if (questionsError) throw questionsError;
            const saved = mapSurvey({
                id: survey.id, name: draft.name.trim(), description: draft.description.trim(),
                end_date: draft.endDate || null, category: draft.category,
                questions: questions as SurveyRow['questions'],
            });
            this.surveys.update(surveys => [saved, ...surveys.filter(item => item.id !== saved.id)]);
            this.currentSurvey.set(saved);
            return saved;
        } catch (error) {
            // Remove only the parent created by this request, if the current user may do so.
            let cleanedUp = false;
            try {
                const { data: removed, error: cleanupError } = await this.supabase.client.from('surveys')
                    .delete().eq('id', survey.id).select('id');
                cleanedUp = !cleanupError && !!removed?.length;
            } catch {
                // Include the parent ID in the error details when cleanup fails.
            }
            if (cleanedUp) {
                throw new Error(publishFailureMessage, { cause: error });
            }
            throw new Error('Your survey was only partially saved. Your draft is still here.', {
                cause: { surveyId: survey.id, error },
            });
        }
    }

    addSurvey(survey: SurveyDraft): void {
        this.localSurveys.set(survey.id, survey);
        this.surveys.update(surveys => [survey, ...surveys]);
        this.currentSurvey.set(survey);
    }
}
