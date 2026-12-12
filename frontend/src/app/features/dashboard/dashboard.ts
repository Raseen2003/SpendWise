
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
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { ActivatedRoute, Router, RouterLink, RouterLinkActive } from '@angular/router';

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

  private readonly apiUrl = 'https://spendwise-backend-bi6c.onrender.com/api/transactions';
  private readonly profileApiUrl = 'https://spendwise-backend-bi6c.onrender.com/api/auth/me';

  constructor(
    private router: Router,
    private route: ActivatedRoute,
    private http: HttpClient,
    private cdr: ChangeDetectorRef
  ) {}

  // General dashboard
  isDarkMode = false;
  userName = 'User';

  isLoading = true;
  isSaving = false;
  errorMessage = '';
  isProfileOpen = false;
  isProfileLoading = false;
  isProfileSaving = false;
  profileError = '';
  profileSuccess = '';
  profileEmail = '';
  profileForm = { fullName: '', phone: '' };

  // Chart
  private incomeExpenseChart?: Chart;

  private chartLabels: string[] = [];
  private incomeChartData: number[] = [];
  private expenseChartData: number[] = [];

  // Expense drawer
  isExpenseDrawerOpen = false;
  isMobileViewport = false;

  transactionType: 'expense' | 'income' = 'expense';

  categories = [
    'Food',
    'Shopping',
    'Transport',
    'Bills',
    'Entertainment',
    'Health',
    'Education',
    'Salary',
    'Freelance',
    'Other'
  ];

  readonly mobileCategoryOptions = [
    'Food',
    'Shopping',
    'Education',
    'Transport',
    'Bills',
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
    date: this.getLocalDateString(new Date())
  };

  // Sidebar navigation
  navigationItems = [
    { label: 'Dashboard', icon: 'dashboard', route: '/dashboard' },
    { label: 'Transactions', icon: 'receipt_long', route: '/transactions' },
    { label: 'Budgets', icon: 'account_balance_wallet', route: '/budgets' },
    { label: 'Reports', icon: 'bar_chart', route: '/reports' }
  ];

  mobileView: 'home' | 'activity' = 'home';
  activityFilter: 'all' | 'expense' | 'income' = 'all';

  get greetingName(): string {
    return this.userName.trim().split(/\s+/)[0] || 'User';
  }

  readonly categoryIcons: Record<string, string> = {
    Food: 'restaurant',
    Shopping: 'shopping_bag',
    Transport: 'directions_car',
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
        const isSelectedDay =
          this.getTransactionDateString(transaction.date) === this.selectedDate;
        const matchesFilter =
          this.activityFilter === 'all' ||
          transaction.type === this.activityFilter;

        return isSelectedDay && matchesFilter;
      })
      .sort((first, second) =>
        new Date(second.date).getTime() - new Date(first.date).getTime()
      );
  }

  get mobileActivityExpenseTotal(): number {
    return this.allTransactions
      .filter(transaction =>
        transaction.type === 'expense' &&
        this.getTransactionDateString(transaction.date) === this.selectedDate
      )
      .reduce((total, transaction) => total + Number(transaction.amount), 0);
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

    // MongoDB date-only values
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
    const token = localStorage.getItem('token');

    if (!token) {
      this.router.navigate(['/login']);
      return;
    }

    const user = localStorage.getItem('user');

    if (user) {
      try {
        const userData = JSON.parse(user);
        this.userName = userData.fullName || 'User';
      } catch {
        this.userName = 'User';
      }
    }

    const savedTheme = localStorage.getItem('spendwise-theme');
    this.isDarkMode = savedTheme === 'dark';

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

  ngAfterViewInit(): void {
    this.createIncomeExpenseChart();
  }

  // ==========================================
  // AUTHENTICATION
  // ==========================================

  private getAuthHeaders(): HttpHeaders {
    const token = localStorage.getItem('token');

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
    localStorage.removeItem('token');
    localStorage.removeItem('authToken');
    localStorage.removeItem('user');
    localStorage.removeItem('userName');
    localStorage.removeItem('userRole');

    this.router.navigate(['/login']);
  }

  // ==========================================
  // LOAD DASHBOARD DATA
  // ==========================================

  loadDashboardData(): void {
    this.isLoading = true;
    this.errorMessage = '';

    // Load monthly summary
    this.http.get<any>(
      `${this.apiUrl}/summary`,
      { headers: this.getAuthHeaders() }
    ).subscribe({
      next: (response) => {
        console.log('Summary API response:', response);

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
        console.error('Summary loading error:', error);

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
        console.log('Transactions API response:', response);

        const transactions: Transaction[] =
          response.transactions || [];

        this.allTransactions = transactions;

        // Update recent transactions
        this.setRecentTransactions(transactions);

        // Update daily expense tracker
        this.filterDailyExpenses();

        // Update monthly chart
        this.prepareMonthlyChart(transactions);

        this.isLoading = false;

        this.updateIncomeExpenseChart();

        this.cdr.detectChanges();
      },

      error: (error) => {
        console.error('Transactions loading error:', error);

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

    // Get expenses for selected date
    this.dailyExpenses = this.allTransactions.filter(transaction => {

      if (transaction.type !== 'expense') {
        return false;
      }

      const transactionDate =
        this.getTransactionDateString(transaction.date);

      return transactionDate === this.selectedDate;
    });

    // Calculate total daily expenses
    this.dailyTotal = this.dailyExpenses.reduce(
      (total, transaction) =>
        total + Number(transaction.amount),
      0
    );

    // Calculate category-wise spending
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

  // Change selected date from date picker
  onDailyDateChange(date: string): void {
    if (!date) {
      return;
    }

    this.selectedDate = date;
    this.filterDailyExpenses();
  }

  // Previous day
  previousDay(): void {
    const date = new Date(`${this.selectedDate}T12:00:00`);

    date.setDate(date.getDate() - 1);

    this.selectedDate = this.getLocalDateString(date);

    this.filterDailyExpenses();
  }

  // Next day
  nextDay(): void {
    const date = new Date(`${this.selectedDate}T12:00:00`);

    date.setDate(date.getDate() + 1);

    const today = this.getLocalDateString(new Date());
    const nextDate = this.getLocalDateString(date);

    // Don't allow selecting a future date
    if (nextDate > today) {
      return;
    }

    this.selectedDate = nextDate;

    this.filterDailyExpenses();
  }

  // Return to today
  goToToday(): void {
    this.selectedDate = this.getLocalDateString(new Date());

    this.filterDailyExpenses();
  }

  // Check whether selected date is today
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

    this.recentTransactions = transactions
      .slice(0, 5)
      .map(transaction => {

        const category = transaction.category;

        const categoryIcons: Record<string, string> = {
          Food: 'restaurant',
          Shopping: 'shopping_bag',
          Transport: 'directions_car',
          Bills: 'receipt',
          Entertainment: 'movie',
          Health: 'medical_services',
          Education: 'school',
          Salary: 'payments',
          Freelance: 'work',
          Other: 'category'
        };

        const categoryColors: Record<string, string> = {
          Food: 'food',
          Shopping: 'shopping',
          Transport: 'shopping',
          Bills: 'bills',
          Salary: 'salary',
          Freelance: 'salary'
        };

        return {
          ...transaction,
          amount: Number(transaction.amount),

          icon: categoryIcons[category] || 'category',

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

    // Prepare last seven months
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
  // ADD TRANSACTION DRAWER
  // ==========================================

  openExpenseDrawer(): void {
    this.errorMessage = '';
    this.isExpenseDrawerOpen = true;
  }

  openProfileEditor(): void {
    this.isProfileOpen = true;
    this.profileError = '';
    this.profileSuccess = '';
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

    if (this.route.snapshot.queryParamMap.has('profile')) {
      this.router.navigate(['/dashboard'], { replaceUrl: true });
    }
  }

  saveProfile(): void {
    const fullName = this.profileForm.fullName.trim();
    const phone = this.profileForm.phone.trim();

    if (fullName.length < 3) {
      this.profileError = 'Name must be at least 3 characters.';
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

  closeExpenseDrawer(): void {
    this.isExpenseDrawerOpen = false;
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

  resetTransactionForm(): void {
    this.transactionType = 'expense';

    this.transactionForm = {
      amount: null,
      title: '',
      category: '',
      date: this.getLocalDateString(new Date())
    };
  }

  // Save transaction to MongoDB
  saveTransaction(form: NgForm): void {
    const amount = Number(this.transactionForm.amount);

    if (
      form.invalid ||
      !Number.isFinite(amount) ||
      amount <= 0
    ) {
      return;
    }

    const payload = {
      title: this.transactionForm.title.trim() ||
        `${this.transactionForm.category} ${this.transactionType}`,
      amount,
      type: this.transactionType,
      category: this.transactionForm.category,
      date: this.transactionForm.date
    };

    this.isSaving = true;
    this.errorMessage = '';

    this.http.post<any>(
      this.apiUrl,
      payload,
      { headers: this.getAuthHeaders() }
    ).subscribe({

      next: (response) => {

        this.isSaving = false;

        if (response.success) {

          this.closeExpenseDrawer();

          this.resetTransactionForm();

          form.resetForm();

          this.cdr.detectChanges();

          // Reload actual data from MongoDB
          this.loadDashboardData();
        }
      },

      error: (error) => {

        this.isSaving = false;

        console.error('Transaction save error:', error);

        this.errorMessage =
          error.error?.message || 'Unable to save transaction.';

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
            grid: {
              display: false
            },

            ticks: {
              color: textColor
            }
          },

          y: {
            beginAtZero: true,

            grid: {
              color: gridColor
            },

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

  // Refresh chart with API data
  private updateIncomeExpenseChart(): void {

    if (!this.incomeExpenseChart) {
      return;
    }

    this.incomeExpenseChart.data.labels = this.chartLabels;

    this.incomeExpenseChart.data.datasets[0].data =
      this.incomeChartData;

    this.incomeExpenseChart.data.datasets[1].data =
      this.expenseChartData;

    this.incomeExpenseChart.update();
  }

  // ==========================================
  // THEME
  // ==========================================

  toggleTheme(): void {

    this.isDarkMode = !this.isDarkMode;

    localStorage.setItem(
      'spendwise-theme',
      this.isDarkMode ? 'dark' : 'light'
    );

    this.updateChartTheme();
  }

  updateChartTheme(): void {

    if (!this.incomeExpenseChart) {
      return;
    }

    const textColor = this.isDarkMode
      ? '#cbd5e1'
      : '#64748b';

    const gridColor = this.isDarkMode
      ? '#334155'
      : '#e2e8f0';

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

    const legend =
      this.incomeExpenseChart.options.plugins?.legend;

    if (legend?.labels) {
      legend.labels.color = textColor;
    }

    this.incomeExpenseChart.update();
  }

  // ==========================================
  // COMPONENT DESTROY
  // ==========================================

  ngOnDestroy(): void {
    this.incomeExpenseChart?.destroy();
  }
}
