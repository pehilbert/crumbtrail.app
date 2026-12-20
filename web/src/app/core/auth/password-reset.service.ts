import { HttpClient, HttpContext } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { API_BASE } from '../api';
import {
  PresentCodeRequest,
  PresentCodeResponse,
  RequestCodeRequest,
  ResetPasswordRequest,
} from './auth.models';
import { AUTH_CALL } from './auth.service';

/**
 * The three password reset calls. All are marked `AUTH_CALL`, so the interceptor neither
 * replaces the reset token nor treats a 401 as an expired session.
 */
@Injectable({ providedIn: 'root' })
export class PasswordResetService {
  private readonly http = inject(HttpClient);

  /** Emails a code, if the address has an account. Succeeds either way. */
  async requestCode(request: RequestCodeRequest): Promise<void> {
    await firstValueFrom(
      this.http.post(`${API_BASE}/auth/request-code`, request, { context: authCall() }),
    );
  }

  /** Exchanges the emailed code for a short-lived reset token. */
  presentCode(request: PresentCodeRequest): Promise<PresentCodeResponse> {
    return firstValueFrom(
      this.http.post<PresentCodeResponse>(`${API_BASE}/auth/present-code`, request, {
        context: authCall(),
      }),
    );
  }

  async resetPassword(request: ResetPasswordRequest, resetToken: string): Promise<void> {
    await firstValueFrom(
      this.http.post(`${API_BASE}/auth/reset-password`, request, {
        headers: { Authorization: `Bearer ${resetToken}` },
        // Lets the browser apply the Set-Cookie that clears the refresh cookie.
        withCredentials: true,
        context: authCall(),
      }),
    );
  }
}

function authCall(): HttpContext {
  return new HttpContext().set(AUTH_CALL, true);
}
