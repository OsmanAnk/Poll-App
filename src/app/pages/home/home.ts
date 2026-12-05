import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { CreateSurvey, SurveyDraft } from './create-survey/create-survey';
import { Header } from '../../layout/header/header';
import { surveyHasEnded, watchSurveyDate } from '../../services/survey-deadline';
import { SurveyStore } from '../../services/survey-store';

@Component({
  selector: 'app-home',
  imports: [CreateSurvey, Header, RouterLink],
  templateUrl: './home.html',
  styleUrls: ['./home.scss', './home-mobile.scss'],
})
export class Home implements OnInit {
  private readonly router = inject(Router);
  private readonly surveyStore = inject(SurveyStore);
  private readonly today = watchSurveyDate();
  readonly isCreateOpen = signal(false);
  readonly createdSurveys = this.surveyStore.surveys;
  readonly loading = this.surveyStore.loading;
  readonly loadError = this.surveyStore.loadError;
  readonly selectedStatus = signal<'active' | 'past'>('active');
  readonly isSortOpen = signal(false);
  readonly selectedCategory = signal('All Surveys');
  readonly visibleSurveys = computed(() => {
    const today = this.today();
    const category = this.selectedCategory();
    const showPast = this.selectedStatus() === 'past';
    return this.createdSurveys().filter(survey =>
      surveyHasEnded(survey.endDate, today) === showPast
      && (category === 'All Surveys' || survey.category === category));
  });
  readonly endingSoonSurveys = computed(() => {
    const today = this.today();
    return this.createdSurveys()
      .filter(survey => survey.endDate && !surveyHasEnded(survey.endDate, today))
      .sort((a, b) => a.endDate.localeCompare(b.endDate))
      .slice(0, 3);
  });

  ngOnInit(): void {
    void this.surveyStore.loadSurveys();
  }

  retryLoading(): void {
    void this.surveyStore.loadSurveys();
  }

  publishSurvey(survey: SurveyDraft): void {
    this.surveyStore.currentSurvey.set(survey);
    this.selectedCategory.set('All Surveys');
    this.isCreateOpen.set(false);
    void this.router.navigate(['/survey', survey.id]);
  }

  readonly categories = [
    'All Surveys',
    'Team Activities',
    'Health & Wellness',
    'Gaming & Entertainment',
    'Education & Learning',
    'Lifestyle & Preferences',
    'Technology & Innovation',
  ];

  closeSortOutside(event: Event, dropdown: HTMLElement): void {
    if (event.target instanceof Node && !dropdown.contains(event.target)) {
      this.isSortOpen.set(false);
    }
  }

  closeSortOnFocusOut(event: FocusEvent, dropdown: HTMLElement): void {
    if (!(event.relatedTarget instanceof Node) || !dropdown.contains(event.relatedTarget)) {
      this.isSortOpen.set(false);
    }
  }
}
