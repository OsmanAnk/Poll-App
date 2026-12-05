import { DestroyRef, inject, signal } from '@angular/core';

export function localSurveyDate(date = new Date()): string {
    return [date.getFullYear(), date.getMonth() + 1, date.getDate()]
        .map(part => String(part).padStart(2, '0')).join('-');
}

export function surveyHasEnded(endDate: string, today = localSurveyDate()): boolean {
    return !!endDate && endDate < today;
}

export function watchSurveyDate() {
    const today = signal(localSurveyDate());
    let timer: ReturnType<typeof setTimeout>;

    const update = () => {
        const now = new Date();
        today.set(localSurveyDate(now));
        const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
        timer = setTimeout(update, midnight.getTime() - now.getTime());
    };

    update();
    inject(DestroyRef).onDestroy(() => clearTimeout(timer));
    return today.asReadonly();
}
