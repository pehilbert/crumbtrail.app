import {
  Component,
  DestroyRef,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { Router, RouterLink } from '@angular/router';
import { catchError, firstValueFrom, of } from 'rxjs';
import { errorMessage } from '../../core/api';
import { AuthService } from '../../core/auth/auth.service';
import { EmailVerificationService } from '../../core/auth/email-verification.service';
import { retryAfter } from '../../core/retry-after';
import { UsersService } from '../../core/users/users.service';
import { tileClass } from '../../recipes/recipe';
import { RecipesService } from '../../recipes/recipes.service';

/** The API sends each user at most one verification email per this many seconds. */
const RESEND_SECONDS = 30;

@Component({
  selector: 'app-profile',
  imports: [RouterLink],
  templateUrl: './profile.html',
  styleUrl: './profile.css',
})
export class Profile {
  /** Stand-ins shown while the recipes load. */
  protected readonly placeholders = [1, 2, 3, 4, 5, 6];

  private readonly auth = inject(AuthService);
  private readonly users = inject(UsersService);
  private readonly router = inject(Router);
  private readonly injector = inject(Injector);
  private readonly verification = inject(EmailVerificationService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly keepButton = viewChild<ElementRef<HTMLButtonElement>>('keepButton');
  private readonly deactivateButton = viewChild<ElementRef<HTMLButtonElement>>('deactivateButton');

  protected readonly user = this.auth.user;

  /** `undefined` while loading, `null` if the recipes couldn't be loaded. */
  protected readonly recipes = toSignal(
    inject(RecipesService)
      .listMine()
      .pipe(catchError(() => of(null))),
  );
  protected readonly recent = computed(() => this.recipes()?.slice(0, 3) ?? []);
  protected readonly recipeCount = computed(() => this.recipes()?.length);

  protected readonly joined = computed(() => {
    const date = this.user()?.joinDate;
    if (!date) return '';
    const month = date.toLocaleDateString('en-US', { month: 'short' });
    return `${month} ’${String(date.getFullYear()).slice(-2)}`;
  });

  protected readonly confirmingDeactivate = signal(false);
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);

  protected readonly tileClass = tileClass;

  protected readonly sending = signal(false);
  /** Whether a link has been requested since this page opened. */
  protected readonly sent = signal(false);
  protected readonly verifyError = signal<string | null>(null);
  /** Seconds until another link can be requested. */
  protected readonly resendIn = signal(0);
  protected readonly verifyLabel = computed(() => {
    if (this.sending()) return 'Sending…';
    if (!this.sent()) return 'Verify email';
    return this.resendIn() > 0 ? `Send again in ${this.resendIn()}s` : 'Send again';
  });
  protected readonly verifyDisabled = computed(() => this.sending() || this.resendIn() > 0);

  private timer: ReturnType<typeof setInterval> | undefined;

  constructor() {
    this.destroyRef.onDestroy(() => this.stopTimer());
    void this.refreshUser();
  }

  protected async sendVerification(): Promise<void> {
    const user = this.user();
    if (!user || this.verifyDisabled()) return;
    this.sending.set(true);
    this.verifyError.set(null);
    try {
      await this.verification.requestLink({ email: user.email });
      if (this.destroyRef.destroyed) return;
      // The API answers the same whether or not it sent an email, so this can't say "sent".
      this.sent.set(true);
      this.startCooldown();
    } catch (err) {
      this.verifyError.set(errorMessage(err, retryAfter(err)));
    } finally {
      this.sending.set(false);
    }
  }

  /**
   * The cached user can be out of date: the verification link usually opens in another tab.
   * If this fails, the cached user stays.
   */
  private async refreshUser(): Promise<void> {
    try {
      const user = await firstValueFrom(this.users.me());
      if (!this.destroyRef.destroyed && this.auth.isSignedIn()) this.auth.setUser(user);
    } catch {
      // Keep the cached user.
    }
  }

  private startCooldown(): void {
    this.stopTimer();
    // Counts from the clock, because browsers slow down timers in background tabs.
    const until = Date.now() + RESEND_SECONDS * 1000;
    this.resendIn.set(RESEND_SECONDS);
    this.timer = setInterval(() => {
      const left = Math.max(0, Math.ceil((until - Date.now()) / 1000));
      this.resendIn.set(left);
      if (left === 0) this.stopTimer();
    }, 1000);
  }

  private stopTimer(): void {
    clearInterval(this.timer);
    this.timer = undefined;
  }

  protected async logOut(): Promise<void> {
    if (this.busy()) return;
    this.busy.set(true);
    await this.auth.logout();
    await this.router.navigate(['/login']);
  }

  protected askToDeactivate(): void {
    this.error.set(null);
    this.confirmingDeactivate.set(true);
    afterNextRender(() => this.keepButton()?.nativeElement.focus(), { injector: this.injector });
  }

  protected keepAccount(): void {
    this.confirmingDeactivate.set(false);
    afterNextRender(() => this.deactivateButton()?.nativeElement.focus(), {
      injector: this.injector,
    });
  }

  protected async deactivate(): Promise<void> {
    const user = this.user();
    if (!user || this.busy()) return;
    this.busy.set(true);
    this.error.set(null);
    try {
      await firstValueFrom(this.users.deactivate(user.id));
      await this.auth.forgetSession();
      await this.router.navigate(['/login']);
    } catch (err) {
      this.error.set(errorMessage(err));
      this.busy.set(false);
    }
  }
}
