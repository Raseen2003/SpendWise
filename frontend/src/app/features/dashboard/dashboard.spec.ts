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
});
