import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideRouter } from '@angular/router';
import { Reports } from './reports';

describe('Reports', () => {
  let component: Reports;
  let fixture: ComponentFixture<Reports>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [Reports],
      providers: [provideHttpClient(), provideRouter([])]
    }).compileComponents();

    fixture = TestBed.createComponent(Reports);
    component = fixture.componentInstance;
    vi.spyOn(component, 'loadTransactions').mockImplementation(() => {});
    fixture.detectChanges();
  });

  it('calculates daily totals and comparison for the selected date', () => {
    component.selectedDate = '2025-05-04';
    component.allTransactions = [
      {
        transactionId: 'previous',
        title: 'Groceries',
        amount: 100,
        type: 'expense',
        category: 'Food',
        date: '2025-05-03'
      },
      {
        transactionId: 'current-expense',
        title: 'Lunch',
        amount: 75,
        type: 'expense',
        category: 'Food',
        date: '2025-05-04'
      },
      {
        transactionId: 'current-income',
        title: 'Pay',
        amount: 500,
        type: 'income',
        category: 'Salary',
        date: '2025-05-04'
      }
    ];

    expect(component.dailyExpenseTotal).toBe(75);
    expect(component.dailyIncomeTotal).toBe(500);
    expect(component.dailyNet).toBe(425);
    expect(component.dailyComparison).toBe(-25);
  });

  it('calculates past-month average spending over the month days', () => {
    component.selectedMonth = '2025-02';
    component.allTransactions = [
      {
        transactionId: 'one',
        title: 'Rent',
        amount: 280,
        type: 'expense',
        category: 'Bills',
        date: '2025-02-01'
      }
    ];

    expect(component.averageDailySpending).toBe(10);
  });

  it('ignores empty and future report date selections', () => {
    const selectedDate = component.selectedDate;
    const selectedMonth = component.selectedMonth;

    component.onDateChange('');
    component.onDateChange('9999-12-31');
    component.onMonthChange('');
    component.onMonthChange('9999-12');

    expect(component.selectedDate).toBe(selectedDate);
    expect(component.selectedMonth).toBe(selectedMonth);
  });
});
