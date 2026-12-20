import {
  Component,
  OnInit,
  AfterViewInit,
  OnDestroy,
  HostListener,
  ChangeDetectorRef
} from '@angular/core';

import { CommonModule } from '@angular/common';
import { FormsModule, NgForm } from '@angular/forms';
import { HttpClient, HttpHeaders, HttpParams } from '@angular/common/http';
import { ActivatedRoute, Router, RouterLink, RouterLinkActive } from '@angular/router';
import { Subscription } from 'rxjs';

import { MatIconModule } from '@angular/material/icon';
import { MatButtonModule } from '@angular/material/button';

import {
  Chart,
  BarController,
  BarElement,
  CategoryScale,
  LinearScale,
  Tooltip,
  Legend,
  Title
} from 'chart.js';

import { AuthService } from '../../core/services/auth';
import { environment } from '../../../environments/environment';

Chart.register(
  BarController,
  BarElement,
  CategoryScale,
  LinearScale,
  Tooltip,
  Legend,
  Title
);

interface Transaction {
  transactionId: string;
  title: string;
  amount: number;
  type: 'income' | 'expense';
  category: string;
  date: string;
  note?: string;
}

interface UserProfile {
  userId: string;
  fullName: string;
  email: string;
  phone: string | null;
}

interface BudgetProgressItem {
  category: string;
  limit: number;
  spent: number;
  percentage: number;
  remaining: number;
  status: 'ok' | 'warning' | 'over';
}

interface NotificationItem {
  id: string;
  title: string;
  detail: string;
  severity: 'info' | 'warning' | 'danger';
}

interface RecurringReminder {
  _id: string;
  title: string;
  amount: number;
  type: 'expense' | 'income';
  frequency: 'weekly' | 'monthly';
  nextDueDate: string;
  autoLog: boolean;
  isActive: boolean;
}

@Component({
  selector: 'app-dashboard',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    RouterLink,
    RouterLinkActive,
    MatIconModule,
    MatButtonModule
  ],
  templateUrl: './dashboard.html',
  styleUrl: './dashboard.scss'
})
export class Dashboard implements OnInit, AfterViewInit, OnDestroy {

  private readonly apiUrl = `${environment.apiBaseUrl}/transactions`;
  private readonly profileApiUrl = `${environment.apiBaseUrl}/auth/me`;
  private readonly budgetApiUrl = `${environment.apiBaseUrl}/budgets`;
  private readonly recurringApiUrl = `${environment.apiBaseUrl}/recurring`;
  private routeDataSub?: Subscription;

  constructor(
    private router: Router,
    private route: ActivatedRoute,
    private http: HttpClient,
    private cdr: ChangeDetectorRef,
    private authService: AuthService
  ) {}

  // Active section driven by route data ('overview' | 'transactions' | 'budgets')
  activeSection: 'overview' | 'transactions' | 'budgets' = 'overview';

  // General dashboard
  isDarkMode = false;
  userName = 'User';
  private currentUserId = '';

  isLoading = true;
  isSaving = false;
  errorMessage = '';
  drawerError = '';

  // Profile & Account Settings modal
  isProfileOpen = false;
  profileTab: 'profile' | 'security' = 'profile';
  isProfileLoading = false;
  isProfileSaving = false;
  profileError = '';
  profileSuccess = '';
  profileEmail = '';
  profileForm = { fullName: '', phone: '' };

  passwordForm = {
    currentPassword: '',
    newPassword: '',
    confirmNewPassword: ''
  };
  isPasswordSaving = false;
  passwordError = '';
  passwordSuccess = '';

  deactivatePassword = '';
  isDeactivating = false;
  deactivateError = '';

  // Notifications popover
  isNotificationsOpen = false;
  recurringReminders: RecurringReminder[] = [];
  recurringReminderError = '';

  // Chart
  private incomeExpenseChart?: Chart;
  private chartLabels: string[] = [];
  private incomeChartData: number[] = [];
  private expenseChartData: number[] = [];

  // Expense drawer (Add / Edit)
  isExpenseDrawerOpen = false;
  isAmountKeypadOpen = false;
  isMobileViewport = false;
  editingTransactionId: string | null = null;

  transactionType: 'expense' | 'income' = 'expense';

  categories = [
    'Food',
    'Shopping',
    'Transport',
    'Fuel',
    'Bills',
    'Entertainment',
    'Health',
    'Education',
    'Salary',
    'Freelance',
    'Other'
  ];

  readonly expenseBudgetCategories = [
    'Food',
    'Shopping',
    'Transport',
    'Fuel',
    'Bills',
    'Entertainment',
    'Health',
    'Education',
    'Other'
  ];

  readonly mobileCategoryOptions = [
    'Food',
    'Shopping',
    'Education',
    'Transport',
    'Bills',
    'Fuel',
    'Other',
    'Entertainment',
    'Health',
    'Salary',
    'Freelance'
  ];

  transactionForm = {
    amount: null as number | string | null,
    title: '',
    category: '',
    date: this.getLocalDateString(new Date()),
    note: ''
  };

  // Transactions view filters
  txSearchQuery = '';
  txTypeFilter: 'all' | 'income' | 'expense' = 'all';
  txCategoryFilter = 'all';
  txStartDate = '';
  txEndDate = '';

  // Monthly category budgets (stored per user in localStorage)
  budgets: Record<string, number> = {};
  budgetDrafts: Record<string, number | string> = {};
  budgetSavedMessage = '';
  budgetErrorMessage = '';
  isLoadingBudgets = true;
  isSavingBudgets = false;
  activeBudgetKeypadCategory: string | null = null;

