import { Location } from '@angular/common';
import { Component, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import {
  ActivatedRouteSnapshot,
  NavigationEnd,
  Router,
  RouterLink,
  RouterLinkActive,
  RouterOutlet,
} from '@angular/router';
import { filter, map, startWith } from 'rxjs';
import { AuthService } from '../core/auth/auth.service';
import { cameFrom } from '../core/came-from';

/**
 * The app layout. Signed in: a top bar on desktop and a floating tab bar on mobile, where routes
 * with `data: { hideTabBar: true }` (full-screen forms) hide the tab bar. Guests get a top bar
 * with a way to log in, at every width.
 */
@Component({
  selector: 'app-shell',
  imports: [RouterOutlet, RouterLink, RouterLinkActive],
  templateUrl: './shell.html',
  styleUrl: './shell.css',
})
export class Shell {
  private readonly router = inject(Router);
  private readonly location = inject(Location);
  protected readonly signedIn = inject(AuthService).isSignedIn;

  private readonly navigated = this.router.events.pipe(
    filter((event) => event instanceof NavigationEnd),
    startWith(null),
  );

  protected readonly hideTabBar = toSignal(
    this.navigated.pipe(
      map(() => deepestData(this.router.routerState.snapshot.root)['hideTabBar'] === true),
    ),
    { initialValue: false },
  );

  /**
   * "My recipes" stays current inside a recipe, as in the mockups, but not on New recipe, which
   * has its own button. Other people's profiles belong to Discover, and so does a recipe opened
   * from there or from a profile.
   */
  protected readonly current = toSignal(
    this.navigated.pipe(map(() => currentTabs(this.router.url, cameFrom(this.location)))),
    { initialValue: NO_TABS },
  );
}

/** `aria-current` for the two tabs a recipe or profile can belong to: `page` on the page itself. */
interface Tabs {
  recipes: 'page' | 'true' | null;
  discover: 'page' | 'true' | null;
}

const NO_TABS: Tabs = { recipes: null, discover: null };

export function currentTabs(url: string, from: string | null): Tabs {
  const path = url.split(/[?#]/)[0];
  if (path === '/recipes') return { ...NO_TABS, recipes: 'page' };
  if (path === '/discover') return { ...NO_TABS, discover: 'page' };
  if (path.startsWith('/users/')) return { ...NO_TABS, discover: 'true' };
  if (!path.startsWith('/recipes/') || path === '/recipes/new') return NO_TABS;
  return from ? { ...NO_TABS, discover: 'true' } : { ...NO_TABS, recipes: 'true' };
}

function deepestData(route: ActivatedRouteSnapshot): Record<string, unknown> {
  while (route.firstChild) route = route.firstChild;
  return route.data;
}
