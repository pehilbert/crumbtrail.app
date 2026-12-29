import { Location } from '@angular/common';

/**
 * Where a recipe was opened from, when the link passed `[state]="{ from: 'Discover' }"`. It's in
 * the history entry rather than the URL, so a copied link doesn't carry it.
 */
export function cameFrom(location: Location): 'Discover' | null {
  const state = location.getState() as { from?: unknown } | null;
  return state?.from === 'Discover' ? 'Discover' : null;
}
