import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideRouter } from '@angular/router';
import { AuthService } from './auth';

describe('AuthService', () => {
  let service: AuthService;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideRouter([])]
    });
    service = TestBed.inject(AuthService);
    localStorage.clear();
  });

  afterEach(() => {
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
});