  // Sidebar navigation
  navigationItems = [
    { label: 'Dashboard', icon: 'dashboard', route: '/dashboard' },
    { label: 'Transactions', icon: 'receipt_long', route: '/transactions' },
    { label: 'Budgets', icon: 'account_balance_wallet', route: '/budgets' },
    { label: 'Recurring & Goals', icon: 'event_repeat', route: '/finance-tools' },
    { label: 'Reports', icon: 'bar_chart', route: '/reports' }
  ];

  mobileView: 'home' | 'activity' = 'home';
  activityFilter: 'all' | 'expense' | 'income' = 'all';
  activityDateFilter = 'all';

  get greetingName(): string {
    return this.userName.trim().split(/\s+/)[0] || 'User';
  }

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

  // Dashboard summary cards
  summaryCards = [
    {
      title: 'Total Balance',
      amount: 0,
      icon: 'account_balance_wallet',
      color: 'balance',
      description: 'Available balance this month'
    },
    {
      title: 'Total Income',
      amount: 0,
      icon: 'trending_up',
      color: 'income',
      description: 'This month'
    },
    {
      title: 'Total Expenses',
      amount: 0,
      icon: 'trending_down',
      color: 'expense',
      description: 'This month'
    },
    {
      title: 'Savings',
      amount: 0,
      icon: 'savings',
      color: 'savings',
      description: 'Saved this month'
    }
  ];

  // Recent transactions
  recentTransactions: Array<Transaction & {
    icon: string;
    color: string;
  }> = [];

  // ==========================================
  // DAILY EXPENSE TRACKER
  // ==========================================

  allTransactions: Transaction[] = [];
  selectedDate = this.getLocalDateString(new Date());
  dailyExpenses: Transaction[] = [];
  dailyTotal = 0;

  dailyCategoryBreakdown: Array<{
    category: string;
    amount: number;
    percentage: number;
  }> = [];

  get mobileActivityTransactions(): Transaction[] {
    return this.allTransactions
      .filter(transaction => {
        const transactionDate = this.getTransactionDateString(transaction.date);
        const matchesDate =
          this.activityDateFilter === 'all' ||
          transactionDate === this.activityDateFilter;
        const matchesFilter =
          this.activityFilter === 'all' ||
          transaction.type === this.activityFilter;

        return matchesDate && matchesFilter;
      })
      .sort((first, second) =>
        new Date(second.date).getTime() - new Date(first.date).getTime()
      );
  }

  get mobileActivityExpenseTotal(): number {
    return this.mobileActivityTransactions
      .filter(transaction => transaction.type === 'expense')
      .reduce((total, transaction) => total + Number(transaction.amount), 0);
  }

  get upcomingRecurringReminders(): RecurringReminder[] {
    return this.recurringReminders.filter(item =>
      item.isActive && this.daysUntilDate(item.nextDueDate) >= 0 &&
      this.daysUntilDate(item.nextDueDate) <= 1
    );
  }

  recurringReminderLabel(item: RecurringReminder): string {
    return this.daysUntilDate(item.nextDueDate) === 0 ? 'Due today' : 'Due tomorrow';
  }

  get dailyIncomeTotal(): number {
    return this.allTransactions
      .filter(transaction =>
        transaction.type === 'income' &&
        this.getTransactionDateString(transaction.date) === this.selectedDate
      )
      .reduce((total, transaction) => total + Number(transaction.amount), 0);
  }

  get todayExpenseTotal(): number {
    const today = this.todayDate;

    return this.allTransactions
      .filter(transaction =>
        transaction.type === 'expense' &&
        this.getTransactionDateString(transaction.date) === today
      )
      .reduce((total, transaction) => total + Number(transaction.amount), 0);
  }

  get previousDayExpenseTotal(): number {
    const previousDate = new Date(`${this.selectedDate}T12:00:00`);
    previousDate.setDate(previousDate.getDate() - 1);
    const dateKey = this.getLocalDateString(previousDate);

    return this.allTransactions
      .filter(transaction =>
        transaction.type === 'expense' &&
        this.getTransactionDateString(transaction.date) === dateKey
      )
      .reduce((total, transaction) => total + Number(transaction.amount), 0);
  }

  get dailySpendChange(): number | null {
    const previousTotal = this.previousDayExpenseTotal;

    return previousTotal > 0
      ? ((this.dailyTotal - previousTotal) / previousTotal) * 100
      : null;
  }

  get topDailyCategory(): { category: string; amount: number } | null {
    const top = this.dailyCategoryBreakdown[0];
    return top ? { category: top.category, amount: top.amount } : null;
  }

  get averageDailyExpense(): number {
    return this.dailyExpenses.length > 0
      ? this.dailyTotal / this.dailyExpenses.length
      : 0;
  }

  get filteredTransactions(): Transaction[] {
    const query = this.txSearchQuery.trim().toLowerCase();

    return this.allTransactions.filter(tx => {
      if (this.txTypeFilter !== 'all' && tx.type !== this.txTypeFilter) {
        return false;
      }
      if (this.txCategoryFilter !== 'all' && tx.category !== this.txCategoryFilter) {
        return false;
      }

      const txDate = this.getTransactionDateString(tx.date);
      if (this.txStartDate && txDate < this.txStartDate) {
        return false;
      }
      if (this.txEndDate && txDate > this.txEndDate) {
        return false;
      }

      if (query) {
        const hay = `${tx.title} ${tx.category} ${tx.note || ''}`.toLowerCase();
        if (!hay.includes(query)) {
          return false;
        }
      }

      return true;
    });
  }

  get currentMonthKey(): string {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  }

  get currentMonthCategorySpending(): Record<string, number> {
    const monthPrefix = this.currentMonthKey;
    const totals: Record<string, number> = {};

    this.allTransactions.forEach(tx => {
      if (tx.type !== 'expense') {
        return;
      }
      const dateStr = this.getTransactionDateString(tx.date);
      if (!dateStr.startsWith(monthPrefix)) {
        return;
      }
      const cat = tx.category || 'Other';
      totals[cat] = (totals[cat] || 0) + Number(tx.amount);
    });

    return totals;
  }

