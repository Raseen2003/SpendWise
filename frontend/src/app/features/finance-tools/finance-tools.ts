import { ChangeDetectorRef, Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { RouterLink } from '@angular/router';
import { MatIconModule } from '@angular/material/icon';
import { environment } from '../../../environments/environment';
import { AuthService } from '../../core/services/auth';

interface RecurringItem {
  _id: string;
  title: string;
  amount: number;
  type: 'expense' | 'income';
  category: string;
  frequency: 'weekly' | 'monthly';
  nextDueDate: string;
  autoLog: boolean;
  isActive: boolean;
}

interface SavingsGoal {
  _id: string;
  name: string;
  targetAmount: number;
  savedAmount: number;
  targetDate: string | null;
}

@Component({
  selector: 'app-finance-tools',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, MatIconModule],
  templateUrl: './finance-tools.html',
  styleUrl: './finance-tools.scss'
})
export class FinanceTools implements OnInit {
  private readonly apiUrl = `${environment.apiBaseUrl}`;

  activeTab: 'recurring' | 'goals' = 'recurring';
  isDarkMode = false;
  recurringItems: RecurringItem[] = [];
  goals: SavingsGoal[] = [];
  recurringForm = {
    title: '',
    amount: null as number | null,
    type: 'expense' as 'expense' | 'income',
    category: '',
    frequency: 'monthly' as 'weekly' | 'monthly',
    nextDueDate: this.getLocalDate(new Date()),
    autoLog: false
  };
  goalForm = {
    name: '',
    targetAmount: null as number | null,
    targetDate: ''
  };
  contributionDrafts: Record<string, number | null> = {};
  isLoadingRecurring = false;
  isLoadingGoals = false;
  isSaving = false;
  completingId: string | null = null;
  contributingGoalId: string | null = null;
  errorMessage = '';
  themeErrorMessage = '';
  successMessage = '';

  constructor(
    private http: HttpClient,
    private authService: AuthService,
    private cdr: ChangeDetectorRef
  ) {}

  ngOnInit(): void {
    this.isDarkMode = this.authService.getThemePreference() === 'dark';
    this.loadRecurring();
    this.loadGoals();
  }

  toggleTheme(): void {
    this.isDarkMode = !this.isDarkMode;
    const theme = this.isDarkMode ? 'dark' : 'light';
    this.authService.cacheThemePreference(theme);
    this.themeErrorMessage = '';
    this.authService.updateThemePreference(theme).subscribe({
      next: response => {
        this.authService.cacheThemePreference(response.preferences.theme);
      },
      error: error => {
        this.themeErrorMessage =
          error.error?.message || 'Theme changed on this device but could not be saved to your account.';
        this.cdr.detectChanges();
      }
    });
  }

  private headers(): HttpHeaders {
    return new HttpHeaders({
      Authorization: `Bearer ${this.authService.getToken() || ''}`
    });
  }

  private getLocalDate(date: Date): string {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }

  loadRecurring(): void {
    this.isLoadingRecurring = true;
    this.errorMessage = '';
    this.http.get<{ recurring: RecurringItem[] }>(
      `${this.apiUrl}/recurring`,
      { headers: this.headers() }
    ).subscribe({
      next: response => {
        this.recurringItems = response.recurring;
        this.isLoadingRecurring = false;
        this.cdr.detectChanges();
      },
      error: error => {
        this.isLoadingRecurring = false;
        this.errorMessage =
          error.error?.message || 'Unable to load recurring transactions.';
        this.cdr.detectChanges();
      }
    });
  }

  loadGoals(): void {
    this.isLoadingGoals = true;
    this.errorMessage = '';
    this.http.get<{ goals: SavingsGoal[] }>(
      `${this.apiUrl}/goals`,
      { headers: this.headers() }
    ).subscribe({
      next: response => {
        this.goals = response.goals;
        this.isLoadingGoals = false;
        this.cdr.detectChanges();
      },
      error: error => {
        this.isLoadingGoals = false;
        this.errorMessage = error.error?.message || 'Unable to load savings goals.';
        this.cdr.detectChanges();
      }
    });
  }

