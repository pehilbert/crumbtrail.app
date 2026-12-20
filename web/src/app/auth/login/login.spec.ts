import { provideHttpClient } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { TokenStore, WebTokenStore } from '../../core/auth/token-store';
import { Login } from './login';

describe('Login', () => {
  it('links to the password reset flow', async () => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideRouter([]),
        { provide: TokenStore, useClass: WebTokenStore },
      ],
    });
    const fixture = TestBed.createComponent(Login);
    await fixture.whenStable();

    const links = [...(fixture.nativeElement as HTMLElement).querySelectorAll('a')];
    const forgot = links.find((a) => a.textContent?.trim() === 'Forgot password?');
    expect(forgot?.getAttribute('href')).toBe('/forgot-password');
  });
});
