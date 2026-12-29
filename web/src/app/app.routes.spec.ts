import { provideLocationMocks } from '@angular/common/testing';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { routes } from './app.routes';
import { AuthService } from './core/auth/auth.service';

describe('what a guest can open', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter(routes),
        provideLocationMocks(),
        {
          provide: AuthService,
          useValue: { ready: Promise.resolve(), isSignedIn: signal(false), user: signal(null) },
        },
      ],
    });
  });

  async function landsOn(url: string): Promise<string> {
    const router = TestBed.inject(Router);
    await router.navigateByUrl(url);
    return router.url;
  }

  for (const url of ['/discover', '/discover?q=miso', '/recipes/abc', '/users/abc']) {
    it(`opens ${url}`, async () => {
      expect(await landsOn(url)).toBe(url);
    });
  }

  for (const url of [
    '/recipes',
    '/recipes/new',
    '/recipes/abc/edit',
    '/recipes/abc/journal/new',
    '/journal',
    '/profile',
  ]) {
    it(`asks for a login on ${url}`, async () => {
      expect(await landsOn(url)).toBe(`/login?returnUrl=${encodeURIComponent(url)}`);
    });
  }
});
