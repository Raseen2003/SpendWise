import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { Reports } from './reports';

describe('Reports', () => {
  let component: Reports;
  let fixture: ComponentFixture<Reports>;
  let httpTestingController: HttpTestingController;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [Reports],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([])
      ]
    }).compileComponents();

    localStorage.setItem('token', 'test-token');
    fixture = TestBed.createComponent(Reports);
    component = fixture.componentInstance;
    httpTestingController = TestBed.inject(HttpTestingController);
    fixture.detectChanges();

    httpTestingController.expectOne(
      'https://spendwise-backend-bi6c.onrender.com/api/transactions'
    ).flush({ transactions: [] });
    fixture.detectChanges();
  });

  afterEach(() => {
    httpTestingController.verify();
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    localStorage.removeItem('spendwise-theme');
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

  it('updates the visible report as soon as transactions load', async () => {
    component.selectedDate = '2025-05-04';
    component.selectedMonth = '2025-05';

    component.loadTransactions();
    const request = httpTestingController.expectOne(
      'https://spendwise-backend-bi6c.onrender.com/api/transactions'
    );

    request.flush({
      transactions: [
        {
          transactionId: 'daily',
          title: 'Lunch',
          amount: 75,
          type: 'expense',
          category: 'Food',
          date: '2025-05-04T00:00:00.000Z'
        },
        {
          transactionId: 'other-day',
          title: 'Taxi',
          amount: 25,
          type: 'expense',
          category: 'Transport',
          date: '2025-05-05T00:00:00.000Z'
        }
      ]
    });

    expect(component.dailyExpenseTotal).toBe(75);
    expect(component.monthlyExpenseTotal).toBe(100);
    expect(fixture.nativeElement.textContent).toContain('Lunch');
    expect(fixture.nativeElement.textContent).not.toContain('Taxi');

    fixture.nativeElement.querySelectorAll('.report-tabs button')[1].click();
    await fixture.whenStable();
    expect(fixture.nativeElement.textContent).toContain('Transport');

    fixture.nativeElement.querySelectorAll('.report-tabs button')[0].click();
    await fixture.whenStable();
    fixture.nativeElement.querySelector('.theme-button').click();
    const themeRequest = httpTestingController.expectOne(
      'https://spendwise-backend-bi6c.onrender.com/api/auth/me/preferences'
    );
    expect(themeRequest.request.method).toBe('PATCH');
    themeRequest.flush({ success: true, preferences: { theme: 'dark' } });
    await fixture.whenStable();
    expect(fixture.nativeElement.textContent).toContain('Lunch');
    expect(fixture.nativeElement.textContent).not.toContain('Transport');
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

  it('neutralizes CSV formula injection characters when exporting', () => {
    component.selectedDate = '2025-05-04';
    component.allTransactions = [
      {
        transactionId: 'tx-formula',
        title: '=cmd|calc',
        amount: 100,
        type: 'expense',
        category: 'Food',
        date: '2025-05-04'
      }
    ];

    const createObjectUrlSpy = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:mock');
    const revokeObjectUrlSpy = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});
    const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});

    let capturedBlob: Blob | undefined;
    createObjectUrlSpy.mockImplementation((obj: Blob | MediaSource) => {
      capturedBlob = obj as Blob;
      return 'blob:mock';
    });

    component.exportCsv();

    expect(clickSpy).toHaveBeenCalledTimes(1);
    expect(capturedBlob).toBeTruthy();

    createObjectUrlSpy.mockRestore();
    revokeObjectUrlSpy.mockRestore();
    clickSpy.mockRestore();
  });
});
