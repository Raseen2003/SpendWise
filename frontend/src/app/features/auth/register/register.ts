import { Component, OnDestroy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink, Router } from '@angular/router';

import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatButtonModule } from '@angular/material/button';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatIconModule } from '@angular/material/icon';

import { AuthService } from '../../../core/services/auth';

@Component({
  selector: 'app-register',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    RouterLink,
    MatFormFieldModule,
    MatInputModule,
    MatButtonModule,
    MatCheckboxModule,
    MatIconModule
  ],
  templateUrl: './register.html',
  styleUrl: './register.scss'
})
export class Register implements OnDestroy {

  fullName = '';
  email = '';
  phone = '';
  password = '';
  confirmPassword = '';

  hidePassword = true;
  hideConfirmPassword = true;
  acceptTerms = false;
  showTermsModal = false;

  isLoading = false;
  successMessage = '';
  errorMessage = '';
  private redirectTimer?: ReturnType<typeof setTimeout>;

  constructor(
    private authService: AuthService,
    private router: Router
  ) {}

  onRegister(): void {
    this.successMessage = '';
    this.errorMessage = '';

    const cleanName = this.fullName.trim();
    const cleanEmail = this.email.trim().toLowerCase();
    const cleanPhone = this.phone.trim();

    if (cleanName.length < 3 || cleanName.length > 100) {
      this.errorMessage = 'Name must be between 3 and 100 characters';
      return;
    }

    if (this.password.length < 6 || this.password.length > 72) {
      this.errorMessage = 'Password must be between 6 and 72 characters';
      return;
    }

    if (this.password !== this.confirmPassword) {
      this.errorMessage = 'Passwords do not match';
      return;
    }

    if (!this.acceptTerms) {
      this.errorMessage = 'Please accept the terms and conditions';
      return;
    }

    this.isLoading = true;

    const registerData = {
      fullName: cleanName,
      email: cleanEmail,
      phone: cleanPhone,
      password: this.password
    };

    this.authService.register(registerData).subscribe({
      next: (response: any) => {
        this.isLoading = false;
        this.successMessage = response.message || 'Account created successfully';

        this.redirectTimer = setTimeout(() => {
          this.router.navigate(['/login']);
        }, 1200);
      },
      error: (error) => {
        this.isLoading = false;
        this.errorMessage =
          error.error?.message || 'Registration failed. Please try again.';
      }
    });
  }

  ngOnDestroy(): void {
    if (this.redirectTimer) {
      clearTimeout(this.redirectTimer);
    }
  }
}