  get budgetProgressList(): BudgetProgressItem[] {
    const spentByCategory = this.currentMonthCategorySpending;

    return this.expenseBudgetCategories.map(category => {
      const limit = Number(this.budgets[category] || 0);
      const spent = spentByCategory[category] || 0;
      const percentage = limit > 0 ? (spent / limit) * 100 : 0;
      const status: 'ok' | 'warning' | 'over' =
        limit > 0 && spent > limit
          ? 'over'
          : limit > 0 && percentage >= 80
            ? 'warning'
            : 'ok';

      return {
        category,
        limit,
        spent,
        percentage: Math.min(percentage, 100),
        remaining: limit - spent,
        status
      };
    });
  }

  get totalMonthlyBudget(): number {
    return this.expenseBudgetCategories.reduce(
      (sum, category) => sum + Number(this.budgets[category] || 0),
      0
    );
  }

  get notifications(): NotificationItem[] {
    const items: NotificationItem[] = [];

    this.budgetProgressList.forEach(item => {
      if (item.limit <= 0) {
        return;
      }
      if (item.status === 'over') {
        items.push({
          id: `over-${item.category}`,
          title: `${item.category} budget exceeded`,
          detail: `Spent ₹${item.spent.toLocaleString('en-IN')} of ₹${item.limit.toLocaleString('en-IN')}.`,
          severity: 'danger'
        });
      } else if (item.status === 'warning') {
        items.push({
          id: `warn-${item.category}`,
          title: `${item.category} nearing budget`,
          detail: `Spent ₹${item.spent.toLocaleString('en-IN')} of ₹${item.limit.toLocaleString('en-IN')}.`,
          severity: 'warning'
        });
      }
    });

    if (this.summaryCards[2].amount > this.summaryCards[1].amount && this.summaryCards[2].amount > 0) {
      items.push({
        id: 'monthly-deficit',
        title: 'Monthly expenses exceed income',
        detail: 'Your expenses this month are currently higher than recorded income.',
        severity: 'warning'
      });
    }

    this.recurringReminders
      .filter(item => item.isActive && !item.autoLog)
      .forEach(item => {
        const daysUntilDue = this.daysUntilDate(item.nextDueDate);
        if (daysUntilDue <= 3) {
          items.push({
            id: `recurring-${item._id}`,
            title: daysUntilDue < 0
              ? `${item.title} is overdue`
              : daysUntilDue === 0
                ? `${item.title} is due today`
                : `${item.title} is due soon`,
            detail: `${item.type === 'expense' ? 'Expense' : 'Income'} · ₹${Number(item.amount).toLocaleString('en-IN')} · ${item.frequency}. Open Recurring & Goals to log or manage it.`,
            severity: daysUntilDue < 0 ? 'danger' : 'warning'
          });
        }
      });

    if (this.recurringReminderError) {
      items.push({
        id: 'recurring-reminder-error',
        title: 'Recurring reminders unavailable',
        detail: this.recurringReminderError,
        severity: 'warning'
      });
    }

    if (items.length === 0) {
      items.push({
        id: 'all-good',
        title: 'Everything looks on track',
        detail: 'No budget alerts or warnings right now.',
        severity: 'info'
      });
    }

    return items;
  }

  get hasAlertNotifications(): boolean {
    return this.notifications.some(n => n.severity !== 'info');
  }

  // Get local date as YYYY-MM-DD
  private getLocalDateString(date: Date): string {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');

    return `${year}-${month}-${day}`;
  }

  // Safely extract date without timezone shifting
  private getTransactionDateString(dateValue: string): string {
    if (!dateValue) {
      return '';
    }

    if (/^\d{4}-\d{2}-\d{2}/.test(dateValue)) {
      return dateValue.substring(0, 10);
    }

    const date = new Date(dateValue);

    if (Number.isNaN(date.getTime())) {
      return '';
    }

    return this.getLocalDateString(date);
  }

  // ==========================================
  // COMPONENT INITIALIZATION
  // ==========================================

  ngOnInit(): void {
    this.updateMobileViewport();
    const token = this.authService.getToken();

    if (!token) {
      this.authService.clearSession();
      this.router.navigate(['/login']);
      return;
    }

    const user = localStorage.getItem('user');

    if (user) {
      try {
        const userData = JSON.parse(user);
        this.userName = userData.fullName || 'User';
        this.currentUserId = userData.userId || '';
      } catch {
        this.userName = 'User';
      }
    }

    this.loadBudgets();
    this.loadRecurringReminders();

    this.isDarkMode = this.authService.getThemePreference() === 'dark';

    this.routeDataSub = this.route.data.subscribe(data => {
      const section = data['section'];
      if (section === 'transactions' || section === 'budgets' || section === 'overview') {
        this.activeSection = section;
      } else {
        this.activeSection = 'overview';
      }

      if (this.activeSection === 'overview') {
        setTimeout(() => {
          this.recreateChartIfNeeded();
        });
      }
    });

    const queryParams = this.route.snapshot.queryParamMap;
    this.mobileView = queryParams.get('view') === 'activity' ? 'activity' : 'home';
    this.loadDashboardData();

    if (queryParams.has('profile')) {
      this.openProfileEditor();
    } else if (queryParams.has('action') && queryParams.get('action') === 'add') {
      this.openExpenseDrawer();
    }
  }

  @HostListener('window:resize')
  private updateMobileViewport(): void {
    this.isMobileViewport = window.innerWidth <= 768;
  }

  private daysUntilDate(date: string): number {
    const today = this.getLocalDateString(new Date());
    const dueDate = new Date(`${date}T00:00:00`);
    const todayDate = new Date(`${today}T00:00:00`);
    return Math.ceil((dueDate.getTime() - todayDate.getTime()) / 86400000);
  }

