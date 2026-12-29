import { Location } from '@angular/common';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { RecipeCard } from '../recipes/recipe';
import { Discover } from './discover';

const SEARCH = '/api/v1/recipes/search';

const card = (id: string, extra: Partial<RecipeCard> = {}): RecipeCard => ({
  id,
  author: { id: 'u2', username: 'minaeats' },
  title: `Recipe ${id}`,
  description: null,
  tags: ['dinner'],
  timeEstimateMinutes: 20,
  ...extra,
});

const results = (recipes: RecipeCard[], totalRecords = recipes.length, page = 1) => ({
  page,
  pageStartRecord: 1,
  pageEndRecord: recipes.length,
  pageRecords: recipes.length,
  totalRecords,
  recipes,
});

describe('Discover', () => {
  let http: HttpTestingController;
  let fixture: ComponentFixture<Discover>;

  beforeEach(() => {
    vi.useFakeTimers();
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    vi.useRealTimers();
    http.verify();
  });

  function open(q?: string): void {
    fixture = TestBed.createComponent(Discover);
    if (q !== undefined) fixture.componentRef.setInput('q', q);
    document.body.appendChild(fixture.nativeElement);
    render();
  }

  function render(ms = 0): void {
    vi.advanceTimersByTime(ms);
    TestBed.tick();
  }

  const page = () => fixture.nativeElement as HTMLElement;
  const text = () => page().textContent!.replace(/\s+/g, ' ');
  const input = () => page().querySelector('input')!;
  const links = () => [...page().querySelectorAll<HTMLAnchorElement>('a.result')];
  const button = (label: string) =>
    [...page().querySelectorAll('button')].find(
      (b) => b.textContent!.trim() === label || b.getAttribute('aria-label') === label,
    )!;

  function type(value: string): void {
    input().value = value;
    input().dispatchEvent(new Event('input'));
    render();
  }

  function click(label: string): void {
    button(label).click();
    render();
  }

  /** Types a term, waits, and answers the search. */
  function search(term: string, body: ReturnType<typeof results>): void {
    type(term);
    render(250);
    http.expectOne(SEARCH).flush(body);
    render();
  }

  it('asks for nothing below 2 letters', () => {
    open();
    type('m');
    type(' m ');
    render(1000);
    http.expectNone(SEARCH);
    expect(text()).toContain('Start typing to see recipes.');
  });

  it('searches once after a pause, with the trimmed term and a page size', () => {
    open();
    const box = input();
    type('mi');
    render(100);
    type('miso ');
    render(249);
    http.expectNone(SEARCH);
    render(1);
    const req = http.expectOne(SEARCH);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ searchTerm: 'miso', page: 1, pageSize: 20 });
    expect(text()).toContain('Searching recipes');
    req.flush(results([card('a')], 9));
    render();
    expect(text()).toContain('9 recipes for “miso”');
    expect(input()).toBe(box);
  });

  it('drops an older search when the term changes', () => {
    open();
    type('miso');
    render(250);
    const old = http.expectOne(SEARCH);
    type('ramen');
    expect(old.cancelled).toBe(true);
    render(250);
    http.expectOne(SEARCH).flush(results([card('b')]));
    render();
    expect(text()).toContain('1 recipe for “ramen”');
  });

  it('keeps old results up while a new search runs', () => {
    open();
    search('miso', results([card('a')]));
    type('ramen');
    render(250);
    expect(links().length).toBe(1);
    expect(text()).not.toContain('Searching recipes');
    http.expectOne(SEARCH).flush(results([]));
    render();
    expect(text()).toContain('No crumbs lead there yet.');
    expect(page().querySelector('a[href="/recipes/new"]')!.textContent).toContain('Add the recipe');
  });

  it('shows an error and still searches afterwards', () => {
    open();
    type('miso');
    render(250);
    http
      .expectOne(SEARCH)
      .flush(null, { status: 429, statusText: 'x', headers: { 'Retry-After': '30' } });
    render();
    expect(page().querySelector('[role="alert"]')!.textContent).toContain('Wait 30 seconds');
    search('misoo', results([card('a')]));
    expect(links().length).toBe(1);
  });

  it('returns to Start and turns filters off when cleared', () => {
    open();
    search('miso', results([card('a')]));
    click('1h or less');
    click('Clear search');
    expect(text()).toContain('Start typing to see recipes.');
    expect(document.activeElement).toBe(input());
    search('miso', results([card('a')]));
    expect(button('1h or less').getAttribute('aria-pressed')).toBe('false');
  });

  it('turns filters off below 2 letters, but keeps them across a new term', () => {
    open();
    search('miso', results([card('a')]));
    click('1h or less');
    search('ramen', results([card('b')]));
    expect(button('1h or less').getAttribute('aria-pressed')).toBe('true');
    type('r');
    expect(input().value).toBe('r');
    search('ramen', results([card('b')]));
    expect(button('1h or less').getAttribute('aria-pressed')).toBe('false');
  });

  it('filters without calling the API', () => {
    open();
    search('miso', results([card('a'), card('b', { timeEstimateMinutes: null })], 25));
    click('30m or less');
    expect(links().length).toBe(1);
    expect(text()).toContain('1 of the first 2 fits your filters');
    http.expectNone(SEARCH);
  });

  it('adds the next page, skipping repeats, and then drops the button', () => {
    open();
    search('miso', results([card('a'), card('b')], 22));
    button('Show more').focus();
    click('Show more');
    expect(button('Loading…').disabled).toBe(true);
    const req = http.expectOne(SEARCH);
    expect(req.request.body.page).toBe(2);
    req.flush(results([card('b'), card('c')], 22, 2));
    render();
    expect(links().map((a) => a.getAttribute('data-id'))).toEqual(['a', 'b', 'c']);
    expect(button('Show more')).toBeUndefined();
    expect(document.activeElement).toBe(links()[2]);
  });

  it('moves focus to the heading when filters hide every new result', () => {
    open();
    search('miso', results([card('a')], 21));
    click('30m or less');
    click('Show more');
    http.expectOne(SEARCH).flush(results([card('b', { timeEstimateMinutes: 90 })], 21, 2));
    render();
    expect(document.activeElement).toBe(page().querySelector('.results__title'));
  });

  it('keeps the results if Show more fails, and lets it be tried again', () => {
    open();
    search('miso', results([card('a')], 22));
    click('Show more');
    http.expectOne(SEARCH).flush(null, { status: 500, statusText: 'x' });
    render();
    expect(links().length).toBe(1);
    expect(page().querySelector('[role="alert"]')).not.toBeNull();
    click('Show more');
    http.expectOne(SEARCH).flush(results([card('b')], 22, 2));
    render();
    expect(links().length).toBe(2);
  });

  it('cancels Show more when the term changes', () => {
    open();
    search('miso', results([card('a')], 22));
    click('Show more');
    const more = http.expectOne(SEARCH);
    type('ramen');
    expect(more.cancelled).toBe(true);
    render(250);
    http.expectOne(SEARCH).flush(results([card('z')], 22));
    render();
    expect(links().map((a) => a.getAttribute('data-id'))).toEqual(['z']);
    expect(button('Show more').disabled).toBe(false);
  });

  it('keeps the search in the URL without a router navigation', () => {
    const replace = vi.spyOn(TestBed.inject(Location), 'replaceState');
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigateByUrl');
    open();
    type('miso');
    expect(replace).not.toHaveBeenCalled();
    render(250);
    http.expectOne(SEARCH).flush(results([]));
    expect(replace).toHaveBeenLastCalledWith('/discover', 'q=miso', null);
    click('Clear search');
    expect(replace).toHaveBeenLastCalledWith('/discover', '', null);
    expect(navigate).not.toHaveBeenCalled();
  });

  it('keeps the search in the URL when the router navigates to the same page', async () => {
    open();
    search('miso', results([card('a')]));
    const router = TestBed.inject(Router);
    router.resetConfig([{ path: 'discover', children: [] }]);
    await router.navigateByUrl('/discover');
    expect(TestBed.inject(Location).path()).toBe('/discover?q=miso');
  });

  it('searches straight away when opened with ?q=', () => {
    open('miso');
    http.expectOne(SEARCH).flush(results([card('a')]));
    render();
    expect(input().value).toBe('miso');
    expect(links().length).toBe(1);
  });
});
