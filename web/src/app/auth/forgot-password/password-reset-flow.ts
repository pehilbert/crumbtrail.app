import { DestroyRef, Injectable, inject, signal } from '@angular/core';

/** The API allows one `request-code` per this many seconds. */
export const RESEND_SECONDS = 30;

/**
 * The state shared by the password reset steps, held in memory only. It is provided on the
 * `forgot-password` route, so the guards can read it. Angular keeps a route's providers alive
 * after the route is left, so the flow's parent component calls `clear()` on the way out.
 */
@Injectable()
export class PasswordResetFlow {
  readonly email = signal('');
  /** Only good for `reset-password`. Never stored, and never given to `AuthService`. */
  readonly resetToken = signal<string | null>(null);
  readonly done = signal(false);
  /** A message for step 1 to show, after being sent back to it. */
  readonly notice = signal<string | null>(null);
  /** Seconds until another code can be requested. */
  readonly resendIn = signal(0);

  private timer: ReturnType<typeof setInterval> | undefined;

  constructor() {
    inject(DestroyRef).onDestroy(() => this.stopTimer());
  }

  /** Call after a code is sent: moves the flow to this email and starts the resend countdown. */
  codeSent(email: string): void {
    this.email.set(email);
    this.resetToken.set(null);
    this.done.set(false);
    this.startCooldown();
  }

  clear(): void {
    this.email.set('');
    this.resetToken.set(null);
    this.done.set(false);
    this.notice.set(null);
    this.stopTimer();
    this.resendIn.set(0);
  }

  private startCooldown(): void {
    this.stopTimer();
    // Counts from the clock, because browsers slow down timers in background tabs.
    const until = Date.now() + RESEND_SECONDS * 1000;
    this.resendIn.set(RESEND_SECONDS);
    this.timer = setInterval(() => {
      const left = Math.max(0, Math.ceil((until - Date.now()) / 1000));
      this.resendIn.set(left);
      if (left === 0) this.stopTimer();
    }, 1000);
  }

  private stopTimer(): void {
    clearInterval(this.timer);
    this.timer = undefined;
  }
}
