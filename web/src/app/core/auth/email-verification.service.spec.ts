import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { authInterceptor } from './auth.interceptor';
import { AUTH_CALL } from './auth.service';
import { EmailVerificationService } from './email-verification.service';
import { TokenStore, WebTokenStore } from './token-store';

const NO_CONTENT = { status: 204, statusText: 'No Content' };

describe('EmailVerificationService', () => {
  let service: EmailVerificationService;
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
    service = TestBed.inject(EmailVerificationService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('verifies with the link’s token, which the interceptor leaves alone', async () => {
    const done = service.verify('link-token');
    const req = http.expectOne('/api/v1/auth/verify-email');
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toBeNull();
    expect(req.request.headers.get('Authorization')).toBe('Bearer link-token');
    expect(req.request.context.get(AUTH_CALL)).toBe(true);
    req.flush(null, NO_CONTENT);
    await done;
  });

  it('requests a new link for an email', async () => {
    const done = service.requestLink({ email: 'sam@example.com' });
    const req = http.expectOne('/api/v1/auth/request-email-verification');
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ email: 'sam@example.com' });
    expect(req.request.headers.has('Authorization')).toBe(false);
    expect(req.request.context.get(AUTH_CALL)).toBe(true);
    req.flush(null, NO_CONTENT);
    await done;
  });
});
