import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideHttpClient } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { environment } from '../../../../environments/environment';
import { ForgotPassword } from './forgot-password';

describe('ForgotPassword', () => {
  let fixture: ComponentFixture<ForgotPassword>;
  let component: ForgotPassword;
  let http: HttpTestingController;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ForgotPassword],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([])
      ]
    }).compileComponents();

    fixture = TestBed.createComponent(ForgotPassword);
    component = fixture.componentInstance;
    http = TestBed.inject(HttpTestingController);
    fixture.detectChanges();
  });

  afterEach(() => {
    http.verify();
  });

  it('requests a password reset link for the normalized email', () => {
    component.email = '  Person@Example.com ';
    component.submit();

    const request = http.expectOne(`${environment.apiBaseUrl}/auth/forgot-password`);
    expect(request.request.body.email).toBe('person@example.com');
    request.flush({ message: 'If an active account uses that email, instructions will be provided.' });

    expect(component.successMessage).toContain('instructions');
    expect(component.isLoading).toBe(false);
  });
});
