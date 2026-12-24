import { HttpErrorResponse } from '@angular/common/http';
import { Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { errorMessage } from '../../../core/api';
import { PasswordResetService } from '../../../core/auth/password-reset.service';
import { matches } from '../../../core/users/validators';
import { FocusOnShow } from '../../../ui/focus-on-show';
import { PasswordResetFlow } from '../password-reset-flow';
import { ResetHeader } from '../reset-header';
import { retryAfter } from '../../../core/retry-after';

type Field = 'password' | 'confirmPassword';

/** Step 3: set the new password with the reset token. */
@Component({
  selector: 'app-reset-new-password',
  imports: [ReactiveFormsModule, ResetHeader, FocusOnShow],
  templateUrl: './reset-new-password.html',
  styleUrl: '../reset.css',
})
export class ResetNewPassword {
  private readonly passwordReset = inject(PasswordResetService);
  private readonly flow = inject(PasswordResetFlow);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly form = inject(NonNullableFormBuilder).group({
    password: ['', [Validators.required, Validators.minLength(8), Validators.maxLength(128)]],
    confirmPassword: ['', [Validators.required, matches('password')]],
  });
  protected readonly submitted = signal(false);
  protected readonly submitting = signal(false);
  protected readonly error = signal<string | null>(null);

  constructor() {
    // Re-check the confirmation when the password changes.
    this.form.controls.password.valueChanges
      .pipe(takeUntilDestroyed())
      .subscribe(() => this.form.controls.confirmPassword.updateValueAndValidity());
    // The token is only for this screen.
    this.destroyRef.onDestroy(() => this.flow.resetToken.set(null));
  }

  /** The message to show under a field, once the user has left it or tried to submit. */
  protected fieldError(field: Field): string | null {
    const control = this.form.controls[field];
    if (!control.invalid || !(control.touched || this.submitted())) return null;
    if (field === 'password') {
      return control.hasError('maxlength')
        ? 'Passwords can be up to 128 characters.'
        : 'Use at least 8 characters.';
    }
    return control.hasError('mismatch')
      ? 'Those passwords don’t match.'
      : 'Type your password again.';
  }

  protected async submit(): Promise<void> {
    const resetToken = this.flow.resetToken();
    if (this.submitting() || !resetToken) return;
    this.submitted.set(true);
    this.error.set(null);
    if (this.form.invalid) return;

    this.submitting.set(true);
    try {
      const { password } = this.form.getRawValue();
      await this.passwordReset.resetPassword({ password }, resetToken);
      // The user may have left while the call was in flight.
      if (this.destroyRef.destroyed) return;
      this.flow.resetToken.set(null);
      this.flow.done.set(true);
      await this.router.navigate(['/forgot-password/done'], { replaceUrl: true });
    } catch (err) {
      if (this.destroyRef.destroyed) return;
      if (err instanceof HttpErrorResponse && err.status === 401) {
        this.flow.resetToken.set(null);
        this.flow.notice.set('That took a little too long. Let’s send you a new code.');
        await this.router.navigate(['/forgot-password'], { replaceUrl: true });
        return;
      }
      this.error.set(errorMessage(err, retryAfter(err)));
    } finally {
      this.submitting.set(false);
    }
  }
}
