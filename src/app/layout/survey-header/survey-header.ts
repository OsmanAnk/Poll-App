import { Component, input, output } from '@angular/core';
import { RouterLink } from '@angular/router';

@Component({
    selector: 'app-survey-header',
    imports: [RouterLink],
    templateUrl: './survey-header.html',
    styleUrl: './survey-header.scss',
})
export class SurveyHeader {
    readonly logoSrc = input('assets/Logo_dark.svg');
    readonly createSurvey = output<void>();
}
