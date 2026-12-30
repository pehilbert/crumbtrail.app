import { RecipeCard } from '../recipes/recipe';
import { applyFilters, filterLine, tagChips } from './discover.filters';

const card = (id: string, timeEstimateMinutes: number | null, tags: string[]): RecipeCard => ({
  id,
  author: { id: 'u2', username: 'minaeats' },
  title: id,
  description: null,
  tags,
  timeEstimateMinutes,
});

const RECIPES = [
  card('quick', 20, ['noodles']),
  card('medium', 60, ['noodles', 'dinner']),
  card('long', 90, ['dinner']),
  card('untimed', null, ['noodles']),
];

const ids = (maxMinutes: number | null, tag: string | null) =>
  applyFilters(RECIPES, { maxMinutes, tag }).map((recipe) => recipe.id);

describe('discover filters', () => {
  it('filters by time, leaving out recipes without one', () => {
    expect(ids(30, null)).toEqual(['quick']);
    expect(ids(60, null)).toEqual(['quick', 'medium']);
  });

  it('filters by tag, and by both together', () => {
    expect(ids(null, 'noodles')).toEqual(['quick', 'medium', 'untimed']);
    expect(ids(60, 'dinner')).toEqual(['medium']);
  });

  it('offers the most used tags, up to 6, and keeps the one that’s on', () => {
    expect(tagChips(RECIPES, null)).toEqual(['noodles', 'dinner']);
    const many = [card('a', 1, ['a', 'b', 'c', 'd', 'e', 'f', 'g'])];
    expect(tagChips(many, null)).toEqual(['a', 'b', 'c', 'd', 'e', 'f']);
    expect(tagChips(many, 'g')).toContain('g');
    expect(tagChips(RECIPES, 'soup')).toContain('soup');
  });

  it('says how far the filters reach', () => {
    expect(filterLine(false, 20, 20, true)).toBe('Showing the first 20');
    expect(filterLine(false, 9, 9, false)).toBe('');
    expect(filterLine(true, 2, 20, true)).toBe('2 of the first 20 fit your filters');
    expect(filterLine(true, 3, 9, false)).toBe('3 of 9 fit your filters');
    expect(filterLine(true, 1, 9, false)).toBe('1 of 9 fits your filters');
    expect(filterLine(true, 0, 20, true)).toBe(
      'None of the first 20 fit your filters. Show more, or turn one off.',
    );
    expect(filterLine(true, 0, 9, false)).toBe(
      'None of these fit your filters. Turn one off to see more.',
    );
  });
});
