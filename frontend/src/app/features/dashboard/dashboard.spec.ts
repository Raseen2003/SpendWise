import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { environment } from '../../../environments/environment';
import { Dashboard } from './dashboard';

describe('Dashboard', () => {
  let component: Dashboard;
  let fixture: ComponentFixture<Dashboard>;
  let http: HttpTestingController;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [Dashboard],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([])
      ],
    }).compileComponents();

    localStorage.setItem('token', 'test-token');
    localStorage.setItem('user', JSON.stringify({
      userId: 'user-1',
      fullName: 'Test User'
    }));
    fixture = TestBed.createComponent(Dashboard);
    component = fixture.componentInstance;
    vi.spyOn(component, 'loadDashboardData').mockImplementation(() => {});
    http = TestBed.inject(HttpTestingController);
    fixture.detectChanges();

    http.expectOne(request =>
      request.url === `${environment.apiBaseUrl}/budgets` &&
      request.params.get('month') === component.currentMonthKey
    ).flush({ budget: { categories: {} } });
    http.expectOne(`${environment.apiBaseUrl}/recurring`)
      .flush({ recurring: [] });
    await fixture.whenStable();
  });

  afterEach(() => {
    http.verify();
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    localStorage.removeItem('spendwise-budgets-user-1');
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('enters currency amounts with the mobile keypad and limits precision to two decimals', () => {
    component.enterAmountCharacter('1');
    component.enterAmountCharacter('2');
    component.enterAmountCharacter('.');
    component.enterAmountCharacter('3');
    component.enterAmountCharacter('4');
    component.enterAmountCharacter('5');
    component.enterAmountCharacter('.');

    expect(component.transactionForm.amount).toBe('12.34');

    component.deleteAmountCharacter();
    expect(component.transactionForm.amount).toBe('12.3');

    component.clearAmount();
    expect(component.transactionForm.amount).toBeNull();
  });

  it('enters budget limits with the mobile amount keypad', () => {
    component.isMobileViewport = true;
    component.openBudgetKeypad('Food');
    component.enterBudgetAmountCharacter('1');
    component.enterBudgetAmountCharacter('2');
    component.enterBudgetAmountCharacter('.');
    component.enterBudgetAmountCharacter('5');
    component.enterBudgetAmountCharacter('6');
    component.enterBudgetAmountCharacter('7');

    expect(component.budgetDrafts['Food']).toBe('12.56');
    component.deleteBudgetAmountCharacter();
    expect(component.budgetDrafts['Food']).toBe('12.5');
  });

  it('migrates existing local category budgets to the account API', () => {
    localStorage.setItem('user', JSON.stringify({
      userId: 'user-1',
      fullName: 'Test User'
    }));
    localStorage.setItem('spendwise-budgets-user-1', JSON.stringify({
      Food: 12000,
      Bills: 5000
    }));

    component.loadBudgets();
    http.expectOne(request =>
      request.url === `${environment.apiBaseUrl}/budgets` &&
      request.params.get('month') === component.currentMonthKey
    ).flush({ budget: { categories: {} } });

    const migration = http.expectOne(`${environment.apiBaseUrl}/budgets`);
    expect(migration.request.method).toBe('PUT');
    expect(migration.request.body.categories).toEqual({ Food: 12000, Bills: 5000 });
    migration.flush({
      budget: { categories: { Food: 12000, Bills: 5000 } }
    });

    expect(component.budgets).toEqual({ Food: 12000, Bills: 5000 });
    expect(component.budgetDrafts['Food']).toBe(12000);
  });

  it('filters mobile activity by the selected day and transaction type', () => {
    component.selectedDate = '2026-12-12';
    component.activityDateFilter = '2026-12-12';
    component.allTransactions = [
      {
        transactionId: 'expense-1',
        title: 'Lunch',
        amount: 56,
        type: 'expense',
        category: 'Food',
        date: '2026-12-12'
      },
      {
        transactionId: 'income-1',
        title: 'Salary',
        amount: 15000,
        type: 'income',
        category: 'Salary',
        date: '2026-12-12'
      },
      {
        transactionId: 'expense-2',
        title: 'Tea',
        amount: 23,
        type: 'expense',
        category: 'Food',
        date: '2026-12-11'
      }
    ];

    expect(component.mobileActivityTransactions).toHaveLength(2);
    expect(component.mobileActivityExpenseTotal).toBe(56);

    component.activityFilter = 'expense';

    expect(component.mobileActivityTransactions.map(({ title }) => title))
      .toEqual(['Lunch']);
  });

  it('shows all recorded activity by default and supports an explicit activity date', () => {
    component.allTransactions = [
      {
        transactionId: 'today-expense',
        title: 'Lunch',
        amount: 56,
        type: 'expense',
        category: 'Food',
        date: '2026-12-12'
      },
      {
        transactionId: 'past-expense',
        title: 'Tea',
        amount: 23,
        type: 'expense',
        category: 'Food',
        date: '2026-12-11'
      }
    ];

    expect(component.mobileActivityTransactions).toHaveLength(2);
    expect(component.mobileActivityExpenseTotal).toBe(79);

    component.activityDateFilter = '2026-12-12';
    expect(component.mobileActivityTransactions.map(({ title }) => title))
      .toEqual(['Lunch']);
    expect(component.mobileActivityExpenseTotal).toBe(56);
  });

  it('shows recurring reminders due today or tomorrow on the dashboard', () => {
    const tomorrow = new Date(`${component.todayDate}T12:00:00`);
    tomorrow.setDate(tomorrow.getDate() + 1);
    const tomorrowDate = [
      tomorrow.getFullYear(),
      String(tomorrow.getMonth() + 1).padStart(2, '0'),
      String(tomorrow.getDate()).padStart(2, '0')
    ].join('-');

    component.recurringReminders = [
      {
        _id: 'today',
        title: 'Rent',
        amount: 1200,
        type: 'expense',
        frequency: 'monthly',
        nextDueDate: component.todayDate,
        autoLog: true,
        isActive: true
      },
      {
        _id: 'tomorrow',
        title: 'Subscription',
        amount: 500,
        type: 'expense',
        frequency: 'monthly',
        nextDueDate: tomorrowDate,
        autoLog: false,
        isActive: true
      }
    ];

    expect(component.upcomingRecurringReminders.map(({ _id }) => _id))
      .toEqual(['today', 'tomorrow']);
    expect(component.recurringReminderLabel(component.recurringReminders[0]))
      .toBe('Due today');
    expect(component.recurringReminderLabel(component.recurringReminders[1]))
      .toBe('Due tomorrow');
  });

  it('calculates daily category, average, and comparison insights', () => {
    component.selectedDate = '2026-12-12';
    component.allTransactions = [
      {
        transactionId: 'previous-expense',
        title: 'Coffee',
        amount: 40,
        type: 'expense',
        category: 'Food',
        date: '2026-12-11'
      },
      {
        transactionId: 'today-expense-1',
        title: 'Lunch',
        amount: 60,
        type: 'expense',
        category: 'Food',
        date: '2026-12-12'
      },
      {
        transactionId: 'today-expense-2',
        title: 'Notebook',
        amount: 40,
        type: 'expense',
        category: 'Shopping',
        date: '2026-12-12'
      },
      {
        transactionId: 'today-income',
        title: 'Pay',
        amount: 500,
        type: 'income',
        category: 'Salary',
        date: '2026-12-12'
      }
    ];
    component.filterDailyExpenses();

    expect(component.dailySpendChange).toBe(150);
    expect(component.averageDailyExpense).toBe(50);
    expect(component.topDailyCategory).toEqual({ category: 'Food', amount: 60 });
    expect(component.dailyIncomeTotal - component.dailyTotal).toBe(400);
  });

  it('calculates today expenses independently of the selected insights date', () => {
    component.selectedDate = '2026-12-11';
    component.allTransactions = [
      {
        transactionId: 'today-expense',
        title: 'Lunch',
        amount: 75,
        type: 'expense',
        category: 'Food',
        date: component.todayDate
      },
      {
        transactionId: 'today-income',
        title: 'Pay',
        amount: 500,
        type: 'income',
        category: 'Salary',
        date: component.todayDate
      },
      {
        transactionId: 'selected-day-expense',
        title: 'Coffee',
        amount: 20,
        type: 'expense',
        category: 'Food',
        date: '2026-12-11'
      }
    ];

    expect(component.todayExpenseTotal).toBe(75);
  });

  it('filters transactions by search query, type, category, and date range', () => {
    component.allTransactions = [
      {
        transactionId: 'tx-1',
        title: 'Groceries',
        amount: 250,
        type: 'expense',
        category: 'Food',
        date: '2026-12-10',
        note: 'Supermarket'
      },
      {
        transactionId: 'tx-2',
        title: 'Salary',
        amount: 5000,
        type: 'income',
        category: 'Salary',
        date: '2026-12-01'
      }
    ];

    component.txSearchQuery = 'supermarket';
    expect(component.filteredTransactions.map(t => t.transactionId)).toEqual(['tx-1']);

    component.txSearchQuery = '';
    component.txTypeFilter = 'income';
    expect(component.filteredTransactions.map(t => t.transactionId)).toEqual(['tx-2']);

    component.clearTransactionFilters();
    expect(component.filteredTransactions).toHaveLength(2);
  });

  it('populates edit drawer and resets drawer state on openExpenseDrawer', () => {
    component.openEditDrawer({
      transactionId: 'tx-1',
      title: 'Lunch',
      amount: 120,
      type: 'expense',
      category: 'Food',
      date: '2026-12-12T00:00:00.000Z',
      note: 'With team'
    });

    expect(component.editingTransactionId).toBe('tx-1');
    expect(component.transactionForm.title).toBe('Lunch');
    expect(component.transactionForm.note).toBe('With team');
    expect(component.transactionForm.date).toBe('2026-12-12');

    component.openExpenseDrawer();
    expect(component.editingTransactionId).toBeNull();
    expect(component.transactionForm.title).toBe('');
    expect(component.transactionForm.date).toBe(component.todayDate);
    expect(component.isAmountKeypadOpen).toBe(false);

    component.openAmountKeypad();
    expect(component.isAmountKeypadOpen).toBe(true);

    component.addPresetAmount(100);
    expect(component.transactionForm.amount).toBe('100');

    component.closeAmountKeypad();
    expect(component.isAmountKeypadOpen).toBe(false);
  });
});
