import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { authInterceptor } from './auth.interceptor';
import { AUTH_CALL } from './auth.service';
import { PasswordResetService } from './password-reset.service';
import { TokenStore, WebTokenStore } from './token-store';

const NO_CONTENT = { status: 204, statusText: 'No Content' };

describe('PasswordResetService', () => {
  let service: PasswordResetService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
        provideRouter([]),
        { provide: TokenStore, useClass: WebTokenStore },
      ],
    });
    service = TestBed.inject(PasswordResetService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('requests a code', async () => {
    const done = service.requestCode({ email: 'sam@example.com' });
    const req = http.expectOne('/api/v1/auth/request-code');
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ email: 'sam@example.com' });
    expect(req.request.context.get(AUTH_CALL)).toBe(true);
    req.flush(null, NO_CONTENT);
    await done;
  });

  it('presents a code and returns the reset token', async () => {
    const done = service.presentCode({ email: 'sam@example.com', code: '123456' });
    const req = http.expectOne('/api/v1/auth/present-code');
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ email: 'sam@example.com', code: '123456' });
    expect(req.request.context.get(AUTH_CALL)).toBe(true);
    req.flush({ id: 'u1', resetToken: 'reset-1' });
    expect(await done).toEqual({ id: 'u1', resetToken: 'reset-1' });
  });

  it('resets the password with the reset token', async () => {
    const done = service.resetPassword({ password: 'new-password' }, 'reset-1');
    const req = http.expectOne('/api/v1/auth/reset-password');
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ password: 'new-password' });
    expect(req.request.headers.get('Authorization')).toBe('Bearer reset-1');
    expect(req.request.withCredentials).toBe(true);
    expect(req.request.context.get(AUTH_CALL)).toBe(true);
    req.flush(null, NO_CONTENT);
    await done;
  });
});
