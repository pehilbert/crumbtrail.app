import { HttpErrorResponse } from '@angular/common/http';
import { Component, DestroyRef, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { Location } from '@angular/common';
import { firstValueFrom } from 'rxjs';
import { AuthService } from '../../core/auth/auth.service';
import { HOME_URL } from '../../core/auth/auth.guards';
import { EmailVerificationService } from '../../core/auth/email-verification.service';
import { UsersService } from '../../core/users/users.service';
import { FocusOnShow } from '../../ui/focus-on-show';

type VerifyState = 'checking' | 'success' | 'invalid' | 'error';

/** The dots of the ring that turns around the cookie while the link is checked. */
const RING = Array.from({ length: 12 }, (_, i) => {
  const angle = (i * Math.PI) / 6;
  return {
    cx: +(250 + 107 * Math.sin(angle)).toFixed(1),
    cy: +(170 - 107 * Math.cos(angle)).toFixed(1),
    r: +(3 + i * 0.318).toFixed(1),
    opacity: +(0.12 + i * 0.0745).toFixed(2),
  };
});

/**
 * What a verification link opens: `/verify#token=<JWT>`. It sends the token to the API once and
 * shows the result. It has no route guard, because the link has to work on a device where the
 * user is signed out, and for a signed-in user too.
 */
@Component({
  selector: 'app-verify',
  imports: [RouterLink, FocusOnShow],
  templateUrl: './verify.html',
  styleUrl: './verify.css',
})
export class Verify {
  private readonly auth = inject(AuthService);
  private readonly users = inject(UsersService);
  private readonly verification = inject(EmailVerificationService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly state = signal<VerifyState>('checking');
  protected readonly home = HOME_URL;
  protected readonly ring = RING;

  constructor() {
    void this.run(this.takeToken());
  }

  /**
   * Reads the token from the URL fragment and removes it from the address bar straight away, so
   * it doesn't linger in the browser's history or get copied along with the URL. It is kept in
   * memory only, and never given to `AuthService`.
   */
  private takeToken(): string | null {
    const fragment = inject(ActivatedRoute).snapshot.fragment;
    const token = new URLSearchParams(fragment ?? '').get('token');
    const location = inject(Location);
    if (fragment !== null) location.replaceState(location.path());
    return token || null;
  }

  private async run(token: string | null): Promise<void> {
    if (!token) {
      // Reloading the page after verifying has no token left; that isn't an error.
      await this.auth.ready;
      this.state.set(this.auth.user()?.emailVerified ? 'success' : 'invalid');
      return;
    }

    try {
      await this.verification.verify(token);
    } catch (err) {
      this.state.set(err instanceof HttpErrorResponse && err.status === 401 ? 'invalid' : 'error');
      return;
    }
    this.state.set('success');
    await this.refreshUser();
  }

  /**
   * The link usually opens in a new tab, so the original tab's cached user is out of date.
   * Failing to refresh it must never turn a successful verification into an error.
   */
  private async refreshUser(): Promise<void> {
    try {
      await this.auth.ready;
      if (!this.auth.isSignedIn()) return;
      const user = await firstValueFrom(this.users.me());
      if (!this.destroyRef.destroyed && this.auth.isSignedIn()) this.auth.setUser(user);
    } catch {
      // Keep the cached user.
    }
  }
}
