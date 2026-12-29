import { Location } from '@angular/common';
import {
  Component,
  ElementRef,
  Injector,
  OnInit,
  afterNextRender,
  computed,
  inject,
  input,
  signal,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink } from '@angular/router';
import {
  EMPTY,
  Observable,
  Subject,
  catchError,
  concat,
  defer,
  distinctUntilChanged,
  exhaustMap,
  filter,
  map,
  of,
  switchMap,
  tap,
  timer,
} from 'rxjs';
import { errorMessage } from '../core/api';
import { retryAfter } from '../core/retry-after';
import { formatMinutes, plural } from '../recipes/format';
import { RecipeCard, RecipeSearchPage, tileClass } from '../recipes/recipe';
import { RecipesService, SEARCH_PAGE_SIZE } from '../recipes/recipes.service';
import {
  Filters,
  NO_FILTERS,
  TIME_FILTERS,
  applyFilters,
  filterLine,
  tagChips,
} from './discover.filters';

/** The shortest term the API's index can match unfinished words from. */
const MIN_LETTERS = 2;
/** How long to wait after the last keystroke before searching. */
const WAIT_MS = 250;

/** What the last finished search found. */
type Outcome =
  | {
      status: 'found';
      term: string;
      recipes: RecipeCard[];
      total: number;
      page: number;
    }
  | { status: 'failed'; message: string };

@Component({
  selector: 'app-discover',
  imports: [RouterLink],
  templateUrl: './discover.html',
  styleUrl: './discover.css',
})
export class Discover implements OnInit {
  private readonly recipes = inject(RecipesService);
  private readonly location = inject(Location);
  private readonly injector = inject(Injector);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly searchBox = viewChild.required<ElementRef<HTMLInputElement>>('searchBox');

  /** From the URL's `?q=`, so a search survives opening a recipe and coming back. */
  readonly q = input<string>();

  /** Stand-ins shown while the first search loads. */
  protected readonly placeholders = [1, 2, 3, 4];
  protected readonly timeFilters = TIME_FILTERS;

  /** What's in the box. */
  protected readonly query = signal('');
  private readonly term = computed(() => this.query().trim());
  protected readonly started = computed(() => this.term().length >= MIN_LETTERS);

  private readonly outcome = signal<Outcome | null>(null);
  /** A new term is waiting to be sent, or on its way. */
  protected readonly pending = signal(false);
  protected readonly loadingMore = signal(false);
  protected readonly moreError = signal<string | null>(null);
  protected readonly filters = signal<Filters>(NO_FILTERS);

  /** What to show below the search box. Old results stay up while a new search runs. */
  protected readonly view = computed(() => {
    if (!this.started()) return 'start';
    const outcome = this.outcome();
    if (!outcome || (outcome.status === 'failed' && this.pending())) return 'loading';
    if (outcome.status === 'failed') return 'error';
    return outcome.total === 0 ? 'empty' : 'results';
  });

  protected readonly found = computed(() => {
    const outcome = this.outcome();
    return outcome?.status === 'found' ? outcome : null;
  });
  protected readonly error = computed(() => {
    const outcome = this.outcome();
    return outcome?.status === 'failed' ? outcome.message : null;
  });

  protected readonly shown = computed(() =>
    applyFilters(this.found()?.recipes ?? [], this.filters()),
  );
  protected readonly tags = computed(() =>
    tagChips(this.found()?.recipes ?? [], this.filters().tag),
  );
  protected readonly hasMore = computed(() => {
    const found = this.found();
    return !!found && found.page * SEARCH_PAGE_SIZE < found.total;
  });
  protected readonly line = computed(() => {
    const { maxMinutes, tag } = this.filters();
    return filterLine(
      maxMinutes !== null || tag !== null,
      this.shown().length,
      this.found()?.recipes.length ?? 0,
      this.hasMore(),
    );
  });

  /** Read out when a search finishes. */
  protected readonly announcement = computed(() => {
    const view = this.view();
    if (view === 'empty') return 'No crumbs lead there yet.';
    return view === 'results' ? this.heading() : '';
  });
  protected readonly heading = computed(() => {
    const found = this.found();
    return found ? `${plural(found.total, 'recipe', 'recipes')} for “${found.term}”` : '';
  });
  /** The term the results on screen are for, which can trail what's in the box. */
  protected readonly foundTerm = computed(() => this.found()?.term ?? '');

  protected readonly tileClass = tileClass;
  protected readonly formatMinutes = formatMinutes;

  private readonly terms = new Subject<{ term: string; wait: number }>();
  private readonly more = new Subject<void>();

