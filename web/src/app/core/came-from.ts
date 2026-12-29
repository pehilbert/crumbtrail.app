import { Location } from '@angular/common';

/** Discover, a recipe, or someone's profile by their @username. */
const KNOWN = /^(Discover|Recipe|@[A-Za-z0-9_.]{3,30})$/;

/**
 * Where a page was opened from, when the link passed `[state]="{ from: 'Discover' }"`. It's in
 * the history entry rather than the URL, so a copied link doesn't carry it. Anything but the
 * values our own links pass is ignored.
 */
export function cameFrom(location: Location): string | null {
  const state = location.getState() as { from?: unknown } | null;
  return typeof state?.from === 'string' && KNOWN.test(state.from) ? state.from : null;
}
