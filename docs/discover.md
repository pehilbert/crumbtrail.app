# Discover

The `/discover` page searches other people's recipes, or people, with results as you type. Phase 1. Most of this doc is about recipes; [people search](#people-search) was added later and has its own section.

- **API contract:** [api/endpoints/recipes.txt](api/endpoints/recipes.txt), under `POST /api/v1/recipes/search`. The prose there is the contract; this doc covers how the app uses it.
- **Mockups:** the "Butter & Crumb · Discover" rows on [Crumbtrail — Aesthetic Proof of Concepts](https://claude.ai/artifact/KYmJ9fXsZsbyqEZCo9PCxh). Read each screen with the Artifact tool before building it. They work in Play: type, filter and press "Show more".

| Screen | Mobile (390px) | Desktop |
|---|---|---|
| Start, before searching | `project/Discover.dc.html` | `project/Desktop-Discover.dc.html` |
| Results, with "Show more" | `project/Discover-Results.dc.html` | `project/Desktop-Discover-Results.dc.html` |
| Results with a filter on | `project/Discover-Filtered.dc.html` | same layout as desktop results |
| No matches | `project/Discover-Empty.dc.html` | same content, at the desktop sizes |

The mockups use hex colors inline; build with the design system's tokens as usual. Their recipes are sample data, and they load 5 or 8 results at a time only to keep the frames short.

**Don't build the screens titled "Later",** except the two for [people search](#people-search). See [Later](#later).

## Scope

Build:
- the Discover page and its place in the navigation
- search as you type, "Show more", and filters that run in the browser
- the start, loading, no-match and error states
- coming back to a search from a recipe

Build the public/private control on the recipe form first, or ship them together: see [recipe-visibility.md](recipe-visibility.md). Without it, people can't keep their recipes out of this search.

The library's own search (`/recipes`) doesn't change. It still searches only the user's recipes, in the browser.

## Wiring up the API

| Call | Body | Success | Errors |
|---|---|---|---|
| `POST /api/v1/recipes/search` | `{ searchTerm, page, pageSize }` | 200, one page of recipe cards | 400, 401, 429 |

It can also fail with 0 (offline) or 500. The call goes through `authInterceptor` as normal: the token lets the API leave out the user's own recipes, and an expired one is refreshed and retried.

- Add the types to `recipes/recipe.ts`: a `RecipeCard` (`id`, `author`, `title`, `description`, `tags`, `timeEstimateMinutes`) and the page of results around it. There are no dates to convert.
- Add a `search(searchTerm, page)` method to `RecipesService`. Send `pageSize: 20`.
- `searchTerm` is trimmed and at most 100 characters. Set `maxlength="100"` on the input.

The API does the matching: title, tags and description, best match first, allowing small typos and unfinished words. It only returns public recipes. Don't match, sort or check privacy again in the app.

## Navigation

- **Route:** `/discover`, titled "Discover · crumbtrail", inside the app shell. It has no guard, so guests can use it. Code goes in `src/app/discover/`.
- **Guests:** the login page links here ("Just browsing? Discover recipes as a guest"). `/recipes/:id` is open to them too, so they can read what they find; the API only gives them public recipes. Instead of the tab bar and nav pills, the shell shows them a top bar at every width, with the wordmark (to Discover) and "Log in". On a recipe, the plain back link says "Discover" rather than "My recipes". "Add the recipe" on the no-match state leads to the login screen. There are no mockups for the guest view.
- **Mobile tab bar:** a fifth tab with a compass icon, between Recipes and New recipe, with `aria-label="Discover"`. Copy the icon from the mockup.
- **Desktop top bar:** a "Discover" pill between "My recipes" and "Journal".
- Login still lands on the library.

## The page

One page with one search box. **Keep the same `<input>` element in every state**; only the content around it changes, or the user loses focus while typing.

| State | When | What shows |
|---|---|---|
| Start | fewer than 2 letters | The tall header ("What are you craving?") and the prompt "Start typing to see recipes." |
| Loading | first search, nothing on screen yet | Skeleton cards (`ct-skeleton`), as in the library. Not in the mockups |
| Results | at least one match | The short header, filters, heading, results and "Show more" |
| No matches | `totalRecords` is 0 | "No crumbs lead there yet." and an "Add the recipe" link to `/recipes/new` |
| Error | the search failed | `errorMessage()` with `retryAfter()`, in a `ct-alert`. Not in the mockups |

In every state but Start, the visible `<h1>` is gone, so keep a `ct-sr-only` one that says "Discover".

### Searching

- **Start at 2 letters,** counted after trimming. The API accepts 1, but its index only matches unfinished words from 2 letters, so one letter would usually show "no matches".
- **Wait 250 ms after the last keystroke** before calling the API. The limit is 120 searches a minute per IP.
- **Drop outdated responses.** A new search term cancels any request still running, including a "Show more", so a slow response can't replace newer results.
- An error must not end the stream: the next keystroke searches again.
- While a new search runs, leave the current results on screen instead of flashing skeletons.
- A new term starts again at page 1. The filters stay on.
- The clear button (`aria-label="Clear search"`) empties the box, turns the filters off, returns to Start straight away and puts focus back in the input. Deleting down to fewer than 2 letters does the same, except that the letter stays.

### Results

- **Heading:** "9 recipes for “miso”", using `totalRecords`, not the number loaded. Use `plural()`.
- **Mobile:** rows, with the time next to the username. **Desktop:** cards, with the time on the tile. Use one set of markup and switch it at the 768px breakpoint.
- The tile color comes from `tileClass(id)` and the time from `formatMinutes()`. Leave the time out when it's null.
- Show the first 2 tags, as the library does, with a hidden `#`. The description comes back too, but isn't shown.
- Each result links to `/recipes/:id` (see [below](#opening-a-recipe-and-coming-back)), which already hides the author's controls from everyone else.

### Show more

- Shows while `page * pageSize < totalRecords`. Don't use the number of recipes received: a page can come back short when an author was deactivated moments ago.
- It loads the next page and adds it to the end. Skip any recipe whose `id` is already in the list, since results can shift between requests.
- While loading, it's disabled and says "Loading…". If it fails, keep the results, show the error in a `ct-alert` above the button, and let the user try again.
- When the last page loads and the button goes away, move focus to the first new result, or to the heading if the filters hide all the new ones.

### Filters

The API has no filters yet, so they run in the browser **on the results loaded so far**. The page has to be honest about that.

- **Time:** "30m or less" and "1h or less", one at a time. Recipes without a time don't fit either.
- **Tags:** taken from the loaded results, most used first, up to 6 as in the library, and one at a time. The tag that's on always keeps its chip, even if the new results don't have it.
- Time and tag combine. Pressing a chip again turns it off. They're `ct-filter` buttons with `aria-pressed`.
- On mobile the chips scroll sideways in one row; on desktop they wrap.
- Filtering never calls the API. "Show more" still works with filters on, and may turn up more that fit.

The line under the heading, in an `aria-live="polite"` element:

| Filters | More to load | Line |
|---|---|---|
| off | yes | Showing the first 20 |
| off | no | (nothing) |
| on | yes | 2 of the first 20 fit your filters |
| on | no | 3 of 9 fit your filters |
| on, none fit | yes | None of the first 20 fit your filters. Show more, or turn one off. |
| on, none fit | no | None of these fit your filters. Turn one off to see more. |

Use "fits" when exactly one does. "No matches" is only for a search that found nothing, never for filters that hide everything.

## Opening a recipe and coming back

The mockups don't show either part.

### The search is kept in the URL

- The address is `/discover?q=miso` while searching and `/discover` on the start screen.
- **Update it with Angular's `Location.replaceState`, not `router.navigate`.** The app uses `withViewTransitions()`, so a router navigation would cross-fade the page on every keystroke. Replacing the entry also keeps each letter out of the browser history. Update it when a search is sent, not on every key.
- When the page opens with a `q` of 2 letters or more, fill in the box and search right away, without the 250 ms wait. `withComponentInputBinding()` can supply `q` as an input.
- Coming back runs the search again. Filters and extra pages start over.

### Going back from a recipe

The recipe page's back link always says "My recipes" today, and "My recipes" is highlighted on every recipe. This is how it should work now that recipes can also be opened from Discover.

- Links pass where they came from in the router's navigation state: `[state]="{ from: 'Discover' }"` on the `routerLink`. It isn't in the recipe's URL, so a copied link stays clean.
- **When `from` is there,** the back control is a button with that label, and it calls `Location.back()`. Going back in the history, rather than linking forward, returns to the same search and doesn't pile up extra history entries.
- **When it isn't,** for example from the library or a shared link, there may be nothing to go back to, so keep the plain "My recipes" link.
- **Highlighted tab:** a recipe opened with `from` highlights Discover instead of "My recipes" (`recipesCurrent()` in `shell.ts`), with `aria-current="true"`, as "My recipes" does inside a recipe.
- On "We couldn't find that recipe.", the button uses the same rule.

## People search

A Recipes / People switch by the search box. People finds others by name or username, and each result opens their [public profile](public-profile.md).

- **Mockups:** `project/Discover-People.dc.html` and `project/Desktop-Discover-People.dc.html` (their titles may still say "Later"). They only draw the results. The rest of this section covers what they leave out.
- **API contract:** `POST /api/v1/users/search` in [api/endpoints/users.txt](api/endpoints/users.txt). Same body, paging, errors and rate limit as recipe search. The signed-in user is left out of the results. Call it from `UsersService`, with `pageSize: 20`.

### The switch

- Two buttons with `aria-pressed`, in a group labelled "What to search". On screen in every state, recipes included: under the box on mobile, beside it on desktop.
- Each kind keeps its own search. Switching to one for the first time shows an empty box; switching back brings back its text (and the recipe filters) and searches again right away, without the 250 ms wait. The clear button only clears the kind that's showing.
- Switching cancels any request still running, and never shows one kind's results under the other.
- Only the kind that's showing is in the URL, so opening a result and coming back restores that one. The other starts empty again.
- The `<input>` stays the same element. Its label becomes "Search people" and its placeholder "Name or @username".
- **URL:** `/discover?q=mina&in=people`. `in=people` stays when the box is empty, and is left out for recipes. Any other value means recipes. It's updated with `Location.replaceState`, like `q`.
- The clear button empties the box but stays on People.

### States

Everything under [Searching](#searching) applies. A leading "@" doesn't count toward the 2 letters, so "@m" is still too short.

| State | When | What shows |
|---|---|---|
| Start | fewer than 2 letters | The short header, as in the mockup, and "Search by name or @username to find someone's recipes." |
| Loading | first search, nothing on screen yet | Skeleton cards |
| Results | at least one match | "3 people" ("1 person"), using `totalRecords`, then the cards and "Show more" |
| No matches | `totalRecords` is 0 | "No crumbs lead there yet." and "Nobody matches “mina”. Check the spelling, or try their @username." No "Add the recipe" |
| Error | the search failed | As for recipes |

- **A card** has the full name, `@username`, and a line with the pronouns (when set) and recipe count: "she/her · 14 recipes". On the right are up to 3 overlapping tiles for `recentRecipes`, with `tileClass(id)` and the first letter of the title. They're decorative, so `aria-hidden`. With no recipes there are no tiles.
- The whole card links to `/users/:id` with `[state]="{ from: 'Discover' }"`.
- There are no filters. While there's more to load, the line under the heading says "Showing the first 20".
- "Show more" works as it does for recipes. Share the code.

## Later

Mocked up on the canvas with "Later" in their titles. Don't build these or leave stubs for them.

| Feature | Mockups | Waiting on |
|---|---|---|
| Ingredient search, with a "uses white miso" label on the card | `Discover-Ingredients`, `Desktop-Discover-Ingredients` | ingredients in the API's search index |
| Suggestions before searching: tags and the newest recipes | `Discover-Suggestions`, `Desktop-Discover-Suggestions` | API support for suggestions |

Until ingredients are indexed, the page's text must only promise dishes and tags. The input's placeholder is "Dish or tag".

## Before testing

Each database needs its search index. In the API repo, `npm run search:sync` creates it (see [api/model/recipe.txt](api/model/recipe.txt)). Without it, every search returns no results rather than an error. New and changed recipes take a few seconds to show up.

To see any results, you need public recipes from **another** account, since your own are left out. Testing "Show more" takes more than 20 that match.

Deploy the API before the frontend, because the page needs the search endpoint.

## Tests

Unit tests (Vitest) for:
- `RecipesService.search`: the URL and body.
- Searching:
  - no call below 2 letters, and one call after a pause in typing
  - an older response never replaces a newer one, and a new term cancels a "Show more"
  - searching still works after an error
  - clearing the box returns to Start and turns the filters off
- Results: the heading uses `totalRecords`; loading, no matches and errors each show the right state.
- "Show more": adds the next page, skips duplicates, goes away on the last page, and keeps the results if it fails.
- Filters: time, tag and both together; recipes with no time; every version of the line under the heading; no API calls.
- Coming back: a search updates the URL without a router navigation; opening `/discover?q=miso` searches straight away.
- The recipe page: the back control and the highlighted tab, with `from` and without it.
- The shell: Discover is current on `/discover`, in both the tab bar and the top bar.
- People search:
  - switching starts with an empty box and cancels the other search; switching back restores the text and filters and searches at once
  - opening `/discover?q=mina&in=people` searches people straight away, and the URL keeps `in=people`
  - "@m" doesn't search and "@mi" does
  - each state, the card's line with and without pronouns, and "Show more"
- Guests: `/discover`, `/recipes/:id` and `/users/:id` open signed out, and every other page in the shell asks for a login.
