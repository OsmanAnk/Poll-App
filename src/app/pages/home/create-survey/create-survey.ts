import { DOCUMENT } from '@angular/common';
import { AfterViewInit, Component, ElementRef, OnDestroy, inject, output, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { PublishConfirmation } from './publish-confirmation/publish-confirmation';
import { SurveyStore } from '../../../services/survey-store';

export interface SurveyDraft {
  id: number;
  name: string;
  description: string;
  endDate: string;
  category: string;
  questions: { id: number; text: string; multiple: boolean; answers: { id: number; text: string }[] }[];
}

@Component({
  selector: 'app-create-survey',
  imports: [FormsModule, PublishConfirmation],
  templateUrl: './create-survey.html',
  styleUrls: ['./create-survey.scss', './create-survey-mobile.scss'],
})
export class CreateSurvey implements AfterViewInit, OnDestroy {
  private readonly surveyStore = inject(SurveyStore);
  readonly saving = signal(false);
  readonly dismissed = output<void>();
  readonly published = output<SurveyDraft>();
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');
  private readonly confirmationDialog = viewChild<PublishConfirmation>('confirmationDialog');
  readonly isPublishConfirmationOpen = signal(false);
  private readonly document = inject(DOCUMENT);
  private readonly previousOverflow = this.document.body.style.overflow;
  private nextId = 0;
  readonly categories = ['Team Activities', 'Health & Wellness', 'Gaming & Entertainment',
    'Education & Learning', 'Lifestyle & Preferences', 'Technology & Innovation'];
  draft: SurveyDraft = {
    id: Date.now(), name: '', description: '', endDate: '', category: '', questions: [],
  };
  error = '';
  readonly isCategoryOpen = signal(false);

  closeCategoryOutside(event: Event, dropdown: HTMLElement): void {
    if (event.target instanceof Node && !dropdown.contains(event.target)) {
      this.isCategoryOpen.set(false);
    }
  }

  closeCategoryOnFocusOut(event: FocusEvent, dropdown: HTMLElement): void {
    if (!(event.relatedTarget instanceof Node) || !dropdown.contains(event.relatedTarget)) {
      this.isCategoryOpen.set(false);
    }
  }

  closeCategoryOnEscape(event: Event, button: HTMLButtonElement): void {
    if (this.isCategoryOpen()) {
      event.preventDefault();
      event.stopPropagation();
      this.isCategoryOpen.set(false);
      button.focus();
    }
  }

  constructor() {
    this.addQuestion();
  }

  ngAfterViewInit(): void {
    this.document.body.style.overflow = 'hidden';
    this.dialog().nativeElement.showModal();
  }

  ngOnDestroy(): void {
    this.document.body.style.overflow = this.previousOverflow;
  }

  addQuestion(): void {
    this.draft.questions.push({ id: this.nextId++, text: '', multiple: false,
      answers: [{ id: this.nextId++, text: '' }, { id: this.nextId++, text: '' }] });
  }

  addAnswer(question: SurveyDraft['questions'][number]): void {
    question.answers.push({ id: this.nextId++, text: '' });
  }

  deleteQuestion(index: number): void {
    const question = this.draft.questions[index];
    if (!question) {
      return;
    }
    if (index === 0) {
      question.text = '';
      question.answers.forEach(answer => answer.text = '');
      return;
    }
    this.draft.questions.splice(index, 1);
  }

  answerLabel(index: number): string {
    return index < 26 ? String.fromCharCode(65 + index) : String(index + 1);
  }

  async publish(): Promise<void> {
    if (this.saving() || this.isPublishConfirmationOpen()) {
      return;
    }
    this.error = '';
    if (!this.draft.name.trim() || !this.draft.category || !this.draft.questions.length ||
      this.draft.questions.some(question => !question.text.trim() || question.answers.length < 2 ||
        question.answers.some(answer => !answer.text.trim()))) {
      this.error = 'Please enter a survey name, choose a category and add at least one question with two answers.';
      return;
    }
    this.draft.name = this.draft.name.trim();
    this.saving.set(true);
    try {
      this.draft = await this.surveyStore.createSurvey(structuredClone(this.draft));
      this.isPublishConfirmationOpen.set(true);
      this.confirmationDialog()?.open(this.dialog().nativeElement);
    } catch (error) {
      console.error('Survey publishing failed', error);
      this.error = error instanceof Error ? error.message : 'Your survey couldn’t be published. Your draft is still here.';
    } finally {
      this.saving.set(false);
    }
  }

  dismiss(): void {
    if (!this.saving()) this.dismissed.emit();
  }

  closePublishConfirmation(): void {
    if (!this.isPublishConfirmationOpen()) {
      return;
    }
    this.confirmationDialog()?.close();
    this.isPublishConfirmationOpen.set(false);
    this.published.emit(this.draft);
  }
}