  loadRecurringReminders(): void {
    this.http.get<{ recurring: RecurringReminder[] }>(
      this.recurringApiUrl,
      { headers: this.getAuthHeaders() }
    ).subscribe({
      next: response => {
        this.recurringReminders = response.recurring;
        this.recurringReminderError = '';
        this.cdr.detectChanges();
      },
      error: error => {
        this.recurringReminderError =
          error.error?.message || 'Unable to load recurring transaction dates.';
        this.cdr.detectChanges();
      }
    });
  }

  ngAfterViewInit(): void {
    if (this.activeSection === 'overview') {
      this.createIncomeExpenseChart();
    }
  }

  // ==========================================
  // AUTHENTICATION
  // ==========================================

  private getAuthHeaders(): HttpHeaders {
    const token = this.authService.getToken();

    return new HttpHeaders({
      Authorization: `Bearer ${token}`
    });
  }

  logout(): void {
    const confirmed = window.confirm(
      'Are you sure you want to log out of SpendWise?'
    );

    if (!confirmed) {
      return;
    }

    this.logoutWithoutConfirmation();
  }

  private logoutWithoutConfirmation(): void {
    this.authService.logout(true);
  }

  // ==========================================
  // LOAD DASHBOARD DATA
  // ==========================================

  loadDashboardData(): void {
    this.isLoading = true;
    this.errorMessage = '';

    const now = new Date();
    const monthStart = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-01`;
    const lastDay = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
    const monthEnd = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`;

    const summaryParams = new HttpParams()
      .set('startDate', monthStart)
      .set('endDate', monthEnd);

    // Load monthly summary
    this.http.get<any>(
      `${this.apiUrl}/summary`,
      { headers: this.getAuthHeaders(), params: summaryParams }
    ).subscribe({
      next: (response) => {
        if (response.success && response.summary) {
          const summary = response.summary;

          this.summaryCards[0].amount = Number(summary.balance ?? 0);
          this.summaryCards[1].amount = Number(summary.totalIncome ?? 0);
          this.summaryCards[2].amount = Number(summary.totalExpenses ?? 0);
          this.summaryCards[3].amount = Number(summary.savings ?? 0);
        }

        this.cdr.detectChanges();
      },

      error: (error) => {
        this.errorMessage =
          error.error?.message || 'Unable to load financial summary.';

        if (error.status === 401) {
          this.logoutWithoutConfirmation();
        }

        this.cdr.detectChanges();
      }
    });

    // Load all transactions
    this.http.get<any>(
      this.apiUrl,
      { headers: this.getAuthHeaders() }
    ).subscribe({
      next: (response) => {
        const transactions: Transaction[] =
          response.transactions || [];

        this.allTransactions = transactions;
        this.setRecentTransactions(transactions);
        this.filterDailyExpenses();
        this.prepareMonthlyChart(transactions);

        this.isLoading = false;
        this.updateIncomeExpenseChart();
        this.cdr.detectChanges();
      },

      error: (error) => {
        this.isLoading = false;
        this.errorMessage =
          error.error?.message || 'Unable to load transactions.';

        if (error.status === 401) {
          this.logoutWithoutConfirmation();
        }

        this.cdr.detectChanges();
      }
    });
  }

  // ==========================================
  // DAILY EXPENSE TRACKER
  // ==========================================

  filterDailyExpenses(): void {
    this.dailyExpenses = this.allTransactions.filter(transaction => {
      if (transaction.type !== 'expense') {
        return false;
      }

      const transactionDate =
        this.getTransactionDateString(transaction.date);

      return transactionDate === this.selectedDate;
    });

    this.dailyTotal = this.dailyExpenses.reduce(
      (total, transaction) =>
        total + Number(transaction.amount),
      0
    );

    const categoryTotals: Record<string, number> = {};

    this.dailyExpenses.forEach(transaction => {
      const category = transaction.category || 'Other';

      categoryTotals[category] =
        (categoryTotals[category] || 0) +
        Number(transaction.amount);
    });

    this.dailyCategoryBreakdown = Object.entries(categoryTotals)
      .map(([category, amount]) => ({
        category,
        amount,
        percentage: this.dailyTotal > 0
          ? (amount / this.dailyTotal) * 100
          : 0
      }))
      .sort((a, b) => b.amount - a.amount);

    this.cdr.detectChanges();
  }

  onDailyDateChange(date: string): void {
    if (!date || date > this.todayDate) {
      return;
    }

    this.selectedDate = date;
    this.filterDailyExpenses();
  }

  previousDay(): void {
    const date = new Date(`${this.selectedDate}T12:00:00`);
    date.setDate(date.getDate() - 1);
    this.selectedDate = this.getLocalDateString(date);
    this.filterDailyExpenses();
  }

  nextDay(): void {
    const date = new Date(`${this.selectedDate}T12:00:00`);
    date.setDate(date.getDate() + 1);

    const today = this.getLocalDateString(new Date());
    const nextDate = this.getLocalDateString(date);

    if (nextDate > today) {
      return;
    }

    this.selectedDate = nextDate;
    this.filterDailyExpenses();
  }

  goToToday(): void {
    this.selectedDate = this.getLocalDateString(new Date());
    this.filterDailyExpenses();
  }

  get isTodaySelected(): boolean {
    return this.selectedDate === this.getLocalDateString(new Date());
  }

  get todayDate(): string {
    return this.getLocalDateString(new Date());
  }

  // ==========================================
  // RECENT TRANSACTIONS
  // ==========================================

