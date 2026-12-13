import { Component, OnInit } from '@angular/core';
import { UntypedFormBuilder, UntypedFormGroup, Validators } from '@angular/forms';

@Component({
  selector: 'app-basic',
  templateUrl: './basic.component.html',
  standalone: false
})
export class BasicComponent implements OnInit {
  readonly signInLink: string = '/auth/signin/basic';
  passresetForm!: UntypedFormGroup;
  submitted = false;
  passwordField = false;
  confirmField = false;

  constructor(private readonly formBuilder: UntypedFormBuilder) {}

  ngOnInit(): void {
    this.passresetForm = this.formBuilder.group({
      password: ['', [
        Validators.required, Validators.minLength(8), Validators.pattern(/[A-Z]/),
        Validators.pattern(/[a-z]/), Validators.pattern(/[0-9]/)
      ]],
      cpassword: ['', Validators.required]
    });
  }

  get f() {
    return this.passresetForm.controls;
  }

  get passwordsDiffer(): boolean {
    return this.f['password'].value !== this.f['cpassword'].value;
  }

  onSubmit(): void {
    this.submitted = true;
  }

  togglepasswordField(): void {
    this.passwordField = !this.passwordField;
  }

  toggleconfirmField(): void {
    this.confirmField = !this.confirmField;
  }
}
