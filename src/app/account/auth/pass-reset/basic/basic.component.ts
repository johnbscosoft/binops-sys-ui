import { Component, OnInit } from '@angular/core';
import { UntypedFormBuilder, UntypedFormGroup, Validators } from '@angular/forms';

import { AuthApiService } from '../../auth-api.service';

@Component({
  selector: 'app-basic',
  templateUrl: './basic.component.html',
  standalone: false
})
export class BasicComponent implements OnInit {
  readonly signInLink: string = '/auth/signin/basic';
  passresetForm!: UntypedFormGroup;
  submitted = false;
  error = '';
  success = '';
  isLoading = false;

  constructor(private readonly formBuilder: UntypedFormBuilder, private readonly authApi: AuthApiService) {}

  ngOnInit(): void {
    this.passresetForm = this.formBuilder.group({
      email: ['', [Validators.required, Validators.email]]
    });
  }

  get f() {
    return this.passresetForm.controls;
  }

  onSubmit(): void {
    this.submitted = true;
    if (this.passresetForm.invalid || this.isLoading) return;

    this.isLoading = true;
    this.error = '';
    this.success = '';
    this.authApi.forgotPassword(this.f['email'].value.trim()).subscribe({
      next: (response) => {
        this.success = response.message;
        this.isLoading = false;
      },
      error: (error: Error) => {
        this.error = error.message || 'Password reset request failed.';
        this.isLoading = false;
      }
    });
  }
}
