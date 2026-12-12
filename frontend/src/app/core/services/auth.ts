import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Router } from '@angular/router';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';

@Injectable({
  providedIn: 'root'
})
export class AuthService {
  private readonly apiUrl = `${environment.apiBaseUrl}/auth`;

  constructor(
    private http: HttpClient,
    private router: Router
  ) {}

  getToken(): string | null {
    return localStorage.getItem('token');
  }

  isAuthenticated(): boolean {
    const token = this.getToken();
    if (!token) {
      return false;
    }

    const parts = token.split('.');
    if (parts.length !== 3) {
      return false;
    }

    try {
      const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
      const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), '=');
      const payload = JSON.parse(atob(padded)) as { exp?: number };

      if (typeof payload.exp === 'number' && payload.exp * 1000 <= Date.now()) {
        this.clearSession();
        return false;
      }

      return true;
    } catch {
      return false;
    }
  }

  // REGISTER
  register(data: {
    fullName: string;
    email: string;
    phone?: string;
    password: string;
  }): Observable<any> {
    return this.http.post(`${this.apiUrl}/register`, data);
  }

  // LOGIN
  login(data: {
    email: string;
    password: string;
    rememberMe?: boolean;
  }): Observable<any> {
    return this.http.post(`${this.apiUrl}/login`, data);
  }

  // GET LOGGED-IN USER
  getProfile(): Observable<any> {
    return this.http.get(`${this.apiUrl}/me`);
  }

  // UPDATE LOGGED-IN USER PROFILE
  updateProfile(data: { fullName: string; phone?: string }): Observable<any> {
    return this.http.patch(`${this.apiUrl}/me`, data);
  }

  // CHANGE PASSWORD
  changePassword(data: { currentPassword: string; newPassword: string }): Observable<any> {
    return this.http.post(`${this.apiUrl}/change-password`, data);
  }

  // DEACTIVATE ACCOUNT
  deactivateAccount(password: string): Observable<any> {
    return this.http.delete(`${this.apiUrl}/me`, { body: { password } });
  }

  clearSession(): void {
    localStorage.removeItem('token');
    localStorage.removeItem('authToken');
    localStorage.removeItem('user');
    localStorage.removeItem('userName');
    localStorage.removeItem('userRole');
  }

  // LOGOUT
  logout(redirect = false): void {
    this.clearSession();
    if (redirect) {
      this.router.navigate(['/login']);
    }
  }
}
