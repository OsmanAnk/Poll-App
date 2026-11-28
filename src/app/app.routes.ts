import { Routes } from '@angular/router';
import { Home } from './pages/home/home';
import { SingleSurvey } from './pages/single-survey/single-survey';

export const routes: Routes = [
  { path: '', component: Home },
  { path: 'survey', component: SingleSurvey },
  { path: 'survey/:id', component: SingleSurvey },
];