  private setRecentTransactions(
    transactions: Transaction[]
  ): void {
    const categoryColors: Record<string, string> = {
      Food: 'food',
      Shopping: 'shopping',
      Transport: 'shopping',
      Fuel: 'fuel',
      Bills: 'bills',
      Salary: 'salary',
      Freelance: 'salary'
    };

    this.recentTransactions = transactions
      .slice(0, 5)
      .map(transaction => {
        const category = transaction.category;
        return {
          ...transaction,
          amount: Number(transaction.amount),
          icon: this.categoryIcons[category] || 'category',
          color: transaction.type === 'income'
            ? 'salary'
            : categoryColors[category] || 'shopping'
        };
      });
  }

  // ==========================================
  // MONTHLY CHART DATA
  // ==========================================

  private prepareMonthlyChart(
    transactions: Transaction[]
  ): void {
    const monthlyData: Record<string, {
      income: number;
      expense: number;
    }> = {};

    const now = new Date();

    for (let i = 6; i >= 0; i--) {
      const date = new Date(
        now.getFullYear(),
        now.getMonth() - i,
        1
      );

      const key = `${date.getFullYear()}-${String(
        date.getMonth() + 1
      ).padStart(2, '0')}`;

      monthlyData[key] = {
        income: 0,
        expense: 0
      };
    }

    transactions.forEach(transaction => {
      const dateKey =
        this.getTransactionDateString(transaction.date);

      if (!dateKey) {
        return;
      }

      const key = dateKey.substring(0, 7);

      if (!monthlyData[key]) {
        return;
      }

      if (transaction.type === 'income') {
        monthlyData[key].income += Number(transaction.amount);
      } else {
        monthlyData[key].expense += Number(transaction.amount);
      }
    });

    this.chartLabels = Object.keys(monthlyData).map(key => {
      const [year, month] = key.split('-').map(Number);

      return new Date(year, month - 1, 1).toLocaleDateString(
        'en-IN',
        { month: 'short' }
      );
    });

    this.incomeChartData = Object.values(monthlyData).map(
      item => item.income
    );

    this.expenseChartData = Object.values(monthlyData).map(
      item => item.expense
    );
  }

  // ==========================================
  // BUDGETS & NOTIFICATIONS
  // ==========================================

  private getBudgetStorageKey(): string {
    return this.currentUserId
      ? `spendwise-budgets-${this.currentUserId}`
      : 'spendwise-budgets';
  }

  loadBudgets(): void {
    this.isLoadingBudgets = true;
    this.budgetErrorMessage = '';
    this.http.get<{ budget: { categories?: Record<string, number>; exists?: boolean } }>(
      this.budgetApiUrl,
      {
        headers: this.getAuthHeaders(),
        params: { month: this.currentMonthKey }
      }
    ).subscribe({
      next: response => {
        const remoteBudgets = response.budget?.categories || {};
        const hasRemoteBudgets = Object.keys(remoteBudgets).length > 0;
        const hasRemoteRecord = response.budget?.exists ?? hasRemoteBudgets;
        if (hasRemoteRecord) {
          this.setBudgets(remoteBudgets);
          this.isLoadingBudgets = false;
          this.cdr.detectChanges();
          return;
        }

        const legacyBudgets = this.readLegacyBudgets();
        if (Object.keys(legacyBudgets).length > 0) {
          this.http.put<{ budget: { categories?: Record<string, number>; exists?: boolean } }>(
            this.budgetApiUrl,
            { month: this.currentMonthKey, categories: legacyBudgets },
            { headers: this.getAuthHeaders() }
          ).subscribe({
            next: saved => {
              this.setBudgets(saved.budget?.categories || legacyBudgets);
              this.isLoadingBudgets = false;
              this.cdr.detectChanges();
            },
            error: error => {
              this.budgetErrorMessage =
                error.error?.message || 'Unable to sync your saved budgets.';
              this.setBudgets(legacyBudgets);
              this.isLoadingBudgets = false;
              this.cdr.detectChanges();
            }
          });
          return;
        }

        this.setBudgets({});
        this.isLoadingBudgets = false;
        this.cdr.detectChanges();
      },
      error: error => {
        this.budgetErrorMessage =
          error.error?.message || 'Unable to load budgets from your account.';
        this.isLoadingBudgets = false;
        this.cdr.detectChanges();
      }
    });
  }

  saveBudgets(): void {
    const updated: Record<string, number> = {};

    this.expenseBudgetCategories.forEach(cat => {
      const value = Number(this.budgetDrafts[cat]);
      if (Number.isFinite(value) && value > 0) {
        updated[cat] = Math.round(value * 100) / 100;
      }
    });

    this.isSavingBudgets = true;
    this.budgetErrorMessage = '';
    this.budgetSavedMessage = '';
    this.http.put<{ budget: { categories?: Record<string, number>; exists?: boolean } }>(
      this.budgetApiUrl,
      { month: this.currentMonthKey, categories: updated },
      { headers: this.getAuthHeaders() }
    ).subscribe({
      next: response => {
        this.setBudgets(response.budget?.categories || updated);
        localStorage.setItem(this.getBudgetStorageKey(), JSON.stringify(this.budgets));
        this.isSavingBudgets = false;
        this.budgetSavedMessage = 'Monthly budgets saved to your account.';
        this.cdr.detectChanges();
      },
      error: error => {
        this.isSavingBudgets = false;
        this.budgetErrorMessage =
          error.error?.message || 'Unable to save budgets. Please try again.';
        this.cdr.detectChanges();
      }
    });
  }

  private setBudgets(budgets: Record<string, number>): void {
    this.budgets = budgets;
    this.expenseBudgetCategories.forEach(category => {
      this.budgetDrafts[category] = budgets[category] || '';
    });
  }

