import type { SurveyDraft } from '../pages/home/create-survey/create-survey';
import { countSurveyResponse, validSurveyAnswers, type SurveyAnswers, type SurveyResults } from './survey-results';

const teamEventId = -1;

export function createDemoSurveys(): SurveyDraft[] {
    return [
        {
            id: teamEventId,
            name: 'Let’s Plan the Next Team Event Together',
            category: 'Team Activities',
            endDate: upcomingDate(3),
            description: 'Help us plan the next team event. Choose the date, location and activities that work best for you.',
            questions: [
                question(1, 'Which dates would work best for you?', ['Tuesday', 'Wednesday', 'Thursday', 'Friday'], true),
                question(2, 'Which location is more appealing to you?', ['At the office', 'At a restaurant', 'Outdoors', 'At an event venue']),
                question(3, 'Which activities would you prefer?', ['Team-building games', 'Dinner together', 'Outdoor activities', 'A creative workshop'], true),
                question(4, 'How long would you prefer the team event to be?', ['Less than two hours', 'Two to three hours', 'Half a day', 'A full day']),
            ],
        },
        {
            id: -2,
            name: 'Fit & wellness survey!',
            category: 'Health & Wellness',
            endDate: upcomingDate(7),
            description: 'Tell us which habits and activities would support your health and well-being.',
            questions: [
                question(1, 'How often do you exercise in a typical week?', ['Never', 'Once or twice', 'Three or four times', 'Five times or more']),
                question(2, 'Which wellness activities would you try?', ['Walking breaks', 'Stretching or yoga', 'Mindfulness', 'Nutrition workshops'], true),
            ],
        },
        {
            id: -3,
            name: 'Gaming habits and favorite games!',
            category: 'Gaming & Entertainment',
            endDate: upcomingDate(14),
            description: 'Share what you play, how often you play and which games you enjoy with friends.',
            questions: [
                question(1, 'How often do you play video games?', ['Daily', 'A few times a week', 'Occasionally', 'Never']),
                question(2, 'Which game genres do you enjoy?', ['Action and adventure', 'Strategy', 'Puzzle', 'Sports and racing'], true),
            ],
        },
    ];
}

function upcomingDate(days: number): string {
    const date = new Date();
    date.setDate(date.getDate() + days);
    return [date.getFullYear(), date.getMonth() + 1, date.getDate()]
        .map(part => String(part).padStart(2, '0')).join('-');
}

function question(id: number, text: string, options: string[], multiple = false): SurveyDraft['questions'][number] {
    return { id, text, multiple, answers: options.map((text, id) => ({ id, text })) };
}

function initialResults(id: number): SurveyResults {
    if (id !== teamEventId) return { participants: 0, counts: {} };
    return {
        participants: 10,
        counts: {
            1: { 0: 5, 1: 5, 2: 5, 3: 5 },
            2: { 0: 2, 1: 3, 2: 5, 3: 0 },
            3: { 0: 7, 1: 7, 2: 2, 3: 1 },
            4: { 0: 1, 1: 6, 2: 3, 3: 0 },
        },
    };
}

export class DemoSurveyResponses {
    private readonly sessionResponses = new Map<string, SurveyAnswers>();

    save(survey: SurveyDraft, requestId: string, answers: SurveyAnswers): SurveyAnswers {
        const key = this.prefix(survey.id) + requestId;
        const previous = this.read(key) ?? this.sessionResponses.get(key);
        if (previous) return previous;

        if (!validSurveyAnswers(survey, answers)) throw new Error('Invalid demo response.');
        try {
            localStorage.setItem(key, JSON.stringify(answers));
        } catch {
            this.sessionResponses.set(key, answers);
        }
        return answers;
    }

    results(survey: SurveyDraft): SurveyResults {
        const results = initialResults(survey.id);
        const prefix = this.prefix(survey.id);
        const responses = new Map(this.sessionResponses);
        try {
            for (const key of Object.keys(localStorage)) {
                if (!key.startsWith(prefix)) continue;
                const response = this.read(key);
                if (response) responses.set(key, response);
            }
        } catch {
            // Browser storage is optional for demo responses.
        }

        for (const [key, answers] of responses) {
            if (key.startsWith(prefix) && validSurveyAnswers(survey, answers)) countSurveyResponse(results, answers);
        }
        return results;
    }

    private prefix(id: number): string {
        return `poll-app:demo-response:${id}:`;
    }

    private read(key: string): SurveyAnswers | null {
        try {
            const raw = localStorage.getItem(key);
            const response = raw === null ? null : JSON.parse(raw);
            return response && typeof response === 'object' && !Array.isArray(response) ? response : null;
        } catch {
            return null;
        }
    }
}
