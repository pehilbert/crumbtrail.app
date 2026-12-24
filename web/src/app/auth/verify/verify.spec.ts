import { Location } from '@angular/common';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { routes } from '../../app.routes';
import { AuthService } from '../../core/auth/auth.service';

const VERIFY = '/api/v1/auth/verify-email';
const ME = '/api/v1/users/me';
const NO_CONTENT = { status: 204, statusText: 'No Content' };
const USER = {
  id: 'u1',
  username: 'samcooks',
  firstName: 'Sam',
  lastName: 'Rivera',
  pronouns: null,
  joinDate: '2026-11-14T12:00:00.000Z',
  email: 'sam@example.com',
  emailVerified: true,
};

/** Lets promises, navigation and rendering finish. */
const settle = async () => {
  for (let i = 0; i < 3; i++) {
    await new Promise((resolve) => setTimeout(resolve));
    TestBed.tick();
  }
};

describe('verification page', () => {
  const signedIn = signal(false);
  const cachedUser = signal<{ emailVerified: boolean } | null>(null);
  const setUser = vi.fn();
  let harness: RouterTestingHarness;
  let router: Router;
  let http: HttpTestingController;

  beforeEach(async () => {
    signedIn.set(false);
    cachedUser.set(null);
    setUser.mockReset();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        // The app's real routes, so the "no guard" rule is tested too.
        provideRouter(routes),
        {
          provide: AuthService,
          useValue: { ready: Promise.resolve(), isSignedIn: signedIn, user: cachedUser, setUser },
        },
      ],
    });
    harness = await RouterTestingHarness.create();
    router = TestBed.inject(Router);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  const text = () => harness.routeNativeElement!.textContent!.replace(/\s+/g, ' ');

  async function open(url = '/verify#token=link-token'): Promise<void> {
    await router.navigateByUrl(url);
    await settle();
  }

  it('sends the token from the link once, and shows the page while checking', async () => {
    await open();
    expect(text()).toContain('Checking your link…');
    expect(harness.routeNativeElement!.querySelector('[role="status"]')).not.toBeNull();
    const req = http.expectOne(VERIFY);
    expect(req.request.headers.get('Authorization')).toBe('Bearer link-token');
    req.flush(null, NO_CONTENT);
    await settle();
    http.expectNone(VERIFY);
  });

  it('removes the token from the address bar', async () => {
    await open();
    expect(TestBed.inject(Location).path(true)).toBe('/verify');
    http.expectOne(VERIFY).flush(null, NO_CONTENT);
    await settle();
  });

  it('shows success on 204, moves focus to the heading, and links home', async () => {
    await open();
    http.expectOne(VERIFY).flush(null, NO_CONTENT);
    await settle();
    expect(text()).toContain('Your email is verified');
    expect(text()).toContain('Thanks for confirming it. Now, what are we making?');
    expect(document.activeElement?.tagName).toBe('H1');
    const home = harness.routeNativeElement!.querySelector('a.ct-btn')!;
    expect(home.textContent).toContain('Take me home');
    expect(home.getAttribute('href')).toBe('/recipes');
  });

  it('shows the invalid state on 401, with a link to the profile', async () => {
    await open();
    http.expectOne(VERIFY).flush({ message: 'Unauthorized' }, { status: 401, statusText: 'x' });
    await settle();
    expect(text()).toContain('This link is invalid or expired');
    expect(harness.routeNativeElement!.querySelector('a[href="/profile"]')).not.toBeNull();
    expect(document.activeElement?.tagName).toBe('H1');
  });

  for (const [name, status] of [
    ['429', 429],
    ['500', 500],
    ['offline', 0],
  ] as const) {
    it(`shows the error state on ${name}, with no links`, async () => {
      await open();
      const req = http.expectOne(VERIFY);
      if (status === 0) req.error(new ProgressEvent('error'));
      else req.flush(null, { status, statusText: 'x' });
      await settle();
      expect(text()).toContain('Something went wrong');
      expect(text()).toContain('We couldn’t verify your email just now. Please try again later.');
      expect(harness.routeNativeElement!.querySelector('a')).toBeNull();
    });
  }

  describe('without a token', () => {
    it('shows the invalid state without calling the API', async () => {
      await open('/verify');
      http.expectNone(VERIFY);
      expect(text()).toContain('This link is invalid or expired');
    });

    it('does not read an empty token as one', async () => {
      await open('/verify#token=');
      http.expectNone(VERIFY);
      expect(text()).toContain('This link is invalid or expired');
    });

    it('shows success when the signed-in user is already verified', async () => {
      signedIn.set(true);
      cachedUser.set({ emailVerified: true });
      await open('/verify');
      http.expectNone(VERIFY);
      expect(text()).toContain('Your email is verified');
    });

    it('still shows invalid for a signed-in user who is not verified', async () => {
      signedIn.set(true);
      cachedUser.set({ emailVerified: false });
      await open('/verify');
      expect(text()).toContain('This link is invalid or expired');
    });
  });

  describe('the cached user', () => {
    it('is refreshed after success when signed in', async () => {
      signedIn.set(true);
      await open();
      http.expectOne(VERIFY).flush(null, NO_CONTENT);
      await settle();
      http.expectOne(ME).flush(USER);
      await settle();
      expect(setUser).toHaveBeenCalledTimes(1);
      expect(setUser.mock.calls[0][0]).toMatchObject({ id: 'u1', emailVerified: true });
    });

    it('still shows success when the refresh fails', async () => {
      signedIn.set(true);
      await open();
      http.expectOne(VERIFY).flush(null, NO_CONTENT);
      await settle();
      http.expectOne(ME).flush(null, { status: 500, statusText: 'x' });
      await settle();
      expect(text()).toContain('Your email is verified');
      expect(setUser).not.toHaveBeenCalled();
    });

    it('is left alone when signed out', async () => {
      await open();
      http.expectOne(VERIFY).flush(null, NO_CONTENT);
      await settle();
      http.expectNone(ME);
      expect(text()).toContain('Your email is verified');
    });

    it('is not touched after a failed verification', async () => {
      signedIn.set(true);
      await open();
      http.expectOne(VERIFY).flush(null, { status: 401, statusText: 'x' });
      await settle();
      http.expectNone(ME);
    });
  });

  describe('the route', () => {
    it('opens when signed out', async () => {
      await open();
      http.expectOne(VERIFY).flush(null, NO_CONTENT);
      await settle();
      expect(router.url.split('#')[0]).toBe('/verify');
    });

    it('opens when signed in, instead of sending the user away', async () => {
      signedIn.set(true);
      await open();
      http.expectOne(VERIFY).flush(null, NO_CONTENT);
      await settle();
      http.expectOne(ME).flush(USER);
      await settle();
      expect(router.url.split('#')[0]).toBe('/verify');
      expect(text()).toContain('Your email is verified');
    });
  });
});
