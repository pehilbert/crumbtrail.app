import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ApplicationRef, Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { AuthService } from '../../core/auth/auth.service';
import { passwordResetRoute } from './password-reset.routes';

@Component({ template: 'login' })
class FakeLogin {}

const REQUEST = '/api/v1/auth/request-code';
const PRESENT = '/api/v1/auth/present-code';
const RESET = '/api/v1/auth/reset-password';
const NO_CONTENT = { status: 204, statusText: 'No Content' };

/**
 * Lets promises, navigation and rendering finish, without advancing a fake clock. It waits for
 * the app to be stable, because a lazy-loaded step can take longer than a few timer ticks.
 */
const settle = async () => {
  for (let i = 0; i < 3; i++) {
    await new Promise((resolve) => setTimeout(resolve));
    await TestBed.inject(ApplicationRef).whenStable();
    TestBed.tick();
  }
};

describe('password reset flow', () => {
  let harness: RouterTestingHarness;
  let router: Router;
  let http: HttpTestingController;

  beforeEach(async () => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([{ path: 'login', component: FakeLogin }, passwordResetRoute]),
        {
          provide: AuthService,
          useValue: { ready: Promise.resolve(), isSignedIn: () => false },
        },
      ],
    });
    harness = await RouterTestingHarness.create();
    router = TestBed.inject(Router);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    vi.useRealTimers();
    http.verify();
  });

  const page = () => harness.routeNativeElement!.parentElement!;
  const query = <T extends Element>(selector: string) => page().querySelector<T>(selector)!;
  const text = () => page().textContent!.replace(/\s+/g, ' ');
  const resendButton = () => query<HTMLButtonElement>('.resend button');

  async function go(url: string): Promise<void> {
    await router.navigateByUrl(url);
    await settle();
  }

  async function type(selector: string, value: string): Promise<void> {
    const input = query<HTMLInputElement>(selector);
    input.value = value;
    input.dispatchEvent(new Event('input'));
    await settle();
  }

  async function submit(): Promise<void> {
    query('form').dispatchEvent(new Event('submit', { cancelable: true }));
    await settle();
  }

  async function toCodeStep(email = 'sam@example.com'): Promise<void> {
    await go('/forgot-password');
    await type('#rs-email', email);
    await submit();
    http.expectOne(REQUEST).flush(null, NO_CONTENT);
    await settle();
  }

  async function toPasswordStep(): Promise<void> {
    await toCodeStep();
    await type('#rs-code', '123456');
    await submit();
    http.expectOne(PRESENT).flush({ id: 'u1', resetToken: 'reset-1' });
    await settle();
  }

  async function savePassword(password = 'new-password', confirm = password): Promise<void> {
    await type('#rs-pass', password);
    await type('#rs-pass-confirm', confirm);
    await submit();
  }

  for (const step of ['code', 'new-password', 'done']) {
    it(`sends a direct visit to /${step} back to step 1`, async () => {
      await go(`/forgot-password/${step}`);
      expect(router.url).toBe('/forgot-password');
    });
  }

  it('goes through all the steps', async () => {
    await toCodeStep('  sam@example.com ');
    expect(router.url).toBe('/forgot-password/code');
    expect(text()).toContain('We sent a 6-digit code to sam@example.com.');
    expect(document.activeElement?.tagName).toBe('H1');

    await type('#rs-code', '12a 34-56');
    expect(query<HTMLInputElement>('#rs-code').value).toBe('123456');
    await submit();
    const present = http.expectOne(PRESENT);
    expect(present.request.body).toEqual({ email: 'sam@example.com', code: '123456' });
    present.flush({ id: 'u1', resetToken: 'reset-1' });
    await settle();
    expect(router.url).toBe('/forgot-password/new-password');

    await savePassword();
    const reset = http.expectOne(RESET);
    expect(reset.request.headers.get('Authorization')).toBe('Bearer reset-1');
    reset.flush(null, NO_CONTENT);
    await settle();
    expect(router.url).toBe('/forgot-password/done');
    expect(text()).toContain('You’re all set');
  });

  it('does not send a badly formed email', async () => {
    await go('/forgot-password');
    await type('#rs-email', 'sam');
    await submit();
    http.expectNone(REQUEST);
    expect(text()).toContain('Enter an email like you@example.com.');
  });

  it('keeps the digits of a pasted code with spaces', async () => {
    await toCodeStep();
    const paste = new Event('paste', { cancelable: true });
    Object.defineProperty(paste, 'clipboardData', { value: { getData: () => ' 123 456 ' } });
    query('#rs-code').dispatchEvent(paste);
    await settle();
    expect(query<HTMLInputElement>('#rs-code').value).toBe('123456');
  });

  it('shows one message for a code that does not work', async () => {
    await toCodeStep();
    await type('#rs-code', '000000');
    await submit();
    http.expectOne(PRESENT).flush(null, { status: 400, statusText: 'Bad Request' });
    await settle();
    expect(text()).toContain('That code didn’t work. Check it, or send a new one.');
    expect(router.url).toBe('/forgot-password/code');
  });

  it('says how long to wait after a 429', async () => {
    await toCodeStep();
    await type('#rs-code', '000000');
    await submit();
    http.expectOne(PRESENT).flush(null, {
      status: 429,
      statusText: 'Too Many Requests',
      headers: { 'Retry-After': '42' },
    });
    await settle();
    expect(text()).toContain('Wait 42 seconds, then try again.');
  });

  it('holds back a new code for 30 seconds', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'Date'] });
    await toCodeStep();
    expect(resendButton().disabled).toBe(true);
    expect(resendButton().textContent).toContain('Send a new code in 30s');

    await vi.advanceTimersByTimeAsync(6000);
    await settle();
    expect(resendButton().textContent).toContain('Send a new code in 24s');

    await vi.advanceTimersByTimeAsync(24000);
    await settle();
    expect(resendButton().disabled).toBe(false);

    await type('#rs-code', '123');
    resendButton().click();
    await settle();
    const resend = http.expectOne(REQUEST);
    expect(resend.request.body).toEqual({ email: 'sam@example.com' });
    resend.flush(null, NO_CONTENT);
    await settle();
    expect(query<HTMLInputElement>('#rs-code').value).toBe('');
    expect(text()).toContain('We sent you a new code.');
    expect(resendButton().textContent).toContain('Send a new code in 30s');
  });

  it('keeps the email when going back to step 1', async () => {
    await toCodeStep();
    await go('/forgot-password');
    expect(query<HTMLInputElement>('#rs-email').value).toBe('sam@example.com');
  });

  it('forgets everything when the user leaves the flow', async () => {
    await toCodeStep();
    await go('/login');
    await go('/forgot-password/code');
    expect(router.url).toBe('/forgot-password');
    expect(query<HTMLInputElement>('#rs-email').value).toBe('');
  });

  it('ignores a response that arrives after the user has left', async () => {
    await go('/forgot-password');
    await type('#rs-email', 'sam@example.com');
    await submit();
    const pending = http.expectOne(REQUEST);
    await go('/login');
    pending.flush(null, NO_CONTENT);
    await settle();
    expect(router.url).toBe('/login');
  });

  it('drops the reset token when leaving step 3', async () => {
    await toPasswordStep();
    await go('/forgot-password');
    await go('/forgot-password/new-password');
    expect(router.url).toBe('/forgot-password');
  });

  it('checks the passwords before calling the API', async () => {
    await toPasswordStep();
    await savePassword('short');
    expect(text()).toContain('Use at least 8 characters.');
    await savePassword('new-password', 'other-password');
    expect(text()).toContain('Those passwords don’t match.');
    http.expectNone(RESET);
  });

  it('shows the API’s message for a rejected password', async () => {
    await toPasswordStep();
    await savePassword();
    http
      .expectOne(RESET)
      .flush(
        { statusCode: 400, message: 'new password must differ from the old one' },
        { status: 400, statusText: 'Bad Request' },
      );
    await settle();
    expect(text()).toContain('New password must differ from the old one');
    expect(router.url).toBe('/forgot-password/new-password');
  });

  it('goes back to step 1, keeping the email, when the reset token has expired', async () => {
    await toPasswordStep();
    await savePassword();
    http.expectOne(RESET).flush(null, { status: 401, statusText: 'Unauthorized' });
    await settle();
    expect(router.url).toBe('/forgot-password');
    expect(text()).toContain('That took a little too long. Let’s send you a new code.');
    expect(query<HTMLInputElement>('#rs-email').value).toBe('sam@example.com');

    await go('/forgot-password/new-password');
    expect(router.url).toBe('/forgot-password');
  });
});