  private readLegacyBudgets(): Record<string, number> {
    const saved = localStorage.getItem(this.getBudgetStorageKey());
    if (!saved) return {};

    try {
      const parsed = JSON.parse(saved) as Record<string, unknown>;
      return Object.fromEntries(
        Object.entries(parsed).filter(([category, amount]) =>
          this.expenseBudgetCategories.includes(category) &&
          typeof amount === 'number' &&
          Number.isFinite(amount) &&
          amount > 0
        )
      ) as Record<string, number>;
    } catch (error) {
      console.error('Unable to parse locally saved budgets:', error);
      return {};
    }
  }

  clearTransactionFilters(): void {
    this.txSearchQuery = '';
    this.txTypeFilter = 'all';
    this.txCategoryFilter = 'all';
    this.txStartDate = '';
    this.txEndDate = '';
  }

  toggleNotifications(): void {
    this.isNotificationsOpen = !this.isNotificationsOpen;
  }

  // ==========================================
  // PROFILE & ACCOUNT SETTINGS
  // ==========================================

  openProfileEditor(tab: 'profile' | 'security' = 'profile'): void {
    this.isProfileOpen = true;
    this.profileTab = tab;
    this.profileError = '';
    this.profileSuccess = '';
    this.passwordError = '';
    this.passwordSuccess = '';
    this.deactivateError = '';
    this.profileLoadingFromStorage();
    this.isProfileLoading = true;

    this.http.get<{ success: boolean; user: UserProfile }>(
      this.profileApiUrl,
      { headers: this.getAuthHeaders() }
    ).subscribe({
      next: response => {
        this.setProfile(response.user);
        this.isProfileLoading = false;
        this.cdr.detectChanges();
      },
      error: error => {
        this.isProfileLoading = false;
        this.profileError =
          error.error?.message || 'Unable to load your profile. Please try again.';

        if (error.status === 401) {
          this.logoutWithoutConfirmation();
        }

        this.cdr.detectChanges();
      }
    });
  }

  closeProfileEditor(): void {
    this.isProfileOpen = false;
    this.passwordForm = { currentPassword: '', newPassword: '', confirmNewPassword: '' };
    this.deactivatePassword = '';

    if (this.route.snapshot.queryParamMap.has('profile')) {
      this.router.navigate(['/dashboard'], { replaceUrl: true });
    }
  }

  saveProfile(): void {
    const fullName = this.profileForm.fullName.trim();
    const phone = this.profileForm.phone.trim();

    if (fullName.length < 3 || fullName.length > 100) {
      this.profileError = 'Name must be between 3 and 100 characters.';
      return;
    }

    this.isProfileSaving = true;
    this.profileError = '';
    this.profileSuccess = '';

    this.http.patch<{ success: boolean; user: UserProfile }>(
      this.profileApiUrl,
      { fullName, phone },
      { headers: this.getAuthHeaders() }
    ).subscribe({
      next: response => {
        this.setProfile(response.user);
        this.isProfileSaving = false;
        this.profileSuccess = 'Profile updated successfully.';
        this.cdr.detectChanges();
      },
      error: error => {
        this.isProfileSaving = false;
        this.profileError =
          error.error?.message || 'Unable to save your profile. Please try again.';

        if (error.status === 401) {
          this.logoutWithoutConfirmation();
        }

        this.cdr.detectChanges();
      }
    });
  }

  changePassword(): void {
    this.passwordError = '';
    this.passwordSuccess = '';

    const { currentPassword, newPassword, confirmNewPassword } = this.passwordForm;

    if (!currentPassword || !newPassword) {
      this.passwordError = 'Please enter your current and new passwords.';
      return;
    }

    if (newPassword.length < 6 || newPassword.length > 72) {
      this.passwordError = 'New password must be between 6 and 72 characters.';
      return;
    }

    if (newPassword !== confirmNewPassword) {
      this.passwordError = 'New passwords do not match.';
      return;
    }

    this.isPasswordSaving = true;

    this.authService.changePassword({ currentPassword, newPassword }).subscribe({
      next: response => {
        this.isPasswordSaving = false;
        this.passwordSuccess = response.message || 'Password updated successfully.';
        this.passwordForm = { currentPassword: '', newPassword: '', confirmNewPassword: '' };
        this.cdr.detectChanges();
      },
      error: error => {
        this.isPasswordSaving = false;
        this.passwordError =
          error.error?.message || 'Unable to update password.';
        this.cdr.detectChanges();
      }
    });
  }

  confirmDeactivateAccount(): void {
    this.deactivateError = '';

    if (!this.deactivatePassword) {
      this.deactivateError = 'Enter your password to confirm deactivation.';
      return;
    }

    const confirmed = window.confirm(
      'Deactivating your account will disable your sign-in access. Continue?'
    );
    if (!confirmed) {
      return;
    }

    this.isDeactivating = true;

    this.authService.deactivateAccount(this.deactivatePassword).subscribe({
      next: () => {
        this.isDeactivating = false;
        this.logoutWithoutConfirmation();
      },
      error: error => {
        this.isDeactivating = false;
        this.deactivateError =
          error.error?.message || 'Unable to deactivate account.';
        this.cdr.detectChanges();
      }
    });
  }

  private profileLoadingFromStorage(): void {
    const user = localStorage.getItem('user');

    if (!user) {
      this.profileEmail = '';
      this.profileForm = { fullName: this.userName, phone: '' };
      return;
    }

    try {
      const profile = JSON.parse(user) as Partial<UserProfile>;
      this.profileEmail = profile.email || '';
      this.profileForm = {
        fullName: profile.fullName || this.userName,
        phone: profile.phone || ''
      };
    } catch {
      this.profileEmail = '';
      this.profileForm = { fullName: this.userName, phone: '' };
    }
  }

