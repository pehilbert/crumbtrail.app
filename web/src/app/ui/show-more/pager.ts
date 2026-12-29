import { ElementRef, Injectable, Injector, afterNextRender, inject, signal } from '@angular/core';
import {
  EMPTY,
  Observable,
  Subject,
  catchError,
  concat,
  defer,
  exhaustMap,
  finalize,
  map,
  tap,
} from 'rxjs';
import { ApiPage, PAGE_SIZE, errorMessage } from '../../core/api';
import { retryAfter } from '../../core/retry-after';

/** The part of a paged list loaded so far. */
export interface Loaded<T> {
  items: T[];
  /** How many there are in all, loaded or not. */
  total: number;
  page: number;
}

/** Whether there's another page. Goes by the total, since a page can come back short. */
export function hasMore(loaded: Loaded<unknown> | null): boolean {
  return !!loaded && loaded.page * PAGE_SIZE < loaded.total;
}

/**
 * The state behind a `ct-show-more` button. Add it to the `providers` of the component whose list
 * it pages. For focus to land in the right place, each item in that component's template needs a
 * focusable element with `[attr.data-id]`, and the list's heading needs `data-list-title` and
 * `tabindex="-1"`.
 */
@Injectable()
export class Pager {
  private readonly injector = inject(Injector);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly more = new Subject<void>();

  readonly loading = signal(false);
  readonly error = signal<string | null>(null);

  showMore(): void {
    this.more.next();
  }

  /**
   * One list's life: its first page, then the list so far after each "Show more". It ends with an
   * error if the first page fails; a later failure only sets `error`, so it can be tried again.
   * Unsubscribing drops whatever is still running.
   */
  pages<P extends ApiPage, T extends { id: string }>(
    fetch: (page: number) => Observable<P>,
    itemsOf: (page: P) => T[],
  ): Observable<Loaded<T>> {
    return defer(() => {
      this.error.set(null);
      let latest: Loaded<T> = { items: [], total: 0, page: 0 };
      const load = () =>
        fetch(latest.page + 1).pipe(map((page) => (latest = addPage(latest, page, itemsOf(page)))));

      const rest = this.more.pipe(
        // Clicks while a page is on its way are ignored.
        exhaustMap(() => {
          const before = latest.items.length;
          this.loading.set(true);
          this.error.set(null);
          return load().pipe(
            tap(() => this.moveFocus(latest.items.slice(before))),
            catchError((err) => {
              this.error.set(errorMessage(err, retryAfter(err)));
              this.moveFocus([]);
              return EMPTY;
            }),
            finalize(() => this.loading.set(false)),
          );
        }),
      );

      return concat(load(), rest);
    });
  }

  /**
   * Keeps focus somewhere useful after "Show more". Disabling the button can drop it, and on the
   * last page the button goes away, so focus moves to the first new item on the page.
   */
  private moveFocus(added: { id: string }[]): void {
    afterNextRender(
      () => {
        const active = this.host.ownerDocument.activeElement;
        // Leave it alone if the person has moved on while the page loaded.
        const button = this.host.querySelector<HTMLButtonElement>('ct-show-more button');
        if (active && active !== this.host.ownerDocument.body && active !== button) return;
        if (button) {
          button.focus({ preventScroll: true });
          return;
        }
        const ids = new Set(added.map((item) => item.id));
        const first = [...this.host.querySelectorAll<HTMLElement>('[data-id]')].find((element) =>
          ids.has(element.dataset['id']!),
        );
        (first ?? this.host.querySelector<HTMLElement>('[data-list-title]'))?.focus();
      },
      { injector: this.injector },
    );
  }
}

/** Adds a page to the list so far. Items can shift between requests, so skip repeats. */
function addPage<T extends { id: string }>(
  loaded: Loaded<T>,
  page: ApiPage,
  items: T[],
): Loaded<T> {
  const seen = new Set(loaded.items.map((item) => item.id));
  return {
    items: [...loaded.items, ...items.filter((item) => !seen.has(item.id))],
    total: page.totalRecords,
    page: page.page,
  };
}