  saveRecurring(): void {
    if (
      !this.recurringForm.title.trim() ||
      !this.recurringForm.amount ||
      this.recurringForm.amount <= 0 ||
      !this.recurringForm.category ||
      !this.recurringForm.nextDueDate
    ) {
      this.errorMessage = 'Complete all recurring transaction fields with a valid amount.';
      return;
    }

    this.isSaving = true;
    this.clearMessages();
    this.http.post<{ recurring: RecurringItem }>(
      `${this.apiUrl}/recurring`,
      {
        ...this.recurringForm,
        title: this.recurringForm.title.trim(),
        amount: Number(this.recurringForm.amount)
      },
      { headers: this.headers() }
    ).subscribe({
      next: response => {
        this.recurringItems = [...this.recurringItems, response.recurring]
          .sort((a, b) => a.nextDueDate.localeCompare(b.nextDueDate));
        this.recurringForm = {
          title: '',
          amount: null,
          type: 'expense',
          category: '',
          frequency: 'monthly',
          nextDueDate: this.getLocalDate(new Date()),
          autoLog: false
        };
        this.isSaving = false;
        this.successMessage = 'Recurring transaction saved.';
        this.cdr.detectChanges();
      },
      error: error => {
        this.isSaving = false;
        this.errorMessage =
          error.error?.message || 'Unable to save this recurring transaction.';
        this.cdr.detectChanges();
      }
    });
  }

  updateRecurring(item: RecurringItem, updates: Partial<RecurringItem>): void {
    this.clearMessages();
    this.http.patch<{ recurring: RecurringItem }>(
      `${this.apiUrl}/recurring/${item._id}`,
      updates,
      { headers: this.headers() }
    ).subscribe({
      next: response => {
        this.recurringItems = this.recurringItems.map(existing =>
          existing._id === item._id ? response.recurring : existing
        );
        this.successMessage = 'Recurring transaction updated.';
        this.cdr.detectChanges();
      },
      error: error => {
        this.errorMessage =
          error.error?.message || 'Unable to update this recurring transaction.';
        this.cdr.detectChanges();
      }
    });
  }

  deleteRecurring(item: RecurringItem): void {
    if (!window.confirm(`Delete the recurring transaction "${item.title}"?`)) {
      return;
    }

    this.clearMessages();
    this.http.delete(`${this.apiUrl}/recurring/${item._id}`, {
      headers: this.headers()
    }).subscribe({
      next: () => {
        this.recurringItems = this.recurringItems.filter(
          existing => existing._id !== item._id
        );
        this.successMessage = 'Recurring transaction deleted.';
        this.cdr.detectChanges();
      },
      error: error => {
        this.errorMessage =
          error.error?.message || 'Unable to delete this recurring transaction.';
        this.cdr.detectChanges();
      }
    });
  }

  isDue(item: RecurringItem): boolean {
    return item.isActive && item.nextDueDate <= this.getLocalDate(new Date());
  }

  isDueSoon(item: RecurringItem): boolean {
    const daysUntilDue = Math.ceil(
      (new Date(`${item.nextDueDate}T00:00:00`).getTime() -
        new Date(`${this.getLocalDate(new Date())}T00:00:00`).getTime()) /
      86400000
    );
    return item.isActive && daysUntilDue >= 0 && daysUntilDue <= 3;
  }

  completeRecurring(item: RecurringItem): void {
    if (!this.isDue(item) ||
        !window.confirm(`Log ${item.title} for ₹${item.amount} and schedule the next due date?`)) {
      return;
    }

    this.completingId = item._id;
    this.clearMessages();
    this.http.post<{ nextDueDate: string; message: string }>(
      `${this.apiUrl}/recurring/${item._id}/complete`,
      {},
      { headers: this.headers() }
    ).subscribe({
      next: response => {
        this.recurringItems = this.recurringItems.map(existing =>
          existing._id === item._id
            ? { ...existing, nextDueDate: response.nextDueDate }
            : existing
        );
        this.completingId = null;
        this.successMessage = response.message;
        this.cdr.detectChanges();
      },
      error: error => {
        this.completingId = null;
        this.errorMessage = error.error?.message || 'Unable to log this recurring transaction.';
        this.cdr.detectChanges();
      }
    });
  }

