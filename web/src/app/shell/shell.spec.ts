import { currentTabs } from './shell';

describe('currentTabs', () => {
  it('marks the library as the page, and recipes inside it as current', () => {
    expect(currentTabs('/recipes', null).recipes).toBe('page');
    expect(currentTabs('/recipes?x=1', null).recipes).toBe('page');
    expect(currentTabs('/recipes/abc', null).recipes).toBe('true');
    expect(currentTabs('/recipes/abc/edit', null).recipes).toBe('true');
  });

  it('marks Discover on its page', () => {
    expect(currentTabs('/discover', null)).toEqual({ recipes: null, discover: 'page' });
    expect(currentTabs('/discover?q=miso', null)).toEqual({ recipes: null, discover: 'page' });
  });

  it('keeps Discover current on a recipe opened from it', () => {
    expect(currentTabs('/recipes/abc', 'Discover')).toEqual({ recipes: null, discover: 'true' });
    expect(currentTabs('/recipes/abc', '@minaeats').discover).toBe('true');
  });

  it('keeps Discover current on a public profile, however it was opened', () => {
    for (const from of [null, 'Discover', 'Recipe']) {
      expect(currentTabs('/users/abc', from)).toEqual({ recipes: null, discover: 'true' });
    }
  });

  it('leaves New recipe and other screens alone', () => {
    for (const url of ['/recipes/new', '/profile', '/recipes-old']) {
      expect(currentTabs(url, null)).toEqual({ recipes: null, discover: null });
    }
  });
});
