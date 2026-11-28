import type { SurveyDraft } from '../pages/home/create-survey/create-survey';

export type SurveyAnswers = Record<number, number[]>;

export interface SurveyResults {
    participants: number;
    counts: Record<number, Record<number, number>>;
}

export function validSurveyAnswers(survey: SurveyDraft, value: unknown): value is SurveyAnswers {
    if (!value || typeof value !== 'object' || Array.isArray(value) || !survey.questions.length
        || Object.keys(value).length !== survey.questions.length) return false;

    const answers = value as SurveyAnswers;
    return survey.questions.every(question => {
        const selected = answers[question.id];
        return Array.isArray(selected) && selected.length > 0 && (question.multiple || selected.length === 1)
            && new Set(selected).size === selected.length
            && selected.every(id => question.answers.some(answer => answer.id === id));
    });
}

export function countSurveyResponse(results: SurveyResults, answers: SurveyAnswers): void {
    results.participants++;
    for (const [question, selected] of Object.entries(answers)) {
        const counts = results.counts[Number(question)] ??= {};
        for (const id of selected) {
            counts[id] = (counts[id] ?? 0) + 1;
        }
    }
}