  constructor() {
    this.terms
      .pipe(
        // A space at either end isn't a new search, unless the last one failed.
        distinctUntilChanged((a, b) => a.term === b.term && this.outcome()?.status !== 'failed'),
        // A new term drops whatever is still running, including "Show more".
        switchMap(({ term, wait }) => this.run(term, wait)),
        takeUntilDestroyed(),
      )
      .subscribe((outcome) => this.outcome.set(outcome));

    // Tapping the Discover tab keeps this page, but the router doesn't know about `?q=` and
    // would drop it from the address. Put it back.
    inject(Router)
      .events.pipe(
        filter((event) => event instanceof NavigationEnd),
        takeUntilDestroyed(),
      )
      .subscribe(() => this.setUrl(this.started() ? this.term() : ''));
  }

  ngOnInit(): void {
    const q = this.q() ?? '';
    if (q.trim().length >= MIN_LETTERS) {
      this.query.set(q);
      this.send(q.trim(), 0);
    }
  }

  protected type(event: Event): void {
    this.query.set((event.target as HTMLInputElement).value);
    this.send(this.term(), WAIT_MS);
  }

  protected clear(): void {
    this.query.set('');
    this.send('', 0);
    this.searchBox().nativeElement.focus();
  }

  protected toggleTime(max: number): void {
    this.filters.update((f) => ({ ...f, maxMinutes: f.maxMinutes === max ? null : max }));
  }

  protected toggleTag(tag: string): void {
    this.filters.update((f) => ({ ...f, tag: f.tag === tag ? null : tag }));
  }

  protected showMore(): void {
    this.more.next();
  }

  private send(term: string, wait: number): void {
    if (term.length < MIN_LETTERS) {
      this.filters.set(NO_FILTERS);
    }
    this.terms.next({ term, wait });
  }

  /** One term's life: its first page, then a page for each "Show more". */
  private run(term: string, wait: number): Observable<Outcome | null> {
    this.loadingMore.set(false);
    this.moreError.set(null);

    if (term.length < MIN_LETTERS) {
      this.pending.set(false);
      this.setUrl('');
      return of(null);
    }

    this.pending.set(true);
    let latest: Extract<Outcome, { status: 'found' }>;

    const first = (wait ? timer(wait) : of(0)).pipe(
      tap(() => this.setUrl(term)),
      switchMap(() => this.recipes.search(term, 1)),
      map((page): Outcome => (latest = found(term, page, []))),
      catchError((err) => of<Outcome>({ status: 'failed', message: message(err) })),
      tap(() => this.pending.set(false)),
    );

    const rest = defer(() => (latest ? this.more : EMPTY)).pipe(
      // Clicks while a page is on its way are ignored.
      exhaustMap(() => {
        this.loadingMore.set(true);
        this.moreError.set(null);
        return this.recipes.search(term, latest.page + 1).pipe(
          map((page) => {
            const before = latest.recipes.length;
            latest = found(term, page, latest.recipes);
            this.loadingMore.set(false);
            this.afterMore(latest.recipes.slice(before));
            return latest;
          }),
          catchError((err) => {
            this.moreError.set(message(err));
            this.loadingMore.set(false);
            this.afterMore([]);
            return EMPTY;
          }),
        );
      }),
    );

    return concat(first, rest);
  }

  /**
   * Keeps focus somewhere useful after "Show more". Disabling the button can drop it, and on the
   * last page the button goes away, so focus moves to the first new result.
   */
  private afterMore(added: RecipeCard[]): void {
    afterNextRender(
      () => {
        const active = this.host.ownerDocument.activeElement;
        // Leave it alone if the person has moved on while the page loaded.
        const button = this.host.querySelector<HTMLButtonElement>('.more__button');
        if (active && active !== this.host.ownerDocument.body && active !== button) return;
        if (button) {
          button.focus({ preventScroll: true });
          return;
        }
        const first = applyFilters(added, this.filters())[0];
        const target = first ? `[data-id="${first.id}"]` : '.results__title';
        this.host.querySelector<HTMLElement>(target)?.focus();
      },
      { injector: this.injector },
    );
  }

  /** Replaces the history entry without a router navigation, which would cross-fade the page. */
  private setUrl(term: string): void {
    const query = term ? `q=${encodeURIComponent(term)}` : '';
    this.location.replaceState('/discover', query, this.location.getState());
  }
}

/** Adds a page to the results so far. Results can shift between requests, so skip repeats. */
function found(term: string, page: RecipeSearchPage, loaded: RecipeCard[]) {
  const seen = new Set(loaded.map((recipe) => recipe.id));
  return {
    status: 'found' as const,
    term,
    recipes: [...loaded, ...page.recipes.filter((recipe) => !seen.has(recipe.id))],
    total: page.totalRecords,
    page: page.page,
  };
}

function message(err: unknown): string {
  return errorMessage(err, retryAfter(err));
}
