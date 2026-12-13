import { Component, inject, OnInit } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router } from '@angular/router';

import { TokenStorageService } from '../../../core/services/token-storage.service';
import { AuthApiService } from '../auth-api.service';
import { AuthCardComponent } from '../shared/auth-card.component';

@Component({
  selector: 'app-initial-password',
  standalone: true,
  imports: [ReactiveFormsModule, AuthCardComponent],
  templateUrl: './initial-password.component.html'
})
export class InitialPasswordComponent implements OnInit {
  private readonly router = inject(Router);
  private readonly tokens = inject(TokenStorageService);
  private readonly auth = inject(AuthApiService);

  readonly form = inject(FormBuilder).nonNullable.group({
    currentPassword: ['', Validators.required],
    newPassword: ['', [
      Validators.required, Validators.minLength(8), Validators.pattern(/[0-9]/),
      Validators.pattern(/[A-Z]/), Validators.pattern(/[a-z]/)
    ]],
    confirmPassword: ['', Validators.required]
  });
  submitted = false;
  saving = false;
  error = '';

  ngOnInit(): void {
    if (!this.tokens.getAccessToken() || !this.tokens.requiresPasswordChange()) {
      void this.navigateToSignIn();
    }
  }

  save(): void {
    this.submitted = true;
    this.error = '';
    const { currentPassword, newPassword, confirmPassword } = this.form.getRawValue();
    if (this.form.invalid || this.saving || newPassword !== confirmPassword) return;
    if (newPassword === currentPassword) {
      this.error = 'Choose a password different from your temporary password.';
      return;
    }
    const accessToken = this.tokens.getAccessToken();
    if (!accessToken) {
      this.cancel();
      return;
    }

    this.saving = true;
    this.auth.changePassword(accessToken, currentPassword, newPassword).subscribe({
      next: () => {
        this.tokens.signOut();
        void this.navigateToSignIn(true);
      },
      error: (error: Error) => {
        this.saving = false;
        this.error = error.message || 'Could not change your password. Please try again.';
      }
    });
  }

  cancel(): void {
    this.tokens.signOut();
    void this.navigateToSignIn();
  }

  private navigateToSignIn(passwordChanged = false): Promise<boolean> {
    return this.router.navigate(['/auth/signin/basic'], {
      replaceUrl: true,
      queryParams: passwordChanged ? { passwordChanged: true } : undefined
    });
  }
}
