# Public and private recipes

A "Who can see it?" control on the recipe form, and a lock icon on private recipes. Phase 1. **Ship it before or together with [Discover](discover.md)**: until then every recipe made in the app is public, and Discover makes those easy to find.

- **API contract:** `visibility` in [api/endpoints/recipes.txt](api/endpoints/recipes.txt) and [api/model/recipe.txt](api/model/recipe.txt). The API already supports it.
- **Mockups:** on [Crumbtrail — Aesthetic Proof of Concepts](https://claude.ai/artifact/KYmJ9fXsZsbyqEZCo9PCxh). Only the control and the lock icons are new in these; where the rest of a mockup differs from the built screen, keep the built screen.

| Screen | Mockup file |
|---|---|
| The control, on the recipe form (works in Play) | `project/New-Recipe.dc.html` |
| Lock on library cards | `project/Cozy-Library.dc.html`, `project/Desktop-Library.dc.html` |
| Lock on the recipe page | `project/Main.dc.html`, `project/Desktop-Recipe.dc.html` |

## The control

It goes on the shared form, so it's on both new and edit. Put it after "How long does it take?" and before Ingredients, so people pass it before either Save button.

| Option | Icon | Text | Line below when it's chosen |
|---|---|---|---|
| Public | globe | Anyone can find it in Discover. | Its journal notes will be public too. |
| Private | lock | Only you can see it. | Its journal notes stay private too. |

- **New recipes start as Public**, the API's default. Editing starts from the recipe's current value.
- Two cards side by side, each a `<label>` around a real `<input type="radio">`, so the whole card is tappable and the arrow keys work. Group them in a `<fieldset>` with a `ct-sr-only` legend, like the time field.
- Chosen: `--butter` background with a `--cocoa` border. Not chosen: `--paper` with a `--line` border. The radio uses `accent-color: var(--tomato)`.
- The line below is `aria-live="polite"`. It matters because `GET /recipes/{id}` returns a public recipe's journal entries to anyone.

If Discover isn't live when this ships, use "Anyone can see it." for Public until it is.

## The lock icon

Private recipes show a small lock. Public ones show nothing. Only the author can ever see it, since nobody else can open a private recipe.

- **Library cards:** in the bottom right corner of the tile, level with the time, in a `--cream-100` circle: 24px on mobile and 30px on desktop. It stays on the right when there's no time.
- **Recipe page:** at the end of the byline, after the dates: "by @samcooks · posted Oct 12 · [lock]".
- Use the same lock as the control. The SVG is `aria-hidden`, with "Private" beside it as `ct-sr-only` text.
- It isn't a button. The setting is changed on the edit form.
- The profile's "Recently saved" cards and the journal's recipe picker don't get one.

## Wiring it up

- **`recipes/recipe.ts`:** add `RecipeVisibility = 'Public' | 'Private'`, and a `visibility` field on `RecipeBase` and `RecipeInput`. The API always returns it, including for recipes made before it existed.
- **`recipe-form.ts`:** add a `visibility` control to `form`, defaulting to `'Public'`. Set it in `fill()` and return it from `value()`. `saveChanges()` compares fields by name, so it then sends `visibility` only when it changed.
- **Library and recipe page:** show the lock when `visibility` is `'Private'`. `GET /recipes/me` and `GET /recipes/{id}` both return it.
- Other people never need handling. The API leaves private recipes out of search and answers 404 to everyone but the author, which the recipe page already shows as "We couldn't find that recipe."

## Tests

Unit tests (Vitest):
- A new recipe is sent as Public by default, and as Private when that's chosen.
- Editing shows the recipe's current setting.
- Changing only this sends `{ visibility }` and nothing else; leaving it alone doesn't send it.
- The line below matches the choice.
- The library and the recipe page show the lock on private recipes only.
