import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { AuthService } from '../../core/auth/auth.service';
import { PrivateProfile } from '../../core/users/user';
import { Profile } from './profile';

const REQUEST = '/api/v1/auth/request-email-verification';
const ME = '/api/v1/users/me';
const RECIPES = '/api/v1/recipes/me';
const NO_CONTENT = { status: 204, statusText: 'No Content' };

const SAM: PrivateProfile = {
  id: 'u1',
  username: 'samcooks',
  firstName: 'Sam',
  lastName: 'Rivera',
  pronouns: 'they/them',
  joinDate: new Date('2026-11-14T12:00:00.000Z'),
  email: 'sam@example.com',
  emailVerified: false,
};
const DTO = { ...SAM, joinDate: SAM.joinDate.toISOString() };

/** Lets promises and rendering finish, without advancing a fake clock. */
const settle = async () => {
  for (let i = 0; i < 3; i++) {
    await new Promise((resolve) => setTimeout(resolve));
    TestBed.tick();
  }
};

describe('Profile email verification', () => {
  const user = signal<PrivateProfile | null>(SAM);
  const signedIn = signal(true);
  let http: HttpTestingController;
  let harness: RouterTestingHarness;

  beforeEach(() => {
    user.set(SAM);
    signedIn.set(true);
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([{ path: '', component: Profile }]),
        {
          provide: AuthService,
          useValue: { user, isSignedIn: signedIn, setUser: (u: PrivateProfile) => user.set(u) },
        },
      ],
    });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    vi.useRealTimers();
    http.verify();
  });

  /** Opens the page and answers its two loads. `me` is what `GET /users/me` returns. */
  async function open(me: object | 'fail' = DTO): Promise<void> {
    harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/', Profile);
    await settle();
    http.expectOne(RECIPES).flush([]);
    const req = http.expectOne(ME);
    if (me === 'fail') req.flush(null, { status: 500, statusText: 'x' });
    else req.flush(me);
    await settle();
  }

  const page = () => harness.routeNativeElement!;
  const text = () => page().textContent!.replace(/\s+/g, ' ');
  const verifyButton = () =>
    [...page().querySelectorAll('button')].find((b) =>
      /Verify email|Send|Sending/.test(b.textContent!),
    );
  const status = () =>
    page().querySelector('.verify__status')!.textContent!.replace(/\s+/g, ' ').trim();

  describe('the tag and the button', () => {
    it('shows the button and no tag when not verified', async () => {
      await open();
      expect(verifyButton()?.textContent?.trim()).toBe('Verify email');
      expect(text()).not.toContain('email verified');
    });

    it('shows the tag and no button when verified', async () => {
      user.set({ ...SAM, emailVerified: true });
      await open({ ...DTO, emailVerified: true });
      expect(text()).toContain('email verified');
      expect(verifyButton()).toBeUndefined();
      expect(page().querySelector('.verify__status')).toBeNull();
    });
  });

  describe('refreshing the user', () => {
    it('shows the cached user first, then the fresh one', async () => {
      harness = await RouterTestingHarness.create();
      await harness.navigateByUrl('/', Profile);
      await settle();
      expect(text()).toContain('Sam Rivera');
      expect(verifyButton()).toBeDefined();
      http.expectOne(RECIPES).flush([]);
      http.expectOne(ME).flush({ ...DTO, emailVerified: true });
      await settle();
      expect(user()?.emailVerified).toBe(true);
      expect(text()).toContain('email verified');
      expect(verifyButton()).toBeUndefined();
    });

    it('keeps the cached user when the refresh fails', async () => {
      await open('fail');
      expect(user()).toBe(SAM);
      expect(text()).toContain('Sam Rivera');
    });
  });

  describe('sending a link', () => {
    it('sends to the user’s own email and says where to look', async () => {
      await open();
      verifyButton()!.click();
      await settle();
      expect(verifyButton()?.textContent?.trim()).toBe('Sending…');
      expect(verifyButton()?.disabled).toBe(true);
      const req = http.expectOne(REQUEST);
      expect(req.request.body).toEqual({ email: 'sam@example.com' });
      req.flush(null, NO_CONTENT);
      await settle();
      expect(status()).toBe('Check sam@example.com for your link. Not there? Check your spam.');
      expect(status()).not.toContain('We sent');
      expect(page().querySelector('.verify__status')!.getAttribute('role')).toBe('status');
    });

    it('counts down for 30 seconds, then lets the user send again', async () => {
      vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'Date'] });
      await open();
      verifyButton()!.click();
      await settle();
      http.expectOne(REQUEST).flush(null, NO_CONTENT);
      await settle();
      expect(verifyButton()?.textContent?.trim()).toBe('Send again in 30s');
      expect(verifyButton()?.disabled).toBe(true);

      await vi.advanceTimersByTimeAsync(2000);
      await settle();
      expect(verifyButton()?.textContent?.trim()).toBe('Send again in 28s');

      await vi.advanceTimersByTimeAsync(28000);
      await settle();
      expect(verifyButton()?.textContent?.trim()).toBe('Send again');
      expect(verifyButton()?.disabled).toBe(false);
      expect(status()).toContain('Check sam@example.com for your link.');

      verifyButton()!.click();
      await settle();
      http.expectOne(REQUEST).flush(null, NO_CONTENT);
      await settle();
      expect(verifyButton()?.textContent?.trim()).toBe('Send again in 30s');
    });

    it('stops the timer when the page is left', async () => {
      vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'Date'] });
      await open();
      verifyButton()!.click();
      await settle();
      http.expectOne(REQUEST).flush(null, NO_CONTENT);
      await settle();
      expect(vi.getTimerCount()).toBe(1);
      TestBed.resetTestingModule();
      expect(vi.getTimerCount()).toBe(0);
    });

    it('shows a failure in an alert and keeps the button’s old label', async () => {
      await open();
      verifyButton()!.click();
      await settle();
      http
        .expectOne(REQUEST)
        .flush({ message: ['email must be an email'] }, { status: 400, statusText: 'x' });
      await settle();
      expect(page().querySelector('.ct-alert')?.textContent).toContain('Email must be an email');
      expect(verifyButton()?.textContent?.trim()).toBe('Verify email');
      expect(verifyButton()?.disabled).toBe(false);
      expect(status()).toBe('');
    });

    it('says how long to wait after a 429', async () => {
      await open();
      verifyButton()!.click();
      await settle();
      http
        .expectOne(REQUEST)
        .flush(null, { status: 429, statusText: 'x', headers: { 'Retry-After': '20' } });
      await settle();
      expect(page().querySelector('.ct-alert')?.textContent).toContain(
        'Wait 20 seconds, then try again.',
      );
    });

    it('clears the error on the next try', async () => {
      await open();
      verifyButton()!.click();
      await settle();
      http.expectOne(REQUEST).flush(null, { status: 500, statusText: 'x' });
      await settle();
      expect(page().querySelector('.ct-alert')).not.toBeNull();
      verifyButton()!.click();
      await settle();
      expect(page().querySelector('.ct-alert')).toBeNull();
      http.expectOne(REQUEST).flush(null, NO_CONTENT);
      await settle();
    });
  });
});
