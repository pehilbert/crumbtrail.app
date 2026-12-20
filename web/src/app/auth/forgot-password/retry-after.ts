import { HttpErrorResponse } from '@angular/common/http';

/**
 * A 429 override for `errorMessage()` that says how long to wait, from the `Retry-After`
 * header. Empty without one, so the default 429 message is used.
 */
export function retryAfter(err: unknown): Partial<Record<number, string>> {
  if (!(err instanceof HttpErrorResponse) || err.status !== 429) return {};
  const seconds = Number(err.headers.get('Retry-After'));
  if (!Number.isInteger(seconds) || seconds <= 0) return {};
  return { 429: `Wait ${seconds} ${seconds === 1 ? 'second' : 'seconds'}, then try again.` };
}
