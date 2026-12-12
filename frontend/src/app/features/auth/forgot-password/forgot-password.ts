import { Component } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { HttpClient } from '@angular/common/http';
import { environment } from '../../../../environments/environment';

@Component({
  selector: 'app-forgot-password',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  templateUrl: './forgot-password.html',
  styleUrl: './forgot-password.scss'
})
export class ForgotPassword {
  private readonly apiUrl = `${environment.apiBaseUrl}/auth`;

  email = '';
  password = '';
  confirmPassword = '';
  readonly token: string;
  isLoading = false;
  errorMessage = '';
  successMessage = '';

  constructor(
    private http: HttpClient,
    route: ActivatedRoute
  ) {
    this.token = route.snapshot.queryParamMap.get('token') || '';
  }

  submit(): void {
    this.errorMessage = '';
    this.successMessage = '';

    if (this.token) {
      if (this.password.length < 6 || this.password.length > 72) {
        this.errorMessage = 'Password must be between 6 and 72 characters.';
        return;
      }
      if (this.password !== this.confirmPassword) {
        this.errorMessage = 'Passwords do not match.';
        return;
      }

      this.isLoading = true;
      this.http.post<{ message: string }>(`${this.apiUrl}/reset-password`, {
        token: this.token,
        password: this.password
      }).subscribe({
        next: response => {
          this.isLoading = false;
          this.successMessage = response.message;
          this.password = '';
          this.confirmPassword = '';
        },
        error: error => {
          this.isLoading = false;
          this.errorMessage =
            error.error?.message || 'Unable to reset your password. Please try again.';
        }
      });
      return;
    }

    const email = this.email.trim().toLowerCase();
    if (!email) {
      this.errorMessage = 'Enter the email address for your account.';
      return;
    }

    this.isLoading = true;
    this.http.post<{ message: string }>(`${this.apiUrl}/forgot-password`, { email })
      .subscribe({
        next: response => {
          this.isLoading = false;
          this.successMessage = response.message;
        },
        error: error => {
          this.isLoading = false;
          this.errorMessage =
            error.error?.message || 'Unable to request a reset link. Please try again.';
        }
      });
  }
}
