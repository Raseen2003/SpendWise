
import { ChangeDetectorRef, Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { Router, RouterLink } from '@angular/router';
import { MatIconModule } from '@angular/material/icon';
import { AuthService } from '../../core/services/auth';
import { environment } from '../../../environments/environment';

interface Transaction {
  transactionId: string;
  title: string;
  amount: number;
  type: 'income' | 'expense';
  category: string;
  date: string;
}

interface CategorySummary {
  category: string;
  amount: number;
  percentage: number;
  icon: string;
}

@Component({
  selector: 'app-reports',
  standalone: true,
  imports: [CommonModule, RouterLink, MatIconModule],
  templateUrl: './reports.html',
  styleUrl: './reports.scss'
})
export class Reports implements OnInit {

  private readonly apiUrl = `${environment.apiBaseUrl}/transactions`;

  isDarkMode = false;
  isLoading = true;
  errorMessage = '';
  themeErrorMessage = '';

  allTransactions: Transaction[] = [];

  reportType: 'daily' | 'monthly' = 'daily';

  selectedDate = this.localDate(new Date());
  selectedMonth = this.localMonth(new Date());

  readonly categoryIcons: Record<string, string> = {
    Food: 'restaurant',
    Shopping: 'shopping_bag',
    Transport: 'directions_car',
    Fuel: 'local_gas_station',
    Bills: 'receipt',
    Entertainment: 'movie',
    Health: 'medical_services',
    Education: 'school',
    Salary: 'payments',
    Freelance: 'work',
    Other: 'category'
  };

  constructor(
    private http: HttpClient,
    private cdr: ChangeDetectorRef,
    private authService: AuthService,
    private router: Router
  ) {}

  ngOnInit(): void {
    this.isDarkMode = this.authService.getThemePreference() === 'dark';

    if (!this.authService.getToken()) {
      this.authService.clearSession();
      this.router.navigate(['/login']);
      return;
    }

    this.loadTransactions();
  }

  private localDate(date: Date): string {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');

    return `${year}-${month}-${day}`;
  }

  private localMonth(date: Date): string {
    return `${date.getFullYear()}-${String(
      date.getMonth() + 1
    ).padStart(2, '0')}`;
  }

  private transactionDate(date: string): string {
    if (!date) return '';

    if (/^\d{4}-\d{2}-\d{2}/.test(date)) {
      return date.substring(0, 10);
    }

    const parsed = new Date(date);

    return Number.isNaN(parsed.getTime())
      ? ''
      : this.localDate(parsed);
  }

  loadTransactions(): void {
    this.isLoading = true;
    this.errorMessage = '';

    this.http.get<any>(this.apiUrl).subscribe({
      next: response => {
        this.allTransactions = (
          response.transactions || []
        ).map((transaction: Transaction) => ({
          ...transaction,
          amount: Number(transaction.amount)
        }));

        this.isLoading = false;
        this.cdr.detectChanges();
      },
      error: error => {
        this.isLoading = false;

        this.errorMessage =
          error.error?.message ||
          'Unable to load your reports. Please try again.';

        this.cdr.detectChanges();

        if (error.status === 401) {
          this.authService.logout(true);
        }
      }
    });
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

  get dailyTransactions(): Transaction[] {
    return this.allTransactions
      .filter(transaction =>
        this.transactionDate(transaction.date) === this.selectedDate
      )
      .sort((a, b) =>
        this.transactionDate(b.date).localeCompare(
          this.transactionDate(a.date)
        )
      );
  }

  get dailyExpenses(): Transaction[] {
    return this.dailyTransactions.filter(
      transaction => transaction.type === 'expense'
    );
  }

  get dailyIncome(): Transaction[] {
    return this.dailyTransactions.filter(
      transaction => transaction.type === 'income'
    );
  }

  get dailyExpenseTotal(): number {
    return this.sum(this.dailyExpenses);
  }

  get dailyIncomeTotal(): number {
    return this.sum(this.dailyIncome);
  }

  get dailyNet(): number {
    return this.dailyIncomeTotal - this.dailyExpenseTotal;
  }

  get dailyCategories(): CategorySummary[] {
    return this.buildCategories(this.dailyExpenses);
  }

  get highestDailyExpense(): Transaction | null {
    return [...this.dailyExpenses].sort(
      (a, b) => b.amount - a.amount
    )[0] || null;
  }

  get dailyComparison(): number | null {
    const previous = new Date(`${this.selectedDate}T12:00:00`);
    previous.setDate(previous.getDate() - 1);

    const previousDate = this.localDate(previous);

    const previousDayExpenses = this.allTransactions.filter(transaction =>
      transaction.type === 'expense' &&
      this.transactionDate(transaction.date) === previousDate
    );
    const previousTotal = this.sum(previousDayExpenses);

    if (previousDayExpenses.length === 0 || previousTotal === 0) return null;

    return (
      (this.dailyExpenseTotal - previousTotal) /
      previousTotal
    ) * 100;
  }

  get monthlyTransactions(): Transaction[] {
    return this.allTransactions.filter(transaction =>
      this.transactionDate(transaction.date).startsWith(
        this.selectedMonth
      )
    );
  }

get todayDate(): string {
  return this.localDate(new Date());
}

get localMonthForInput(): string {
  return this.localMonth(new Date());
}

  get monthlyExpenses(): Transaction[] {
    return this.monthlyTransactions.filter(
      transaction => transaction.type === 'expense'
    );
  }

  get monthlyIncome(): Transaction[] {
    return this.monthlyTransactions.filter(
      transaction => transaction.type === 'income'
    );
  }

  get monthlyExpenseTotal(): number {
    return this.sum(this.monthlyExpenses);
  }

  get monthlyIncomeTotal(): number {
    return this.sum(this.monthlyIncome);
  }

  get monthlySavings(): number {
    return this.monthlyIncomeTotal - this.monthlyExpenseTotal;
  }

  get savingsRate(): number {
    return this.monthlyIncomeTotal > 0
      ? (this.monthlySavings / this.monthlyIncomeTotal) * 100
      : 0;
  }

  get averageDailySpending(): number {
    const [year, month] = this.selectedMonth.split('-').map(Number);
    const daysInMonth = new Date(year, month, 0).getDate();
    const daysElapsed = this.isCurrentMonth
      ? new Date().getDate()
      : daysInMonth;

    return daysElapsed > 0
      ? this.monthlyExpenseTotal / daysElapsed
      : 0;
  }

  get monthlyCategories(): CategorySummary[] {
    return this.buildCategories(this.monthlyExpenses);
  }

  get highestMonthlyExpense(): Transaction | null {
    return [...this.monthlyExpenses].sort(
      (a, b) => b.amount - a.amount
    )[0] || null;
  }

  get highestSpendingDay(): {
    date: string;
    amount: number;
  } | null {
    const totals: Record<string, number> = {};

    this.monthlyExpenses.forEach(transaction => {
      const date = this.transactionDate(transaction.date);
      totals[date] = (totals[date] || 0) + transaction.amount;
    });

    const highest = Object.entries(totals).sort(
      (a, b) => b[1] - a[1]
    )[0];

    return highest
      ? { date: highest[0], amount: highest[1] }
      : null;
  }

  get previousMonthExpenseTotal(): number {
    const [year, month] = this.selectedMonth.split('-').map(Number);
    const previous = new Date(year, month - 2, 1);
    const key = this.localMonth(previous);

    return this.sum(
      this.allTransactions.filter(transaction =>
        transaction.type === 'expense' &&
        this.transactionDate(transaction.date).startsWith(key)
      )
    );
  }

  get monthlyExpenseChange(): number | null {
    const previous = this.previousMonthExpenseTotal;

    if (previous === 0) return null;

    return (
      (this.monthlyExpenseTotal - previous) / previous
    ) * 100;
  }

  get monthLabel(): string {
    const [year, month] = this.selectedMonth.split('-').map(Number);

    return new Date(year, month - 1, 1).toLocaleDateString(
      'en-IN',
      { month: 'long', year: 'numeric' }
    );
  }

  get dayCount(): number {
    const [year, month] = this.selectedMonth.split('-').map(Number);
    return new Date(year, month, 0).getDate();
  }

  get monthlyDailyBreakdown(): Array<{
    date: string;
    amount: number;
    percentage: number;
  }> {
    const totals: Record<string, number> = {};

    this.monthlyExpenses.forEach(transaction => {
      const date = this.transactionDate(transaction.date);
      totals[date] = (totals[date] || 0) + transaction.amount;
    });

    return Object.entries(totals)
      .map(([date, amount]) => ({
        date,
        amount,
        percentage: this.monthlyExpenseTotal > 0
          ? amount / this.monthlyExpenseTotal * 100
          : 0
      }))
      .sort((a, b) => a.date.localeCompare(b.date));
  }

  private sum(transactions: Transaction[]): number {
    return transactions.reduce(
      (total, transaction) => total + Number(transaction.amount),
      0
    );
  }

  private buildCategories(
    transactions: Transaction[]
  ): CategorySummary[] {
    const totals: Record<string, number> = {};

    transactions.forEach(transaction => {
      const category = transaction.category || 'Other';

      totals[category] =
        (totals[category] || 0) + transaction.amount;
    });

    const total = this.sum(transactions);

    return Object.entries(totals)
      .map(([category, amount]) => ({
        category,
        amount,
        percentage: total > 0 ? amount / total * 100 : 0,
        icon: this.categoryIcons[category] || 'category'
      }))
      .sort((a, b) => b.amount - a.amount);
  }

  changeDay(offset: number): void {
    const date = new Date(`${this.selectedDate}T12:00:00`);
    date.setDate(date.getDate() + offset);

    const next = this.localDate(date);
    const today = this.localDate(new Date());

    if (next <= today) {
      this.selectedDate = next;
    }
  }

  onDateChange(date: string): void {
    if (/^\d{4}-\d{2}-\d{2}$/.test(date) && date <= this.todayDate) {
      this.selectedDate = date;
    }
  }

  onMonthChange(month: string): void {
    if (/^\d{4}-\d{2}$/.test(month) && month <= this.localMonthForInput) {
      this.selectedMonth = month;
    }
  }

  changeMonth(offset: number): void {
    const [year, month] = this.selectedMonth.split('-').map(Number);
    const date = new Date(year, month - 1 + offset, 1);
    const next = this.localMonth(date);
    const today = this.localMonth(new Date());

    if (next <= today) {
      this.selectedMonth = next;
    }
  }

  get isToday(): boolean {
    return this.selectedDate === this.localDate(new Date());
  }

  get isCurrentMonth(): boolean {
    return this.selectedMonth === this.localMonth(new Date());
  }

  getPreviousMonthLabel(): string {
    const [year, month] = this.selectedMonth.split('-').map(Number);

    return new Date(year, month - 2, 1).toLocaleDateString(
      'en-IN',
      { month: 'long' }
    );
  }

  private sanitizeCsvCell(value: string | number): string {
    const raw = String(value ?? '');
    const neutralized = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
    return `"${neutralized.replace(/"/g, '""')}"`;
  }

  exportCsv(): void {
    const rows = this.reportType === 'daily'
      ? this.dailyTransactions
      : this.monthlyTransactions;

    if (rows.length === 0) {
      return;
    }

    const header = ['Date', 'Title', 'Category', 'Type', 'Amount'];
    const csvLines = [
      header.join(','),
      ...rows.map((tx) => [
        this.sanitizeCsvCell(this.transactionDate(tx.date)),
        this.sanitizeCsvCell(tx.title),
        this.sanitizeCsvCell(tx.category),
        this.sanitizeCsvCell(tx.type),
        this.sanitizeCsvCell(tx.amount)
      ].join(','))
    ];

    const blob = new Blob([csvLines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    const period = this.reportType === 'daily' ? this.selectedDate : this.selectedMonth;
    link.href = url;
    link.download = `spendwise-${this.reportType}-${period}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }
}
