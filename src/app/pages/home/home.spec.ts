import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { vi } from 'vitest';
import { Home } from './home';
import { SurveyDraft } from './create-survey/create-survey';
import { localSurveyDate } from '../../services/survey-deadline';
import { SurveyStore } from '../../services/survey-store';

describe('Home', () => {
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

    it('filters the survey list by status and category', async () => {
        await TestBed.configureTestingModule({ imports: [Home], providers: [provideRouter([])] }).compileComponents();
        const store = TestBed.inject(SurveyStore);
        vi.spyOn(store, 'loadSurveys').mockResolvedValue();
        const survey: SurveyDraft = {
            id: 1, name: 'No deadline', description: '', endDate: '',
            category: 'Team Activities', questions: [],
        };
        store.surveys.set([
            survey,
            { ...survey, id: 2, name: 'Ends today', endDate: localSurveyDate() },
            { ...survey, id: 3, name: 'Past team survey', endDate: '2000-01-01' },
            { ...survey, id: 4, name: 'Past gaming survey', endDate: '2000-01-01', category: 'Gaming & Entertainment' },
        ]);
        const fixture = TestBed.createComponent(Home);
        fixture.detectChanges();
        const page: HTMLElement = fixture.nativeElement;
        const surveyNames = () => [...page.querySelectorAll('.surveyList h4')].map(title => title.textContent);
        expect(surveyNames()).toEqual(['No deadline', 'Ends today']);

        const past = page.querySelectorAll<HTMLButtonElement>('.surveyFilter')[1];
        past.click();
        fixture.detectChanges();
        expect(past.getAttribute('aria-pressed')).toBe('true');
        expect(surveyNames()).toEqual(['Past team survey', 'Past gaming survey']);

        fixture.componentInstance.selectedCategory.set('Gaming & Entertainment');
        fixture.detectChanges();
        expect(surveyNames()).toEqual(['Past gaming survey']);
    });
});
