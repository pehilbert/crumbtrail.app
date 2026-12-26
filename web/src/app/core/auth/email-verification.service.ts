import { HttpClient, HttpContext } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { API_BASE } from '../api';
import { RequestEmailVerificationRequest } from './auth.models';
import { AUTH_CALL } from './auth.service';

/**
 * The two email verification calls. Both are marked `AUTH_CALL`, so the interceptor neither
 * replaces the link's token with the access token nor treats a 401 as an expired session.
 */
@Injectable({ providedIn: 'root' })
export class EmailVerificationService {
  private readonly http = inject(HttpClient);

  /** Marks the address as verified. `token` comes from the link and is not an access token. */
  async verify(token: string): Promise<void> {
    await firstValueFrom(
      this.http.post(`${API_BASE}/auth/verify-email`, null, {
        headers: { Authorization: `Bearer ${token}` },
        context: authCall(),
      }),
    );
  }

  /**
   * Emails a new link, unless one went out recently. Succeeds either way, so it can't be used
   * to tell which emails have accounts.
   */
  async requestLink(request: RequestEmailVerificationRequest): Promise<void> {
    await firstValueFrom(
      this.http.post(`${API_BASE}/auth/request-email-verification`, request, {
        context: authCall(),
      }),
    );
  }
}

function authCall(): HttpContext {
  return new HttpContext().set(AUTH_CALL, true);
}
