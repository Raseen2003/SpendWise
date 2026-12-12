import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideRouter } from '@angular/router';
import { Dashboard } from './dashboard';

describe('Dashboard', () => {
  let component: Dashboard;
  let fixture: ComponentFixture<Dashboard>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [Dashboard],
      providers: [provideHttpClient(), provideRouter([])],
    }).compileComponents();

    localStorage.setItem('token', 'test-token');
    fixture = TestBed.createComponent(Dashboard);
    component = fixture.componentInstance;
    vi.spyOn(component, 'loadDashboardData').mockImplementation(() => {});
    fixture.detectChanges();
    await fixture.whenStable();
  });

  afterEach(() => {
    localStorage.removeItem('token');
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

  it('filters mobile activity by the selected day and transaction type', () => {
    component.selectedDate = '2026-12-12';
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
});
