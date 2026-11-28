import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { vi } from 'vitest';
import { Home } from './home';
import { SurveyDraft } from './create-survey/create-survey';
import { SurveyStore } from '../../services/survey-store';

describe('Home publishing', () => {
    it('keeps the published survey and opens its survey page', async () => {
        await TestBed.configureTestingModule({
            imports: [Home],
            providers: [provideRouter([])],
        }).compileComponents();
        const component = TestBed.createComponent(Home).componentInstance;
        const router = TestBed.inject(Router);
        const store = TestBed.inject(SurveyStore);
        const navigate = vi.spyOn(router, 'navigate').mockResolvedValue(true);
        const survey: SurveyDraft = {
            id: 1, name: 'Team event', description: '', endDate: '',
            category: 'Team Activities', questions: [],
        };
        component.isCreateOpen.set(true);
        store.surveys.set([survey]);

        component.publishSurvey(survey);

        expect(navigate).toHaveBeenCalledWith(['/survey', survey.id]);
        expect(store.currentSurvey()).toBe(survey);
        expect(component.createdSurveys()).toEqual([survey]);
        expect(component.isCreateOpen()).toBe(false);
    });
});