  private setProfile(profile: UserProfile): void {
    this.userName = profile.fullName;
    this.currentUserId = profile.userId;
    this.profileEmail = profile.email;
    this.profileForm = {
      fullName: profile.fullName,
      phone: profile.phone || ''
    };

    const savedUser = localStorage.getItem('user');
    let existingUser: Record<string, unknown> = {};

    if (savedUser) {
      try {
        existingUser = JSON.parse(savedUser) as Record<string, unknown>;
      } catch {
        existingUser = {};
      }
    }

    localStorage.setItem('user', JSON.stringify({
      ...existingUser,
      ...profile
    }));
  }

  // ==========================================
  // ADD / EDIT / DELETE TRANSACTION
  // ==========================================

  openExpenseDrawer(): void {
    this.editingTransactionId = null;
    this.drawerError = '';
    this.errorMessage = '';
    this.isAmountKeypadOpen = false;
    this.resetTransactionForm();
    this.isExpenseDrawerOpen = true;
  }

  openEditDrawer(transaction: Transaction): void {
    this.editingTransactionId = transaction.transactionId;
    this.drawerError = '';
    this.errorMessage = '';
    this.isAmountKeypadOpen = false;
    this.transactionType = transaction.type;
    this.transactionForm = {
      amount: transaction.amount,
      title: transaction.title,
      category: transaction.category,
      date: this.getTransactionDateString(transaction.date) || this.todayDate,
      note: transaction.note || ''
    };
    this.isExpenseDrawerOpen = true;
  }

  closeExpenseDrawer(): void {
    this.isExpenseDrawerOpen = false;
    this.isAmountKeypadOpen = false;
    this.editingTransactionId = null;
    this.drawerError = '';
  }

  openAmountKeypad(): void {
    this.isAmountKeypadOpen = true;
  }

  closeAmountKeypad(): void {
    this.isAmountKeypadOpen = false;
  }

  addPresetAmount(increment: number): void {
    const current = Number(this.transactionForm.amount || 0);
    const base = Number.isFinite(current) && current > 0 ? current : 0;
    const next = Math.min(Math.round((base + increment) * 100) / 100, 100000000);
    this.transactionForm.amount = String(next);
  }

  enterAmountCharacter(character: string): void {
    const currentAmount = String(this.transactionForm.amount ?? '');

    if (character === '.') {
      if (currentAmount.includes('.')) {
        return;
      }

      this.transactionForm.amount = currentAmount ? `${currentAmount}.` : '0.';
      return;
    }

    if (!/^\d$/.test(character)) {
      return;
    }

    const decimalIndex = currentAmount.indexOf('.');
    if (decimalIndex !== -1 && currentAmount.length - decimalIndex > 2) {
      return;
    }

    const nextAmount = currentAmount === '0'
      ? character
      : `${currentAmount}${character}`;

    this.transactionForm.amount = nextAmount;
  }

  deleteAmountCharacter(): void {
    const currentAmount = String(this.transactionForm.amount ?? '');
    this.transactionForm.amount = currentAmount.slice(0, -1) || null;
  }

  clearAmount(): void {
    this.transactionForm.amount = null;
  }

  openBudgetKeypad(category: string): void {
    if (this.isMobileViewport) {
      this.activeBudgetKeypadCategory = category;
    }
  }

  closeBudgetKeypad(): void {
    this.activeBudgetKeypadCategory = null;
  }

  enterBudgetAmountCharacter(character: string): void {
    const category = this.activeBudgetKeypadCategory;
    if (!category) return;

    const current = String(this.budgetDrafts[category] ?? '');
    if (character === '.') {
      if (!current.includes('.')) {
        this.budgetDrafts[category] = current ? `${current}.` : '0.';
      }
      return;
    }
    if (!/^\d$/.test(character)) return;

    const decimalIndex = current.indexOf('.');
    if (decimalIndex !== -1 && current.length - decimalIndex > 2) return;
    const next = current === '0' ? character : `${current}${character}`;
    if (Number(next) <= 1000000000) {
      this.budgetDrafts[category] = next;
    }
  }

  deleteBudgetAmountCharacter(): void {
    const category = this.activeBudgetKeypadCategory;
    if (!category) return;
    const current = String(this.budgetDrafts[category] ?? '');
    this.budgetDrafts[category] = current.slice(0, -1) || '';
  }

  clearBudgetAmount(): void {
    if (this.activeBudgetKeypadCategory) {
      this.budgetDrafts[this.activeBudgetKeypadCategory] = '';
    }
  }

  addBudgetPresetAmount(increment: number): void {
    const category = this.activeBudgetKeypadCategory;
    if (!category) return;
    const current = Number(this.budgetDrafts[category] || 0);
    const base = Number.isFinite(current) && current > 0 ? current : 0;
    this.budgetDrafts[category] = String(
      Math.min(Math.round((base + increment) * 100) / 100, 1000000000)
    );
  }

  resetTransactionForm(): void {
    this.transactionType = 'expense';

    this.transactionForm = {
      amount: null,
      title: '',
      category: '',
      date: this.getLocalDateString(new Date()),
      note: ''
    };
  }

  saveTransaction(form: NgForm): void {
    this.drawerError = '';
    const amount = Number(this.transactionForm.amount);

    if (!Number.isFinite(amount) || amount <= 0 || amount > 100000000) {
      this.drawerError = 'Please enter a valid amount greater than zero.';
      return;
    }

    if (!this.transactionForm.category) {
      this.drawerError = 'Please select a category.';
      return;
    }

    if (!this.transactionForm.date) {
      this.drawerError = 'Please select a valid date.';
      return;
    }

    if (form.invalid) {
      this.drawerError = 'Please check all required transaction fields.';
      return;
    }

    const payload = {
      title: this.transactionForm.title.trim() ||
        `${this.transactionForm.category} ${this.transactionType}`,
      amount,
      type: this.transactionType,
      category: this.transactionForm.category,
      date: this.transactionForm.date,
      note: this.transactionForm.note.trim()
    };

    this.isSaving = true;
    this.errorMessage = '';

    const request$ = this.editingTransactionId
      ? this.http.put<any>(
          `${this.apiUrl}/${this.editingTransactionId}`,
          payload,
          { headers: this.getAuthHeaders() }
        )
      : this.http.post<any>(
          this.apiUrl,
          payload,
          { headers: this.getAuthHeaders() }
        );

    request$.subscribe({
      next: (response) => {
        this.isSaving = false;

        if (response.success) {
          this.closeExpenseDrawer();
          this.resetTransactionForm();
          form.resetForm({
            amount: null,
            title: '',
            category: '',
            date: this.getLocalDateString(new Date()),
            note: ''
          });
          this.cdr.detectChanges();
          this.loadDashboardData();
        }
      },
      error: (error) => {
        this.isSaving = false;
        this.drawerError =
          error.error?.message || 'Unable to save transaction.';

        if (error.status === 401) {
          this.logoutWithoutConfirmation();
        }

        this.cdr.detectChanges();
      }
    });
  }

