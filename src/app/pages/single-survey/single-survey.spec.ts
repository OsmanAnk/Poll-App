import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { signal } from '@angular/core';
import { vi } from 'vitest';
import { localSurveyDate } from '../../services/survey-deadline';
import { SurveyStore } from '../../services/survey-store';
import { SurveyDraft } from '../home/create-survey/create-survey';
import { SingleSurvey } from './single-survey';

describe('SingleSurvey', () => {
    const getResults = vi.fn();
    const submitResponse = vi.fn();
    const survey: SurveyDraft = {
        id: 1, name: 'Team event', description: 'Choose a day together.',
        category: 'Team Activities', endDate: localSurveyDate(),
        questions: [{
            id: 2, text: 'Which day?', multiple: true,
            answers: [{ id: 3, text: 'Monday' }, { id: 4, text: 'Tuesday' }],
        }],
    };

    beforeEach(async () => {
        getResults.mockReset().mockResolvedValue({ participants: 0, counts: {} });
        submitResponse.mockReset();
        await TestBed.configureTestingModule({
            imports: [SingleSurvey],
            providers: [provideRouter([]), {
                provide: SurveyStore,
                useValue: { currentSurvey: signal(survey), getResults, submitResponse },
            }],
        }).compileComponents();
    });

    it('shows the published survey and its answers with zero percent before any votes', async () => {
        const fixture = TestBed.createComponent(SingleSurvey);
        fixture.detectChanges();
        await fixture.whenStable();
        fixture.detectChanges();
        const page: HTMLElement = fixture.nativeElement;

        expect(page.querySelector('h1')?.textContent).toBe('Team event');
        expect(page.textContent).toContain('Choose a day together.');
        expect(page.textContent).toContain(survey.endDate);
        expect(page.textContent).toContain('Category: Team Activities');
        expect(page.textContent).toContain('1. Which day?');
        expect(page.textContent).toContain('A. Monday');
        expect([...page.querySelectorAll('.resultPercentage')].map(row => row.textContent)).toEqual(['0%', '0%']);
        const answers = page.querySelectorAll<HTMLInputElement>('.surveyAnswer input');
        answers[0].click();
        answers[1].click();
        fixture.detectChanges();
        expect(fixture.componentInstance.selectedAnswers()[2]).toEqual([3, 4]);
        expect(page.querySelector('app-survey-header a')?.getAttribute('href')).toBe('/');
    });

    it('requires an answer, keeps the selection on failure and retries with the same request ID', async () => {
        const selection = { 2: [3, 4] };
        submitResponse.mockRejectedValueOnce(new Error('Offline')).mockResolvedValueOnce(selection);
        const fixture = TestBed.createComponent(SingleSurvey);
        fixture.detectChanges();
        const page: HTMLElement = fixture.nativeElement;
        const button = page.querySelector<HTMLButtonElement>('.surveyActions button')!;
        button.click();
        fixture.detectChanges();
        expect(page.textContent).toContain('Please answer every question.');
        expect(submitResponse).not.toHaveBeenCalled();

        page.querySelectorAll<HTMLInputElement>('.surveyAnswer input').forEach(input => input.click());
        button.click();
        await fixture.whenStable();
        fixture.detectChanges();
        expect(page.textContent).toContain('Your response could not be saved.');
        expect(fixture.componentInstance.selectedAnswers()).toEqual(selection);

        getResults.mockResolvedValue({ participants: 2, counts: { 2: { 3: 2, 4: 1 } } });
        button.click();
        await fixture.whenStable();
        fixture.detectChanges();
        const requestId = submitResponse.mock.calls[0][1];
        expect(submitResponse).toHaveBeenNthCalledWith(2, survey, requestId, selection);
        expect(page.textContent).toContain('Your response was saved.');
        expect(button.disabled).toBe(true);
        expect([...page.querySelectorAll('.resultPercentage')].map(row => row.textContent)).toEqual(['100%', '50%']);
    });

    it('disables voting at midnight after the end date while leaving results visible', async () => {
        vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'] });
        vi.setSystemTime(new Date(2026, 11, 5, 23, 59, 59));
        const fixture = TestBed.createComponent(SingleSurvey);
        try {
            const component = fixture.componentInstance;
            component.survey.set({ ...survey, endDate: '2026-12-05' });
            fixture.detectChanges();
            await Promise.resolve();
            const page: HTMLElement = fixture.nativeElement;
            const button = page.querySelector<HTMLButtonElement>('.surveyActions button')!;
            expect(button.disabled).toBe(false);
            page.querySelector<HTMLInputElement>('.surveyAnswer input')!.click();

            vi.advanceTimersByTime(1_000);
            fixture.detectChanges();
            expect(button.disabled).toBe(true);
            expect(button.textContent).toContain('Voting closed');
            expect(page.querySelector<HTMLFieldSetElement>('fieldset')?.disabled).toBe(true);
            expect(page.querySelectorAll('.resultPercentage')).toHaveLength(2);
            await component.completeSurvey();
            expect(submitResponse).not.toHaveBeenCalled();
        } finally {
            fixture.destroy();
            vi.useRealTimers();
        }
    });

    it('refreshes results automatically and stops polling when the page closes', async () => {
        vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
        const fixture = TestBed.createComponent(SingleSurvey);
        try {
            fixture.detectChanges();
            await fixture.whenStable();
            expect(getResults).toHaveBeenCalledTimes(1);
            getResults.mockResolvedValue({ participants: 1, counts: { 2: { 3: 1 } } });
            await vi.advanceTimersByTimeAsync(5_000);
            fixture.detectChanges();
            expect(fixture.nativeElement.textContent).toContain('100%');
            expect(fixture.nativeElement.textContent).toContain('0%');
            fixture.destroy();
            await vi.advanceTimersByTimeAsync(5_000);
            expect(getResults).toHaveBeenCalledTimes(2);
        } finally {
            vi.useRealTimers();
        }
    });

    it('replaces an answer for single choice and toggles answers for multiple choice', () => {
        const component = TestBed.createComponent(SingleSurvey).componentInstance;
        const single = { id: 1, text: 'Single choice', multiple: false, answers: [] };
        const multiple = { id: 2, text: 'Multiple choice', multiple: true, answers: [] };

        component.selectAnswer(single, 3);
        component.selectAnswer(single, 4);
        component.selectAnswer(multiple, 5);
        component.selectAnswer(multiple, 6);
        component.selectAnswer(multiple, 5);

        expect(component.selectedAnswers()[1]).toEqual([4]);
        expect(component.selectedAnswers()[2]).toEqual([6]);
    });
});
