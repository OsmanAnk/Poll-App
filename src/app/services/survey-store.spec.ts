import { TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import { SurveyStore } from './survey-store';
import { Supabase } from './supabase';

describe('SurveyStore loading', () => {
    const order = vi.fn();

    beforeEach(() => {
        order.mockReset();
        TestBed.configureTestingModule({
            providers: [{ provide: Supabase, useValue: {
                client: { from: () => ({ select: () => ({ order }) }) },
            } }],
        });
    });

    it('maps database fields, orders questions and preserves drafts created while loading', async () => {
        let finish!: (value: unknown) => void;
        order.mockReturnValue(new Promise(resolve => { finish = resolve; }));
        const store = TestBed.inject(SurveyStore);
        const request = store.loadSurveys();
        expect(store.loading()).toBe(true);
        const draft = { id: 100, name: 'Draft', description: '', endDate: '', category: 'Team Activities', questions: [] };
        store.addSurvey(draft);
        finish({ data: [{
            id: 1, name: 'Saved', description: null, end_date: null, category: 'Team Activities',
            questions: [
                { id: 3, text: 'Second', multiple: true, answers: null, position: 1 },
                { id: 2, text: 'First', multiple: false, answers: [{ id: 1, text: 'Yes' }], position: 0 },
            ],
        }], error: null });
        await request;
        expect(store.loading()).toBe(false);
        expect(store.surveys()[0]).toBe(draft);
        expect(store.surveys()[1]).toMatchObject({ description: '', endDate: '' });
        expect(store.surveys()[1].questions.map(question => question.text)).toEqual(['First', 'Second']);
        expect(store.surveys()[1].questions[1].answers).toEqual([]);
    });

    it('keeps existing surveys after an error and allows a successful retry', async () => {
        const store = TestBed.inject(SurveyStore);
        store.addSurvey({ id: 100, name: 'Draft', description: '', endDate: '', category: '', questions: [] });
        order.mockResolvedValueOnce({ data: null, error: { message: 'Access denied' } });
        await store.loadSurveys();
        expect(store.loadError()).toBeTruthy();
        expect(store.loading()).toBe(false);
        expect(store.surveys().map(survey => survey.id)).toEqual([100, -1, -2, -3]);
        order.mockResolvedValueOnce({ data: [], error: null });
        await store.loadSurveys();
        expect(store.loadError()).toBe('');
        expect(store.surveys().map(survey => survey.id)).toEqual([100, -1, -2, -3]);
    });

    it('opens example surveys and saves demo votes locally without Supabase', async () => {
        const store = TestBed.inject(SurveyStore);
        expect(store.surveys().map(survey => survey.name)).toEqual([
            'Let’s Plan the Next Team Event Together', 'Fit & wellness survey!', 'Gaming habits and favorite games!',
        ]);
        const [team, wellness, gaming] = store.surveys();
        expect(await store.getSurvey(-1)).toBe(team);
        expect(await store.getSurvey(-99)).toBeNull();
        const signal = new AbortController().signal;
        expect((await store.getResults(team, signal)).participants).toBe(10);
        expect(await store.getResults(wellness, signal)).toEqual({ participants: 0, counts: {} });

        const requestId = 'example-vote-test';
        try {
            await store.submitResponse(wellness, requestId, { 1: [0], 2: [1, 2] });
            await store.submitResponse(wellness, requestId, { 1: [1], 2: [1, 2] });
            expect(await store.getResults(wellness, signal)).toEqual({
                participants: 1, counts: { 1: { 0: 1 }, 2: { 1: 1, 2: 1 } },
            });
            expect(await store.getResults(gaming, signal)).toEqual({ participants: 0, counts: {} });
            expect(localStorage.getItem('poll-app:demo-response:-2:' + requestId)).toBe('{"1":[0],"2":[1,2]}');
            expect(order).not.toHaveBeenCalled();
        } finally {
            localStorage.removeItem('poll-app:demo-response:-2:' + requestId);
        }
    });
});

describe('SurveyStore voting', () => {
    const survey = {
        id: 42, name: 'Team event', description: '', endDate: '', category: 'Team Activities',
        questions: [{ id: 5, text: 'When?', multiple: false, answers: [{ id: 0, text: 'Monday' }, { id: 1, text: 'Tuesday' }] }],
    };
    const from = vi.fn();

    beforeEach(() => {
        from.mockReset();
        TestBed.configureTestingModule({ providers: [{ provide: Supabase, useValue: { client: { from } } }] });
    });

    it('saves a response and returns the original answers when retrying its request ID', async () => {
        const insert = vi.fn().mockResolvedValueOnce({ error: null }).mockResolvedValueOnce({ error: { code: '23505' } });
        const eq = vi.fn().mockReturnThis();
        const maybeSingle = vi.fn().mockResolvedValue({ data: { answers: { 5: [0] } }, error: null });
        from.mockReturnValue({ insert, select: () => ({ eq, maybeSingle }) });
        const store = TestBed.inject(SurveyStore);

        expect(await store.submitResponse(survey, 'first', { 5: [0] })).toEqual({ 5: [0] });
        expect(await store.submitResponse(survey, 'first', { 5: [1] })).toEqual({ 5: [0] });
        expect(from).toHaveBeenCalledWith('survey_votes');
        expect(insert).toHaveBeenCalledWith({ request_id: 'first', survey_id: 42, answers: { 5: [0] } });
        expect(eq.mock.calls).toEqual([['request_id', 'first'], ['survey_id', 42]]);
    });

    it('rejects votes for an expired survey before accessing Supabase', async () => {
        const store = TestBed.inject(SurveyStore);

        await expect(store.submitResponse({ ...survey, endDate: '2000-01-01' }, 'late', { 5: [0] }))
            .rejects.toThrow('Voting is closed');
        expect(from).not.toHaveBeenCalled();
    });

    it('counts valid rows across pages and ignores votes with invalid choices', async () => {
        const responses = [
            [{ request_id: 'first', answers: { 5: [0] } }],
            [{ request_id: 'second', answers: { 5: [1] } }, { request_id: 'third', answers: { 5: [99] } }],
            [],
        ];
        const page = vi.fn();
        const where = vi.fn();
        const abort = vi.fn();
        from.mockImplementation(() => {
            const response = Promise.resolve({ data: responses.shift(), error: null });
            return {
                select: vi.fn().mockReturnThis(), eq: where.mockReturnThis(), order: vi.fn().mockReturnThis(),
                limit: vi.fn().mockReturnThis(), abortSignal: abort.mockReturnThis(), gt: page.mockReturnThis(),
                then: response.then.bind(response),
            };
        });
        const signal = new AbortController().signal;
        expect(await TestBed.inject(SurveyStore).getResults(survey, signal)).toEqual({
            participants: 2, counts: { 5: { 0: 1, 1: 1 } },
        });
        expect(page.mock.calls).toEqual([['request_id', 'first'], ['request_id', 'third']]);
        expect(where).toHaveBeenCalledWith('survey_id', 42);
        expect(abort).toHaveBeenCalledWith(signal);
    });
});

describe('SurveyStore creation', () => {
    const parent = vi.fn();
    const questionRows = vi.fn();
    const insertParent = vi.fn();
    const insertQuestions = vi.fn();
    const cleanup = vi.fn();
    const draft = {
        id: 999, name: ' Team event ', description: '', endDate: '', category: 'Team Activities',
        questions: [{ id: 0, text: ' When? ', multiple: false, answers: [{ id: 1, text: ' Monday ' }, { id: 2, text: 'Tuesday' }] }],
    };

    beforeEach(() => {
        vi.resetAllMocks();
        insertParent.mockReturnValue({ select: () => ({ single: parent }) });
        insertQuestions.mockReturnValue({ select: questionRows });
        TestBed.configureTestingModule({ providers: [{ provide: Supabase, useValue: { client: {
            from: (table: string) => table === 'surveys'
                ? { insert: insertParent, delete: () => ({ eq: () => ({ select: cleanup }) }) }
                : { insert: insertQuestions },
        } } }] });
    });

    it('uses database IDs and only adds the survey after all questions have been saved', async () => {
        parent.mockResolvedValue({ data: { id: 42 }, error: null });
        questionRows.mockResolvedValue({ data: [{ ...draft.questions[0], id: 43, position: 0 }], error: null });
        const store = TestBed.inject(SurveyStore);
        const saved = await store.createSurvey(draft);
        expect(insertParent).toHaveBeenCalledWith({ name: 'Team event', description: '', end_date: null, category: 'Team Activities' });
        expect(insertQuestions).toHaveBeenCalledWith([expect.objectContaining({ survey_id: 42, text: 'When?', position: 0 })]);
        expect(saved.id).toBe(42);
        expect(saved.questions[0].id).toBe(43);
        expect(store.currentSurvey()).toBe(saved);
        expect(store.surveys().map(survey => survey.id)).toEqual([saved.id, -1, -2, -3]);
    });

    it('does not insert questions if inserting the survey is rejected', async () => {
        parent.mockResolvedValue({ data: null, error: { code: '42501' } });
        const store = TestBed.inject(SurveyStore);
        await expect(store.createSurvey(draft)).rejects.toMatchObject({
            message: 'Your survey couldn’t be published. Your draft is still here. Please try again.',
            cause: { code: '42501' },
        });
        expect(insertQuestions).not.toHaveBeenCalled();
        expect(store.surveys().map(survey => survey.id)).toEqual([-1, -2, -3]);
    });

    it('reports an incomplete parent if saving questions and cleanup are rejected', async () => {
        parent.mockResolvedValue({ data: { id: 42 }, error: null });
        questionRows.mockResolvedValue({ data: null, error: { code: '42501' } });
        cleanup.mockResolvedValue({ data: [], error: null });
        const store = TestBed.inject(SurveyStore);
        await expect(store.createSurvey(draft)).rejects.toMatchObject({
            message: 'Your survey was only partially saved. Your draft is still here.',
            cause: { surveyId: 42, error: { code: '42501' } },
        });
        expect(store.currentSurvey()).toBeNull();
        expect(store.surveys().map(survey => survey.id)).toEqual([-1, -2, -3]);
    });
});