  deleteTransaction(transaction: Transaction): void {
    const confirmed = window.confirm(
      `Delete "${transaction.title}" (₹${transaction.amount})?`
    );

    if (!confirmed) {
      return;
    }

    this.http.delete<any>(
      `${this.apiUrl}/${transaction.transactionId}`,
      { headers: this.getAuthHeaders() }
    ).subscribe({
      next: () => {
        this.loadDashboardData();
      },
      error: (error) => {
        this.errorMessage =
          error.error?.message || 'Unable to delete transaction.';

        if (error.status === 401) {
          this.logoutWithoutConfirmation();
        }

        this.cdr.detectChanges();
      }
    });
  }

  // ==========================================
  // CHART CREATION
  // ==========================================

  private recreateChartIfNeeded(): void {
    const canvas = document.getElementById('incomeExpenseChart') as HTMLCanvasElement | null;
    if (!canvas) {
      return;
    }

    if (this.incomeExpenseChart && this.incomeExpenseChart.canvas !== canvas) {
      this.incomeExpenseChart.destroy();
      this.incomeExpenseChart = undefined;
    }

    if (!this.incomeExpenseChart) {
      this.createIncomeExpenseChart();
    } else {
      this.updateIncomeExpenseChart();
    }
  }

  createIncomeExpenseChart(): void {
    const canvas = document.getElementById(
      'incomeExpenseChart'
    ) as HTMLCanvasElement;

    if (!canvas) {
      return;
    }

    const textColor = this.isDarkMode
      ? '#cbd5e1'
      : '#64748b';

    const gridColor = this.isDarkMode
      ? '#334155'
      : '#e2e8f0';

    this.incomeExpenseChart = new Chart(canvas, {
      type: 'bar',
      data: {
        labels: this.chartLabels,
        datasets: [
          {
            label: 'Income',
            data: this.incomeChartData,
            backgroundColor: '#0f766e',
            borderRadius: 6,
            barThickness: 16
          },
          {
            label: 'Expenses',
            data: this.expenseChartData,
            backgroundColor: '#f59e0b',
            borderRadius: 6,
            barThickness: 16
          }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: {
            position: 'top',
            align: 'end',
            labels: {
              color: textColor,
              usePointStyle: true,
              boxWidth: 8,
              padding: 20
            }
          },
          tooltip: {
            callbacks: {
              label: (context) => {
                const amount = context.parsed.y ?? 0;
                return `${context.dataset.label}: ₹${amount.toLocaleString('en-IN')}`;
              }
            }
          }
        },
        scales: {
          x: {
            grid: { display: false },
            ticks: { color: textColor }
          },
          y: {
            beginAtZero: true,
            grid: { color: gridColor },
            ticks: {
              color: textColor,
              callback: (value) =>
                `₹${Number(value).toLocaleString('en-IN')}`
            }
          }
        }
      }
    });
  }

  private updateIncomeExpenseChart(): void {
    if (!this.incomeExpenseChart) {
      return;
    }

    this.incomeExpenseChart.data.labels = this.chartLabels;
    this.incomeExpenseChart.data.datasets[0].data = this.incomeChartData;
    this.incomeExpenseChart.data.datasets[1].data = this.expenseChartData;
    this.incomeExpenseChart.update();
  }

  // ==========================================
  // THEME
  // ==========================================

  toggleTheme(): void {
    this.isDarkMode = !this.isDarkMode;
    const theme = this.isDarkMode ? 'dark' : 'light';
    this.authService.cacheThemePreference(theme);

    this.updateChartTheme();
    this.authService.updateThemePreference(theme).subscribe({
      next: response => {
        this.authService.cacheThemePreference(response.preferences.theme);
      },
      error: error => {
        this.errorMessage =
          error.error?.message || 'Theme changed on this device but could not be saved to your account.';
        this.cdr.detectChanges();
      }
    });
  }

  updateChartTheme(): void {
    if (!this.incomeExpenseChart) {
      return;
    }

    const textColor = this.isDarkMode ? '#cbd5e1' : '#64748b';
    const gridColor = this.isDarkMode ? '#334155' : '#e2e8f0';

    const scales = this.incomeExpenseChart.options.scales;

    if (scales?.['x']?.ticks) {
      scales['x'].ticks.color = textColor;
    }
    if (scales?.['y']?.ticks) {
      scales['y'].ticks.color = textColor;
    }
    if (scales?.['y']?.grid) {
      scales['y'].grid.color = gridColor;
    }

    const legend = this.incomeExpenseChart.options.plugins?.legend;
    if (legend?.labels) {
      legend.labels.color = textColor;
    }

    this.incomeExpenseChart.update();
  }

  // ==========================================
  // COMPONENT DESTROY
  // ==========================================

  ngOnDestroy(): void {
    this.routeDataSub?.unsubscribe();
    this.incomeExpenseChart?.destroy();
  }
}
