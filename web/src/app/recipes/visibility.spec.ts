import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Location } from '@angular/common';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, withComponentInputBinding } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { AuthService } from '../core/auth/auth.service';
import { Library } from './library/library';
import { RecipeForm } from './recipe-form/recipe-form';
import { RecipeView } from './recipe-view/recipe-view';
import { RecipeDto, RecipeVisibility } from './recipe';

const RECIPES = '/api/v1/recipes';

const recipe = (visibility: RecipeVisibility): RecipeDto => ({
  id: 'r1',
  author: { id: 'u1', username: 'samcooks' },
  title: 'Cornbread',
  description: null,
  tags: [],
  timeEstimateMinutes: null,
  ingredients: [{ quantity: 1, unit: 'cup', ingredient: 'cornmeal', adjective: null }],
  steps: ['Bake it.'],
  visibility,
  publishedAt: '2026-11-14T12:00:00.000Z',
  editedAt: null,
  journals: [],
});

/** Lets promises and rendering finish. */
const settle = async () => {
  for (let i = 0; i < 3; i++) {
    await new Promise((resolve) => setTimeout(resolve));
    TestBed.tick();
  }
};

describe('recipe visibility and the way back', () => {
  let http: HttpTestingController;
  let harness: RouterTestingHarness;
  const signedIn = signal(true);

  beforeEach(async () => {
    signedIn.set(true);
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter(
          [
            { path: 'recipes', component: Library },
            { path: 'recipes/new', component: RecipeForm },
            { path: 'recipes/:id', component: RecipeView },
            { path: 'recipes/:id/edit', component: RecipeForm },
          ],
          withComponentInputBinding(),
        ),
        {
          provide: AuthService,
          useValue: { user: signal({ id: 'u1', firstName: 'Sam' }), isSignedIn: signedIn },
        },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    harness = await RouterTestingHarness.create();
  });

  afterEach(() => http.verify());

  const page = () => harness.routeNativeElement!;
  const radio = (value: RecipeVisibility) =>
    page().querySelector<HTMLInputElement>(`input[type="radio"][value="${value}"]`)!;
  const save = () =>
    page()
      .querySelector('form')!
      .dispatchEvent(new Event('submit', { cancelable: true }));

  async function open(url: string, body?: object): Promise<void> {
    await harness.navigateByUrl(url);
    await settle();
    if (body) {
      http.expectOne((req) => req.method === 'GET').flush(body);
      await settle();
    }
  }

  function fill(selector: string, value: string): void {
    const field = page().querySelector<HTMLInputElement>(selector)!;
    field.value = value;
    field.dispatchEvent(new Event('input'));
  }

  for (const choice of ['Public', 'Private'] as const) {
    it(`sends a new recipe as ${choice}`, async () => {
      await open('/recipes/new');
      expect(radio('Public').checked).toBe(true);
      if (choice === 'Private') radio('Private').click();
      fill('#rf-title', 'Cornbread');
      fill('#rf-ing', 'cornmeal');
      fill('#rf-step', 'Bake it.');
      save();
      await settle();
      const req = http.expectOne(RECIPES);
      expect(req.request.body.visibility).toBe(choice);
      req.flush(recipe(choice));
      await settle();
      http.expectOne(`${RECIPES}/r1`).flush(recipe(choice));
    });
  }

  it('shows the current setting when editing, and sends only what changed', async () => {
    await open('/recipes/r1/edit', recipe('Private'));
    expect(radio('Private').checked).toBe(true);
    expect(page().textContent).toContain('Its journal notes stay private too.');
    radio('Public').click();
    await settle();
    expect(page().textContent).toContain('Its journal notes will be public too.');
    save();
    await settle();
    const req = http.expectOne(`${RECIPES}/r1`);
    expect(req.request.body).toEqual({ visibility: 'Public' });
    req.flush(recipe('Public'));
    await settle();
    http.expectOne(`${RECIPES}/r1`).flush(recipe('Public'));
  });

  it('leaves visibility out when it didn’t change', async () => {
    await open('/recipes/r1/edit', recipe('Private'));
    fill('#rf-title', 'Better cornbread');
    save();
    await settle();
    const req = http.expectOne(`${RECIPES}/r1`);
    expect(req.request.body).toEqual({ title: 'Better cornbread' });
    req.flush(recipe('Private'));
    await settle();
    http.expectOne(`${RECIPES}/r1`).flush(recipe('Private'));
  });

  for (const visibility of ['Public', 'Private'] as const) {
    it(`locks the library card and recipe page only when private (${visibility})`, async () => {
      await open('/recipes', [{ ...recipe(visibility), journalCount: 0 }]);
      expect(!!page().querySelector('ct-lock-icon')).toBe(visibility === 'Private');
      await open('/recipes/r1', recipe(visibility));
      expect(!!page().querySelector('ct-lock-icon')).toBe(visibility === 'Private');
    });
  }

  it('links back to the library unless it was opened from Discover', async () => {
    await open('/recipes/r1', recipe('Public'));
    expect(page().querySelector('a.back')!.textContent).toContain('My recipes');
  });

  it('sends a guest back to Discover, not to a library', async () => {
    signedIn.set(false);
    await open('/recipes/r1', recipe('Public'));
    const back = page().querySelector('a.back')!;
    expect(back.textContent).toContain('Discover');
    expect(back.getAttribute('href')).toBe('/discover');
  });

  it('goes back in history when opened from Discover', async () => {
    const location = TestBed.inject(Location);
    vi.spyOn(location, 'getState').mockReturnValue({ from: 'Discover' });
    const back = vi.spyOn(location, 'back').mockImplementation(() => {});
    await open('/recipes/r1', recipe('Public'));
    const button = page().querySelector<HTMLButtonElement>('button.back')!;
    expect(button.textContent).toContain('Discover');
    button.click();
    expect(back).toHaveBeenCalled();
  });

  it('names the profile it was opened from', async () => {
    vi.spyOn(TestBed.inject(Location), 'getState').mockReturnValue({ from: '@minaeats' });
    await open('/recipes/r1', recipe('Public'));
    expect(page().querySelector('button.back')!.textContent!.trim()).toBe('@minaeats');
  });

  it('links the author to their public profile, or your own to your account', async () => {
    const author = () => page().querySelector('a.byline__author')!;
    await open('/recipes/r1', recipe('Public'));
    expect(author().textContent).toBe('@samcooks');
    expect(author().getAttribute('href')).toBe('/profile');
    await open('/recipes', []);
    await open('/recipes/r1', {
      ...recipe('Public'),
      author: { id: 'u2', username: 'minaeats' },
    });
    expect(author().getAttribute('href')).toBe('/users/u2');
  });
});
