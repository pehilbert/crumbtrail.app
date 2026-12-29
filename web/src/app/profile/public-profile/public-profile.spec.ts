import { Location } from '@angular/common';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RecipeCard } from '../../recipes/recipe';
import { PublicProfilePage } from './public-profile';

const PROFILE = '/api/v1/users/u2';
const recipesUrl = (page: number) => `${PROFILE}/recipes?page=${page}&pageSize=20`;
const SERVER_ERROR = { status: 500, statusText: 'x' };

const mina = (extra: object = {}) => ({
  id: 'u2',
  username: 'minaeats',
  firstName: 'Mina',
  lastName: 'Park',
  pronouns: 'she/her',
  joinDate: '2026-11-14T12:00:00.000Z',
  emailVerified: true,
  ...extra,
});

const card = (id: string): RecipeCard => ({
  id,
  author: { id: 'u2', username: 'minaeats' },
  title: `Recipe ${id}`,
  description: null,
  tags: ['noodles', 'weeknight', 'spicy'],
  timeEstimateMinutes: 80,
});

const results = (recipes: RecipeCard[], totalRecords = recipes.length, page = 1) => ({
  page,
  pageStartRecord: 1,
  pageEndRecord: recipes.length,
  pageRecords: recipes.length,
  totalRecords,
  recipes,
});

describe('PublicProfilePage', () => {
  let http: HttpTestingController;
  let fixture: ComponentFixture<PublicProfilePage>;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  function open(from?: string): void {
    if (from) vi.spyOn(TestBed.inject(Location), 'getState').mockReturnValue({ from });
    fixture = TestBed.createComponent(PublicProfilePage);
    fixture.componentRef.setInput('id', 'u2');
    document.body.appendChild(fixture.nativeElement);
    TestBed.tick();
  }

  function answer(url: string, body: object | null, options = {}): void {
    http.expectOne(url).flush(body, options);
    TestBed.tick();
  }

  const page = () => fixture.nativeElement as HTMLElement;
  const text = () => page().textContent!.replace(/\s+/g, ' ');
  const cards = () => [...page().querySelectorAll<HTMLAnchorElement>('a.card')];
  const facts = () =>
    [...page().querySelectorAll('.stat')].map((stat) =>
      [...stat.children].map((part) => part.textContent!.trim()).join(' '),
    );
  const more = () => page().querySelector<HTMLButtonElement>('ct-show-more button');

  it('says when the email is verified, and nothing when it is not', () => {
    for (const emailVerified of [true, false]) {
      open();
      answer(PROFILE, mina({ emailVerified }));
      answer(recipesUrl(1), results([]));
      expect(text().includes('email verified')).toBe(emailVerified);
      expect(text().includes('verified')).toBe(emailVerified);
      fixture.destroy();
    }
  });

  it('loads the profile and recipes together, and shows them', () => {
    open();
    const recipes = http.expectOne(recipesUrl(1));
    expect(text()).toContain('Getting the profile');
    answer(PROFILE, mina());
    expect(page().querySelector('h1')!.textContent).toBe('Mina Park');
    expect(text()).toContain('Getting the recipes');
    recipes.flush(results([card('a'), card('b')]));
    TestBed.tick();
    expect(facts()).toEqual(['2 recipes shared', 'Nov ’26 joined crumbtrail']);
    expect(text()).toContain('Mina’s recipes');
    expect(page().querySelector('.pronouns')!.textContent).toBe('she/her');
    expect(cards()[0].getAttribute('href')).toBe('/recipes/a');
    expect(cards()[0].textContent!.replace(/\s+/g, ' ')).toContain('1h 20m');
    expect(cards()[0].textContent).toContain('#weeknight');
    expect(cards()[0].textContent).not.toContain('spicy');
    expect(cards()[0].textContent).not.toContain('minaeats');
  });

  it('leaves out pronouns that aren’t set, and says "1 recipe shared"', () => {
    open();
    answer(PROFILE, mina({ pronouns: null }));
    answer(recipesUrl(1), results([card('a')]));
    expect(page().querySelector('.pronouns')).toBeNull();
    expect(facts()[0]).toBe('1 recipe shared');
  });

  it('says when nothing is shared yet', () => {
    open();
    answer(PROFILE, mina({ firstName: 'Noor' }));
    answer(recipesUrl(1), results([]));
    expect(facts()[0]).toBe('0 recipes shared');
    expect(text()).toContain('Nothing shared yet.');
    expect(text()).toContain('When Noor shares a recipe, it’ll show up here.');
    expect(text()).not.toContain('Noor’s recipes');
  });

  for (const status of [400, 404]) {
    it(`says the person wasn’t found on a ${status}`, () => {
      open();
      answer(recipesUrl(1), null, { status, statusText: 'x' });
      answer(PROFILE, null, { status, statusText: 'x' });
      expect(page().querySelector('h1')!.textContent).toBe('We couldn’t find that person.');
      expect(page().querySelector('.message-block a')!.getAttribute('href')).toBe('/discover');
      expect(text()).not.toContain('These recipes didn’t load');
    });
  }

  it('shows an error when the profile fails, even if the recipes load', () => {
    open();
    answer(recipesUrl(1), results([card('a')]));
    answer(PROFILE, null, SERVER_ERROR);
    expect(page().querySelector('[role="alert"]')!.textContent).toBe(
      'This profile didn’t load. Try again in a bit.',
    );
    expect(cards()).toEqual([]);
  });

  it('keeps the header when only the recipes fail', () => {
    open();
    answer(PROFILE, mina());
    answer(recipesUrl(1), null, SERVER_ERROR);
    expect(page().querySelector('h1')!.textContent).toBe('Mina Park');
    expect(facts()[0]).toBe('– recipes shared');
    expect(page().querySelector('[role="alert"]')!.textContent!.trim()).toBe(
      'These recipes didn’t load. Try again in a bit.',
    );
  });

  it('shows more, skipping repeats, and moves focus to the first new recipe', () => {
    open();
    answer(PROFILE, mina());
    answer(recipesUrl(1), results([card('a'), card('b')], 22));
    more()!.click();
    TestBed.tick();
    expect(more()!.disabled).toBe(true);
    answer(recipesUrl(2), null, SERVER_ERROR);
    expect(cards().length).toBe(2);
    expect(page().querySelector('ct-show-more [role="alert"]')).not.toBeNull();
    more()!.click();
    TestBed.tick();
    answer(recipesUrl(2), results([card('b'), card('c')], 22, 2));
    expect(cards().map((a) => a.getAttribute('data-id'))).toEqual(['a', 'b', 'c']);
    expect(more()).toBeNull();
    expect(document.activeElement).toBe(cards()[2]);
  });

  it('goes back in history when a link opened it, and links to Discover otherwise', () => {
    open('Recipe');
    const back = vi.spyOn(TestBed.inject(Location), 'back').mockImplementation(() => {});
    const button = page().querySelector<HTMLButtonElement>('button.back')!;
    expect(button.textContent!.trim()).toBe('Back');
    button.click();
    expect(back).toHaveBeenCalled();
    fixture.destroy();
    http.match(() => true);

    vi.restoreAllMocks();
    open();
    const link = page().querySelector('a.back')!;
    expect(link.textContent!.trim()).toBe('Discover');
    expect(link.getAttribute('href')).toBe('/discover');
    http.match(() => true);
  });
});