  saveGoal(): void {
    if (
      !this.goalForm.name.trim() ||
      !this.goalForm.targetAmount ||
      this.goalForm.targetAmount < 1
    ) {
      this.errorMessage = 'Enter a goal name and a target of at least ₹1.';
      return;
    }

    this.isSaving = true;
    this.clearMessages();
    this.http.post<{ goal: SavingsGoal }>(
      `${this.apiUrl}/goals`,
      {
        ...this.goalForm,
        name: this.goalForm.name.trim(),
        targetAmount: Number(this.goalForm.targetAmount),
        targetDate: this.goalForm.targetDate || null
      },
      { headers: this.headers() }
    ).subscribe({
      next: response => {
        this.goals = [response.goal, ...this.goals];
        this.goalForm = { name: '', targetAmount: null, targetDate: '' };
        this.isSaving = false;
        this.successMessage = 'Savings goal created.';
        this.cdr.detectChanges();
      },
      error: error => {
        this.isSaving = false;
        this.errorMessage = error.error?.message || 'Unable to create this savings goal.';
        this.cdr.detectChanges();
      }
    });
  }

  contribute(goal: SavingsGoal): void {
    const amount = Number(this.contributionDrafts[goal._id]);
    if (!Number.isFinite(amount) || amount <= 0) {
      this.errorMessage = 'Enter a contribution greater than zero.';
      return;
    }

    this.clearMessages();
    this.contributingGoalId = goal._id;
    this.http.post<{ goal: SavingsGoal }>(
      `${this.apiUrl}/goals/${goal._id}/contributions`,
      { amount },
      { headers: this.headers() }
    ).subscribe({
      next: response => {
        this.goals = this.goals.map(existing =>
          existing._id === goal._id ? response.goal : existing
        );
        this.contributionDrafts[goal._id] = null;
        this.contributingGoalId = null;
        this.successMessage = `Contribution added to ${goal.name}.`;
        this.cdr.detectChanges();
      },
      error: error => {
        this.contributingGoalId = null;
        this.errorMessage = error.error?.message || 'Unable to add this contribution.';
        this.cdr.detectChanges();
      }
    });
  }

  deleteGoal(goal: SavingsGoal): void {
    if (!window.confirm(`Delete the savings goal "${goal.name}" and its contribution history?`)) {
      return;
    }

    this.clearMessages();
    this.http.delete(`${this.apiUrl}/goals/${goal._id}`, {
      headers: this.headers()
    }).subscribe({
      next: () => {
        this.goals = this.goals.filter(existing => existing._id !== goal._id);
        this.successMessage = 'Savings goal deleted.';
        this.cdr.detectChanges();
      },
      error: error => {
        this.errorMessage = error.error?.message || 'Unable to delete this savings goal.';
        this.cdr.detectChanges();
      }
    });
  }

  getGoalProgress(goal: SavingsGoal): number {
    return Math.min(100, goal.savedAmount / goal.targetAmount * 100);
  }

  dueLabel(item: RecurringItem): string {
    const daysUntilDue = Math.ceil(
      (new Date(`${item.nextDueDate}T00:00:00`).getTime() -
        new Date(`${this.getLocalDate(new Date())}T00:00:00`).getTime()) /
      86400000
    );
    if (daysUntilDue < 0) return 'Overdue';
    if (daysUntilDue === 0) return 'Due today';
    if (daysUntilDue <= 3) return `Due in ${daysUntilDue} day${daysUntilDue === 1 ? '' : 's'}`;
    return `Due ${item.nextDueDate}`;
  }

  get todayDate(): string {
    return this.getLocalDate(new Date());
  }

  private clearMessages(): void {
    this.errorMessage = '';
    this.successMessage = '';
  }
}
