import { Location } from '@angular/common';
import {
  Component,
  ElementRef,
  OnInit,
  computed,
  inject,
  input,
  signal,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink } from '@angular/router';
import {
  Observable,
  Subject,
  catchError,
  distinctUntilChanged,
  filter,
  map,
  of,
  switchMap,
  tap,
  timer,
} from 'rxjs';
import { errorMessage } from '../core/api';
import { retryAfter } from '../core/retry-after';
import { UserCard } from '../core/users/user';
import { UsersService } from '../core/users/users.service';
import { formatMinutes, plural } from '../recipes/format';
import { RecipeCard, tileClass } from '../recipes/recipe';
import { RecipesService } from '../recipes/recipes.service';
import { Loaded, Pager, hasMore } from '../ui/show-more/pager';
import { ShowMore } from '../ui/show-more/show-more';
import {
  Filters,
  NO_FILTERS,
  TIME_FILTERS,
  applyFilters,
  filterLine,
  tagChips,
} from './discover.filters';
import { PersonCard } from './person-card/person-card';

/** The shortest term the API's index can match unfinished words from. */
const MIN_LETTERS = 2;
/** How long to wait after the last keystroke before searching. */
const WAIT_MS = 250;

/** What the box searches for. */
type Kind = 'recipes' | 'people';

interface Search {
  kind: Kind;
  term: string;
  wait: number;
}

/** What the last finished search found. */
type Found = { status: 'found'; term: string } & (
  { kind: 'recipes'; list: Loaded<RecipeCard> } | { kind: 'people'; list: Loaded<UserCard> }
);
type Outcome = Found | { status: 'failed'; message: string };

@Component({
  selector: 'app-discover',
  imports: [RouterLink, PersonCard, ShowMore],
  providers: [Pager],
  templateUrl: './discover.html',
  styleUrl: './discover.css',
})
export class Discover implements OnInit {
  private readonly recipesService = inject(RecipesService);
  private readonly usersService = inject(UsersService);
  private readonly location = inject(Location);
  private readonly pager = inject(Pager);
  private readonly searchBox = viewChild.required<ElementRef<HTMLInputElement>>('searchBox');

  /** From the URL's `?q=`, so a search survives opening a result and coming back. */
  readonly q = input<string>();
  /** From the URL's `?in=`: "people", or anything else for recipes. */
  readonly searchIn = input<string | undefined>(undefined, { alias: 'in' });

  /** Stand-ins shown while the first search loads. */
  protected readonly placeholders = [1, 2, 3, 4];
  protected readonly timeFilters = TIME_FILTERS;

  protected readonly kind = signal<Kind>('recipes');
  /** What's in the box. */
  protected readonly query = signal('');
  private readonly term = computed(() => this.query().trim());
  protected readonly started = computed(() => canSearch(this.kind(), this.term()));

  private readonly outcome = signal<Outcome | null>(null);
  /** A new search is waiting to be sent, or on its way. */
  protected readonly pending = signal(false);
  protected readonly filters = signal<Filters>(NO_FILTERS);

  /** What to show below the search box. Old results stay up while a new search runs. */
  protected readonly view = computed(() => {
    if (!this.started()) return 'start';
    const outcome = this.outcome();
    if (!outcome || (outcome.status === 'failed' && this.pending())) return 'loading';
    if (outcome.status === 'failed') return 'error';
    return outcome.list.total === 0 ? 'empty' : 'results';
  });
  /** Only recipes get the tall header, before searching. */
  protected readonly tall = computed(() => this.kind() === 'recipes' && this.view() === 'start');

  protected readonly found = computed(() => {
    const outcome = this.outcome();
    return outcome?.status === 'found' ? outcome : null;
  });
  protected readonly error = computed(() => {
    const outcome = this.outcome();
    return outcome?.status === 'failed' ? outcome.message : null;
  });

  private readonly recipes = computed(() => {
    const found = this.found();
    return found?.kind === 'recipes' ? found.list.items : [];
  });
  /** The recipes that fit the filters. */
  protected readonly shown = computed(() => applyFilters(this.recipes(), this.filters()));
  protected readonly tags = computed(() => tagChips(this.recipes(), this.filters().tag));
  protected readonly people = computed(() => {
    const found = this.found();
    return found?.kind === 'people' ? found.list.items : [];
  });

  protected readonly hasMore = computed(() => hasMore(this.found()?.list ?? null));
  protected readonly line = computed(() => {
    const { maxMinutes, tag } = this.filters();
    return filterLine(
      maxMinutes !== null || tag !== null,
      this.shown().length,
      this.found()?.list.items.length ?? 0,
      this.hasMore(),
    );
  });

