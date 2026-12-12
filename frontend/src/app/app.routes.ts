import { Routes } from '@angular/router';

import { Login } from './features/auth/login/login';
import { Register } from './features/auth/register/register';
import { Dashboard } from './features/dashboard/dashboard';
import { Reports } from './features/reports/reports';
import { authGuard, guestGuard } from './core/guards/auth.guard';

export const routes: Routes = [
  { path: '', redirectTo: 'login', pathMatch: 'full' },
  { path: 'login', component: Login, canActivate: [guestGuard] },
  { path: 'register', component: Register, canActivate: [guestGuard] },
  { path: 'dashboard', component: Dashboard, canActivate: [authGuard], data: { section: 'overview' } },
  { path: 'transactions', component: Dashboard, canActivate: [authGuard], data: { section: 'transactions' } },
  { path: 'budgets', component: Dashboard, canActivate: [authGuard], data: { section: 'budgets' } },
  { path: 'reports', component: Reports, canActivate: [authGuard] },
  { path: '**', redirectTo: 'login' }
];
