import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { signal } from '@angular/core';
import { vi } from 'vitest';
import { SingleSurvey } from './single-survey';
import { SurveyStore } from '../../services/survey-store';

describe('Survey routes', () => {
    const getSurvey = vi.fn();

    beforeEach(() => {
        getSurvey.mockReset();
        TestBed.configureTestingModule({ providers: [
            provideRouter([{ path: 'survey/:id', component: SingleSurvey }]),
            { provide: SurveyStore, useValue: {
                currentSurvey: signal(null), getSurvey,
                getResults: async () => ({ participants: 0, counts: {} }),
            } },
        ] });
    });

    it('loads a direct link and replaces questions and selections when opening another survey', async () => {
        getSurvey.mockImplementation(async (id: number) => ({
            id, name: `Survey ${id}`, description: '', category: 'Team Activities', endDate: '',
            questions: [{ id: id * 10, text: `Question ${id}`, multiple: false, answers: [{ id: 1, text: 'Yes' }] }],
        }));
        const harness = await RouterTestingHarness.create();
        const first = await harness.navigateByUrl('/survey/1', SingleSurvey);
        await harness.fixture.whenStable();
        harness.detectChanges();
        expect(harness.routeNativeElement?.textContent).toContain('Question 1');
        first.selectAnswer(first.survey()!.questions[0], 1);
        await harness.navigateByUrl('/survey/2', SingleSurvey);
        await harness.fixture.whenStable();
        harness.detectChanges();
        expect(getSurvey).toHaveBeenLastCalledWith(2);
        expect(harness.routeNativeElement?.textContent).toContain('Question 2');
        expect(harness.routeNativeElement?.textContent).not.toContain('Question 1');
        expect(first.selectedAnswers()).toEqual({});
    });

    it('shows a missing survey and allows retrying a failed request', async () => {
        getSurvey.mockRejectedValueOnce(new Error('Offline')).mockResolvedValueOnce(null);
        const harness = await RouterTestingHarness.create();
        const page = await harness.navigateByUrl('/survey/99', SingleSurvey);
        await harness.fixture.whenStable();
        harness.detectChanges();
        await vi.waitFor(() => {
            harness.detectChanges();
            expect(harness.routeNativeElement?.textContent).toContain('Survey could not be loaded');
        });
        page.retryLoading();
        harness.detectChanges();
        await harness.fixture.whenStable();
        harness.detectChanges();
        await vi.waitFor(() => {
            harness.detectChanges();
            expect(harness.routeNativeElement?.textContent).toContain('Survey not found');
        });
    });
});
