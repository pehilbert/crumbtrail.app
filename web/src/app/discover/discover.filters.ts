import { RecipeCard } from '../recipes/recipe';

/** The time filters, one at a time. A recipe without a time fits neither. */
export const TIME_FILTERS = [
  { max: 30, label: '30m or less' },
  { max: 60, label: '1h or less' },
];

/** How many of the most-used tags get a filter chip. */
const TAG_FILTERS = 6;

export interface Filters {
  maxMinutes: number | null;
  tag: string | null;
}

export const NO_FILTERS: Filters = { maxMinutes: null, tag: null };

export function applyFilters(recipes: RecipeCard[], { maxMinutes, tag }: Filters): RecipeCard[] {
  return recipes.filter(
    (recipe) =>
      (!tag || recipe.tags.includes(tag)) &&
      (maxMinutes === null ||
        (recipe.timeEstimateMinutes !== null && recipe.timeEstimateMinutes <= maxMinutes)),
  );
}

/** The most-used tags, most used first. The tag that's on always keeps its chip. */
export function tagChips(recipes: RecipeCard[], active: string | null): string[] {
  const counts = new Map<string, number>();
  for (const recipe of recipes) {
    for (const tag of recipe.tags) counts.set(tag, (counts.get(tag) ?? 0) + 1);
  }
  const top = [...counts]
    .sort(([a, countA], [b, countB]) => countB - countA || a.localeCompare(b))
    .slice(0, TAG_FILTERS)
    .map(([tag]) => tag);
  return active && !top.includes(active) ? [...top, active] : top;
}

/**
 * The line under the heading. Filters only cover the results loaded so far, so it says so while
 * there are more to load.
 */
export function filterLine(
  filtering: boolean,
  fitting: number,
  loaded: number,
  hasMore: boolean,
): string {
  const from = hasMore ? `the first ${loaded}` : `${loaded}`;
  if (!filtering) return hasMore ? `Showing ${from}` : '';
  if (fitting) return `${fitting} of ${from} ${fitting === 1 ? 'fits' : 'fit'} your filters`;
  return hasMore
    ? `None of ${from} fit your filters. Show more, or turn one off.`
    : 'None of these fit your filters. Turn one off to see more.';
}
