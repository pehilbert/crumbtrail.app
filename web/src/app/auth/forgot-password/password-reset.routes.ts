import { inject } from '@angular/core';
import { CanActivateFn, Route, Router } from '@angular/router';
import { signedOutGuard } from '../../core/auth/auth.guards';
import { PasswordResetFlow } from './password-reset-flow';

/** Sends the user to step 1 unless the flow holds what this step needs. */
function requires(ready: (flow: PasswordResetFlow) => boolean): CanActivateFn {
  return () =>
    ready(inject(PasswordResetFlow)) || inject(Router).createUrlTree(['/forgot-password']);
}

export const passwordResetRoute: Route = {
  path: 'forgot-password',
  canActivate: [signedOutGuard],
  providers: [PasswordResetFlow],
  loadComponent: () => import('./password-reset').then((m) => m.PasswordReset),
  children: [
    {
      path: '',
      title: 'Forgot password · crumbtrail',
      loadComponent: () => import('./reset-email/reset-email').then((m) => m.ResetEmail),
    },
    {
      path: 'code',
      title: 'Enter your code · crumbtrail',
      canActivate: [requires((flow) => !!flow.email())],
      loadComponent: () => import('./reset-code/reset-code').then((m) => m.ResetCode),
    },
    {
      path: 'new-password',
      title: 'New password · crumbtrail',
      canActivate: [requires((flow) => !!flow.resetToken())],
      loadComponent: () =>
        import('./reset-new-password/reset-new-password').then((m) => m.ResetNewPassword),
    },
    {
      path: 'done',
      title: 'Password changed · crumbtrail',
      canActivate: [requires((flow) => flow.done())],
      loadComponent: () => import('./reset-success/reset-success').then((m) => m.ResetSuccess),
    },
  ],
};
