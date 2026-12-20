import { Component, DestroyRef, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { PasswordResetFlow } from './password-reset-flow';

/** Holds the password reset steps, and forgets their state when the user leaves them. */
@Component({
  selector: 'app-password-reset',
  imports: [RouterOutlet],
  template: '<router-outlet />',
})
export class PasswordReset {
  constructor() {
    const flow = inject(PasswordResetFlow);
    inject(DestroyRef).onDestroy(() => flow.clear());
  }
}
