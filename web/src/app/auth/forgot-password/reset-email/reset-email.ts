import { Component, DestroyRef, inject, signal } from '@angular/core';
import {
  FormControl,
  NonNullableFormBuilder,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { errorMessage } from '../../../core/api';
import { PasswordResetService } from '../../../core/auth/password-reset.service';
import { FocusOnShow } from '../../../ui/focus-on-show';
import { PasswordResetFlow } from '../password-reset-flow';
import { ResetHeader } from '../reset-header';
import { retryAfter } from '../../../core/retry-after';

const INVALID_EMAIL = 'Enter an email like you@example.com.';

/** Step 1: ask for the account's email and send it a code. */
@Component({
  selector: 'app-reset-email',
  imports: [ReactiveFormsModule, RouterLink, ResetHeader, FocusOnShow],
  templateUrl: './reset-email.html',
  styleUrl: '../reset.css',
})
export class ResetEmail {
  private readonly passwordReset = inject(PasswordResetService);
  private readonly flow = inject(PasswordResetFlow);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly form = inject(NonNullableFormBuilder).group({ email: this.flow.email() });
  protected readonly fieldError = signal<string | null>(null);
  protected readonly submitting = signal(false);
  protected readonly error = signal<string | null>(this.flow.notice());

  constructor() {
    this.flow.notice.set(null);
  }

  protected async submit(): Promise<void> {
    if (this.submitting()) return;
    this.error.set(null);
    const email = this.form.getRawValue().email.trim();
    const invalid = !email || !!Validators.email(new FormControl(email));
    this.fieldError.set(invalid ? INVALID_EMAIL : null);
    if (invalid) return;

    this.submitting.set(true);
    try {
      await this.passwordReset.requestCode({ email });
      // The user may have left while the call was in flight.
      if (this.destroyRef.destroyed) return;
      this.flow.codeSent(email);
      await this.router.navigate(['/forgot-password/code']);
    } catch (err) {
      this.error.set(errorMessage(err, { 400: INVALID_EMAIL, ...retryAfter(err) }));
    } finally {
      this.submitting.set(false);
    }
  }
}