  protected readonly heading = computed(() => {
    const found = this.found();
    if (!found) return '';
    return found.kind === 'people'
      ? plural(found.list.total, 'person', 'people')
      : `${plural(found.list.total, 'recipe', 'recipes')} for “${found.term}”`;
  });
  /** Read out when a search finishes. */
  protected readonly announcement = computed(() => {
    const view = this.view();
    if (view === 'empty') return 'No crumbs lead there yet.';
    if (view !== 'results') return '';
    // The people heading leaves out the term, so two searches could read the same.
    return this.kind() === 'people'
      ? `${this.heading()} for “${this.foundTerm()}”`
      : this.heading();
  });
  /** The term the results on screen are for, which can trail what's in the box. */
  protected readonly foundTerm = computed(() => this.found()?.term ?? '');

  protected readonly tileClass = tileClass;
  protected readonly formatMinutes = formatMinutes;

  private readonly searches = new Subject<Search>();
  /** The search of the kind that isn't showing. */
  private putAway: { query: string; filters: Filters } = { query: '', filters: NO_FILTERS };

  constructor() {
    this.searches
      .pipe(
        // A space at either end isn't a new search, unless the last one failed.
        distinctUntilChanged(
          (a, b) => a.kind === b.kind && a.term === b.term && this.outcome()?.status !== 'failed',
        ),
        // A new search drops whatever is still running, including "Show more".
        switchMap((search) => this.run(search)),
        takeUntilDestroyed(),
      )
      .subscribe((outcome) => this.outcome.set(outcome));

    // Tapping the Discover tab keeps this page, but the router doesn't know about `?q=` and
    // `?in=` and would drop them from the address. Put them back.
    inject(Router)
      .events.pipe(
        filter((event) => event instanceof NavigationEnd),
        takeUntilDestroyed(),
      )
      .subscribe(() => this.setUrl(this.kind(), this.term()));
  }

  ngOnInit(): void {
    const kind = this.searchIn() === 'people' ? 'people' : 'recipes';
    this.kind.set(kind);
    const q = this.q() ?? '';
    if (canSearch(kind, q.trim())) {
      this.query.set(q);
      this.send(0);
    } else if (kind === 'people') {
      // The router can finish before this runs, which writes the address for recipes.
      this.setUrl(kind, '');
    }
  }

  protected type(event: Event): void {
    this.query.set((event.target as HTMLInputElement).value);
    this.send(WAIT_MS);
  }

  protected clear(): void {
    this.query.set('');
    this.send(0);
    this.searchBox().nativeElement.focus();
  }

  /** Each kind has its own search: this one is put away, and the other's comes back. */
  protected switchTo(kind: Kind): void {
    if (kind === this.kind()) return;
    const { query, filters } = this.putAway;
    this.putAway = { query: this.query(), filters: this.filters() };
    this.kind.set(kind);
    this.query.set(query);
    this.filters.set(filters);
    // One kind's results never show under the other.
    this.outcome.set(null);
    this.send(0);
  }

  protected toggleTime(max: number): void {
    this.filters.update((f) => ({ ...f, maxMinutes: f.maxMinutes === max ? null : max }));
  }

  protected toggleTag(tag: string): void {
    this.filters.update((f) => ({ ...f, tag: f.tag === tag ? null : tag }));
  }

  private send(wait: number): void {
    if (!this.started()) this.filters.set(NO_FILTERS);
    this.searches.next({ kind: this.kind(), term: this.term(), wait });
  }

  /** One search's life: its first page, then a page for each "Show more". */
  private run({ kind, term, wait }: Search): Observable<Outcome | null> {
    this.pager.error.set(null);

    if (!canSearch(kind, term)) {
      this.pending.set(false);
      this.setUrl(kind, '');
      return of(null);
    }

    this.pending.set(true);
    return (wait ? timer(wait) : of(0)).pipe(
      tap(() => this.setUrl(kind, term)),
      switchMap(() => this.load(kind, term)),
      catchError((err) =>
        of<Outcome>({ status: 'failed', message: errorMessage(err, retryAfter(err)) }),
      ),
      tap(() => this.pending.set(false)),
    );
  }

  private load(kind: Kind, term: string): Observable<Found> {
    if (kind === 'people') {
      return this.pager
        .pages(
          (page) => this.usersService.search(term, page),
          (page) => page.users,
        )
        .pipe(map((list) => ({ status: 'found', kind, term, list })));
    }
    return this.pager
      .pages(
        (page) => this.recipesService.search(term, page),
        (page) => page.recipes,
      )
      .pipe(map((list) => ({ status: 'found', kind, term, list })));
  }

  /** Replaces the history entry without a router navigation, which would cross-fade the page. */
  private setUrl(kind: Kind, term: string): void {
    const query = [
      canSearch(kind, term) ? `q=${encodeURIComponent(term)}` : '',
      kind === 'people' ? 'in=people' : '',
    ];
    this.location.replaceState(
      '/discover',
      query.filter(Boolean).join('&'),
      this.location.getState(),
    );
  }
}

/** Whether a trimmed term is long enough. The "@" of a username doesn't count as a letter. */
function canSearch(kind: Kind, term: string): boolean {
  const letters = kind === 'people' ? term.replace(/^[@\s]+/, '') : term;
  return letters.length >= MIN_LETTERS;
}
