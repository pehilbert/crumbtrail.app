import { Component, DestroyRef, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { errorMessage } from '../../../core/api';
import { PasswordResetService } from '../../../core/auth/password-reset.service';
import { FocusOnShow } from '../../../ui/focus-on-show';
import { PasswordResetFlow } from '../password-reset-flow';
import { ResetHeader } from '../reset-header';
import { retryAfter } from '../../../core/retry-after';

const CODE_LENGTH = 6;

/** Step 2: exchange the emailed code for a reset token. */
@Component({
  selector: 'app-reset-code',
  imports: [ResetHeader, FocusOnShow],
  templateUrl: './reset-code.html',
  styleUrls: ['../reset.css', './reset-code.css'],
})
export class ResetCode {
  private readonly passwordReset = inject(PasswordResetService);
  protected readonly flow = inject(PasswordResetFlow);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly codeLength = CODE_LENGTH;
  protected readonly code = signal('');
  protected readonly submitting = signal(false);
  protected readonly resending = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly confirmation = signal<string | null>(null);

  protected onInput(input: HTMLInputElement): void {
    this.setCode(input, input.value);
  }

  /** Cleans pasted text before `maxlength` can cut off digits that follow spaces or dashes. */
  protected onPaste(event: ClipboardEvent, input: HTMLInputElement): void {
    event.preventDefault();
    const pasted = digits(event.clipboardData?.getData('text') ?? '');
    const start = input.selectionStart ?? input.value.length;
    const end = input.selectionEnd ?? input.value.length;
    this.setCode(input, input.value.slice(0, start) + pasted + input.value.slice(end));
  }

  protected async submit(event: Event): Promise<void> {
    event.preventDefault();
    const code = this.code();
    if (this.submitting() || code.length !== CODE_LENGTH) return;

    this.submitting.set(true);
    this.error.set(null);
    this.confirmation.set(null);
    try {
      const { resetToken } = await this.passwordReset.presentCode({
        email: this.flow.email(),
        code,
      });
      // The user may have left while the call was in flight.
      if (this.destroyRef.destroyed) return;
      this.flow.resetToken.set(resetToken);
      // The code is spent now, so the browser's back button shouldn't return to this screen.
      await this.router.navigate(['/forgot-password/new-password'], { replaceUrl: true });
    } catch (err) {
      this.error.set(
        errorMessage(err, {
          400: 'That code didn’t work. Check it, or send a new one.',
          ...retryAfter(err),
        }),
      );
    } finally {
      this.submitting.set(false);
    }
  }

  protected async resend(): Promise<void> {
    if (this.resending() || this.flow.resendIn() > 0) return;

    this.resending.set(true);
    this.error.set(null);
    this.confirmation.set(null);
    try {
      const email = this.flow.email();
      await this.passwordReset.requestCode({ email });
      if (this.destroyRef.destroyed) return;
      this.flow.codeSent(email);
      this.code.set('');
      this.confirmation.set('We sent you a new code.');
    } catch (err) {
      this.error.set(errorMessage(err, retryAfter(err)));
    } finally {
      this.resending.set(false);
    }
  }

  private setCode(input: HTMLInputElement, value: string): void {
    const code = digits(value).slice(0, CODE_LENGTH);
    // Written directly too: the binding doesn't run when the cleaned code hasn't changed.
    input.value = code;
    this.code.set(code);
  }
}

function digits(text: string): string {
  return text.replace(/\D/g, '');
}
