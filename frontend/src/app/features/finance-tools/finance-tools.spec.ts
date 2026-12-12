import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideHttpClient } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { environment } from '../../../environments/environment';
import { FinanceTools } from './finance-tools';

describe('FinanceTools', () => {
  let fixture: ComponentFixture<FinanceTools>;
  let component: FinanceTools;
  let http: HttpTestingController;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [FinanceTools],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([])
      ]
    }).compileComponents();

    localStorage.setItem('token', 'test-token');
    fixture = TestBed.createComponent(FinanceTools);
    component = fixture.componentInstance;
    http = TestBed.inject(HttpTestingController);
    fixture.detectChanges();

    http.expectOne(`${environment.apiBaseUrl}/recurring`)
      .flush({ recurring: [] });
    http.expectOne(`${environment.apiBaseUrl}/goals`)
      .flush({ goals: [] });
    fixture.detectChanges();
  });

  afterEach(() => {
    http.verify();
    localStorage.removeItem('token');
  });

  it('creates reminder-first recurring transactions with the chosen auto-log setting', () => {
    component.recurringForm = {
      title: 'Rent',
      amount: 15000,
      type: 'expense',
      category: 'Bills',
      frequency: 'monthly',
      nextDueDate: '2026-12-20',
      autoLog: false
    };

    component.saveRecurring();
    const request = http.expectOne(`${environment.apiBaseUrl}/recurring`);
    expect(request.request.body.autoLog).toBe(false);
    expect(request.request.body.frequency).toBe('monthly');
    request.flush({
      recurring: {
        _id: 'recurring-1',
        ...request.request.body,
        isActive: true
      }
    });

    expect(component.recurringItems).toHaveLength(1);
    expect(component.recurringItems[0].autoLog).toBe(false);
    expect(fixture.nativeElement.textContent).toContain('Rent');
  });

  it('uses the in-app keypad to enter recurring amounts on mobile', () => {
    component.isMobileViewport = true;
    component.openAmountKeypad('recurring');
    for (const digit of ['1', '2', '3', '4']) {
      component.enterAmountCharacter(digit);
    }
    component.enterAmountCharacter('.');
    component.enterAmountCharacter('5');
    component.enterAmountCharacter('6');

    expect(component.recurringForm.amount).toBe('1234.56');
    component.deleteAmountCharacter();
    expect(component.recurringForm.amount).toBe('1234.5');
  });

  it('refreshes the rendered goal list after deleting a goal', () => {
    const goal = {
      _id: 'goal-1',
      name: 'Emergency fund',
      targetAmount: 50000,
      savedAmount: 10000,
      targetDate: null
    };
    component.goals = [goal];
    fixture.detectChanges();
    vi.spyOn(window, 'confirm').mockReturnValue(true);

    component.deleteGoal(goal);
    const request = http.expectOne(`${environment.apiBaseUrl}/goals/${goal._id}`);
    expect(request.request.method).toBe('DELETE');
    request.flush({ success: true });

    expect(component.goals).toHaveLength(0);
    expect(fixture.nativeElement.textContent).not.toContain('Emergency fund');
  });

  it('updates goal progress after an authenticated contribution', () => {
    const goal = {
      _id: 'goal-1',
      name: 'Emergency fund',
      targetAmount: 50000,
      savedAmount: 10000,
      targetDate: null
    };
    component.goals = [goal];
    component.contributionDrafts[goal._id] = 2500;

    component.contribute(goal);
    const request = http.expectOne(
      `${environment.apiBaseUrl}/goals/${goal._id}/contributions`
    );
    expect(request.request.body.amount).toBe(2500);
    request.flush({ goal: { ...goal, savedAmount: 12500 } });

    expect(component.goals[0].savedAmount).toBe(12500);
    expect(component.getGoalProgress(component.goals[0])).toBe(25);
    expect(component.contributionDrafts[goal._id]).toBeNull();
  });
});
