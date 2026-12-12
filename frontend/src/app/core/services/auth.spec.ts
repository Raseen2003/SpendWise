import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { AuthService } from './auth';
import { environment } from '../../../environments/environment';

describe('AuthService', () => {
  let service: AuthService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([])
      ]
    });
    service = TestBed.inject(AuthService);
    http = TestBed.inject(HttpTestingController);
    localStorage.clear();
  });

  afterEach(() => {
    http.verify();
    localStorage.clear();
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });

  it('returns false for missing or expired JWT tokens', () => {
    expect(service.isAuthenticated()).toBe(false);

    const expiredPayload = btoa(JSON.stringify({ userId: 'u1', exp: Math.floor(Date.now() / 1000) - 60 }));
    localStorage.setItem('token', `header.${expiredPayload}.sig`);
    expect(service.isAuthenticated()).toBe(false);
    expect(localStorage.getItem('token')).toBeNull();
  });

  it('returns true for a valid unexpired JWT token', () => {
    const validPayload = btoa(JSON.stringify({ userId: 'u1', exp: Math.floor(Date.now() / 1000) + 3600 }));
    localStorage.setItem('token', `header.${validPayload}.sig`);
    expect(service.isAuthenticated()).toBe(true);
  });

  it('loads the signed-in user theme and persists changes to the account', () => {
    localStorage.setItem('user', JSON.stringify({
      userId: 'user-1',
      preferences: { theme: 'dark' }
    }));

    expect(service.getThemePreference()).toBe('dark');
    service.cacheThemePreference('light');
    expect(JSON.parse(localStorage.getItem('user') || '{}').preferences.theme)
      .toBe('light');

    service.updateThemePreference('light').subscribe();
    const request = http.expectOne(`${environment.apiBaseUrl}/auth/me/preferences`);
    expect(request.request.method).toBe('PATCH');
    expect(request.request.body).toEqual({ theme: 'light' });
    request.flush({ success: true, preferences: { theme: 'light' } });
  });
});
