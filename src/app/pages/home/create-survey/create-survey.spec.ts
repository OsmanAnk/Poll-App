import { TestBed } from '@angular/core/testing';
import { CreateSurvey } from './create-survey';
import { SurveyStore } from '../../../services/survey-store';
import { vi } from 'vitest';

describe('CreateSurvey', () => {
  const createSurvey = vi.fn();
  beforeEach(async () => {
    createSurvey.mockReset();
    createSurvey.mockImplementation(async draft => ({ ...draft, id: 42 }));
    if (!HTMLDialogElement.prototype.showModal) {
      HTMLDialogElement.prototype.showModal = function () {
        this.setAttribute('open', '');
      };
    }
    if (!HTMLDialogElement.prototype.close) {
      HTMLDialogElement.prototype.close = function () {
        this.removeAttribute('open');
      };
    }
    await TestBed.configureTestingModule({ imports: [CreateSurvey], providers: [
      { provide: SurveyStore, useValue: { createSurvey } },
    ] }).compileComponents();
  });

  it('starts with a question and two answers and adds unique fields', () => {
    const component = TestBed.createComponent(CreateSurvey).componentInstance;
    expect(component.draft.questions.length).toBe(1);
    expect(component.draft.questions[0].answers.length).toBe(2);
    component.addAnswer(component.draft.questions[0]);
    component.addQuestion();
    const ids = component.draft.questions.flatMap(question =>
      [question.id, ...question.answers.map(answer => answer.id)]);
    expect(new Set(ids).size).toBe(ids.length);
    expect(component.draft.questions[0].answers.length).toBe(3);
  });

  it('clears the first question without removing fields or changing other questions', () => {
    const component = TestBed.createComponent(CreateSurvey).componentInstance;
    component.addQuestion();
    const firstQuestion = component.draft.questions[0];
    firstQuestion.text = 'Which day?';
    firstQuestion.multiple = true;
    component.addAnswer(firstQuestion);
    firstQuestion.answers.forEach(answer => answer.text = 'Monday');
    component.draft.questions[1].text = 'Which activity?';
    component.draft.name = 'Team survey';

    component.deleteQuestion(0);

    expect(component.draft.questions.length).toBe(2);
    expect(firstQuestion.text).toBe('');
    expect(firstQuestion.answers.map(answer => answer.text)).toEqual(['', '', '']);
    expect(firstQuestion.multiple).toBe(true);
    expect(component.draft.questions[1].text).toBe('Which activity?');
    expect(component.draft.name).toBe('Team survey');
  });

  it('removes subsequent questions and keeps the first question', () => {
    const component = TestBed.createComponent(CreateSurvey).componentInstance;
    const firstQuestion = component.draft.questions[0];
    component.addQuestion();
    component.deleteQuestion(1);
    expect(component.draft.questions).toEqual([firstQuestion]);
    component.deleteQuestion(0);
    component.deleteQuestion(0);
    expect(component.draft.questions).toEqual([firstQuestion]);
  });

  it('rejects incomplete surveys and questions with fewer than two answers', () => {
    const component = TestBed.createComponent(CreateSurvey).componentInstance;
    const published: unknown[] = [];
    component.published.subscribe(survey => published.push(survey));
    component.publish();
    expect(component.error).not.toBe('');
    component.draft.name = 'Team event';
    component.draft.category = 'Team Activities';
    component.draft.questions[0].text = 'Which day?';
    component.draft.questions[0].answers = [{ id: 10, text: 'Monday' }];
    component.publish();
    expect(published.length).toBe(0);
  });

  it('publishes the completed survey including multiple answers and optional fields', async () => {
    const component = TestBed.createComponent(CreateSurvey).componentInstance;
    const published: unknown[] = [];
    component.published.subscribe(survey => published.push(survey));
    component.draft.name = '  Team event  ';
    component.draft.category = 'Team Activities';
    const question = component.draft.questions[0];
    question.text = 'Which day?';
    question.multiple = true;
    question.answers[0].text = 'Monday';
    question.answers[1].text = 'Tuesday';
    await component.publish();
    expect(component.error).toBe('');
    expect(component.draft.id).toBe(42);
    expect(component.draft.name).toBe('Team event');
    expect(component.isPublishConfirmationOpen()).toBe(true);
    expect(published).toEqual([]);
    component.closePublishConfirmation();
    expect(component.isPublishConfirmationOpen()).toBe(false);
    expect(published).toEqual([component.draft]);
    component.closePublishConfirmation();
    expect(published.length).toBe(1);
  });

  it('closes the confirmation and emits the published survey after three seconds', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    try {
      const fixture = TestBed.createComponent(CreateSurvey);
      fixture.detectChanges();
      const component = fixture.componentInstance;
      component.draft.name = 'Team event';
      component.draft.category = 'Team Activities';
      const question = component.draft.questions[0];
      question.text = 'Which day?';
      question.answers[0].text = 'Monday';
      question.answers[1].text = 'Tuesday';
      const published = vi.fn();
      component.published.subscribe(published);

      await component.publish();
      vi.advanceTimersByTime(2_999);
      expect(component.isPublishConfirmationOpen()).toBe(true);
      expect(published).not.toHaveBeenCalled();

      vi.advanceTimersByTime(1);
      expect(component.isPublishConfirmationOpen()).toBe(false);
      expect(published).toHaveBeenCalledExactlyOnceWith(component.draft);
    } finally {
      vi.useRealTimers();
    }
  });

  it('keeps the draft and does not show a success confirmation when saving fails', async () => {
    const component = TestBed.createComponent(CreateSurvey).componentInstance;
    component.draft.name = 'Team event';
    component.draft.category = 'Team Activities';
    component.draft.questions[0].text = 'When?';
    component.draft.questions[0].answers.forEach(answer => answer.text = 'Monday');
    createSurvey.mockRejectedValue(new Error('Permission denied'));
    const request = component.publish();
    void component.publish();
    expect(createSurvey).toHaveBeenCalledTimes(1);
    expect(component.saving()).toBe(true);
    await request;
    expect(component.error).toBe('Permission denied');
    expect(component.isPublishConfirmationOpen()).toBe(false);
    expect(component.draft.name).toBe('Team event');
    expect(component.saving()).toBe(false);
  });
});
