# Public profiles (later)

> **Don't build this yet.** It's planned to go with user search, after recipe search ships. Until then, the author's name on a recipe stays plain text. This is the design so far, kept for when that work starts.

A page at `/users/:id` showing someone and the recipes they've shared, reached from the author's name on a recipe. Phase 1.

It also needs a way to list one user's public recipes, which the API doesn't have yet (see [below](#needed-from-the-api)).

- **Mockups:** the "Later · Public profile" row on [Crumbtrail — Aesthetic Proof of Concepts](https://claude.ai/artifact/KYmJ9fXsZsbyqEZCo9PCxh). Read each screen with the Artifact tool before building it.

| Screen | Mockup file |
|---|---|
| Profile, mobile | `project/Public-Profile.dc.html` |
| Nothing shared yet, mobile | `project/Public-Profile-Empty.dc.html` |
| Profile, desktop | `project/Desktop-Public-Profile.dc.html` |
| The author link, on the recipe page | not drawn; see [below](#the-author-link) |

The mockups load 6 or 8 recipes at a time only to keep the frames short.

## Needed from the API

**The profile itself is ready:** `GET /api/v1/users/{id}` returns it without auth ([api/endpoints/users.txt](api/endpoints/users.txt)).

**The recipes need a new endpoint.** This is a proposal, not a contract. Check `api/endpoints/` for the real one before building.

`GET /api/v1/users/{id}/recipes?page=1&pageSize=20`

- Returns the same page of recipe cards as `POST /recipes/search`, including `totalRecords`.
- Only public, non-archived recipes, newest first. That goes for the user's own ID too, so the page always shows what others see.
- No auth needed. 400 for a bad ID or page, and 404 if the user doesn't exist or is deactivated, as for the profile.

Search can't stand in for it: it needs a search term, doesn't match authors, and leaves out the user's own recipes.

## The author link

On the recipe page, `@username` in the byline becomes a link.

- **Someone else's recipe:** links to `/users/<author id>`.
- **The user's own recipe:** links to `/profile`, which has their account settings.
- Bold, `--tomato` and underlined, so it doesn't rely on color alone. Pad it up and down, with matching negative margins, to a 44px tap target without changing the line's height.
- Only the recipe page gets the link. On Discover's results the whole card is already a link to the recipe, so the username there stays plain text.

## The page

- **Route:** `/users/:id`, titled "Profile · crumbtrail", inside the app shell. Code goes in `src/app/profile/public-profile/`. It uses the ID because the API can't look users up by username.
- **Navigation:** Discover is highlighted, with `aria-current="true"`.
- **Header:** name, `@username`, and pronouns when set. The API also returns `emailVerified`. Don't show it: on someone else's profile it could look like an endorsement.
- **Two facts:** the number of recipes shared (`totalRecords`; "recipe shared" when it's 1), and the month they joined, formatted as on the user's own profile. Move that formatting to where both can use it.
- **Recipes:** headed "Mina's recipes". Cards have the time and the first 2 tags, but no username, since they're all by the same person. A two-column grid on mobile, and the library's card grid on desktop.
- **Show more** works as it does on Discover: see [discover.md](discover.md#show-more). Share the code.
- Opening the user's own `/users/<id>` shows the same page as for anyone else. There's no redirect to `/profile`.

| State | When | What shows |
|---|---|---|
| Loading | waiting for the profile | Skeletons (`ct-skeleton`), as on the recipe page |
| Nothing shared | `totalRecords` is 0 | "Nothing shared yet." and "When Noor shares a recipe, it'll show up here." |
| Not found | 404 or 400 for the profile | "We couldn't find that person." and "They may have left crumbtrail, or the link is off.", with a "Go to Discover" button. Same layout as the recipe page's "We couldn't find that recipe." |
| Error | anything else for the profile | "This profile didn't load. Try again in a bit." |
| Recipes failed | only the recipes failed | The header stays, the count shows "–", and the list says "These recipes didn't load. Try again in a bit." |

Load the profile and the recipes at the same time.

### Going back

The back button is labelled "Back" and works like the recipe page's, as described in [discover.md](discover.md#going-back-from-a-recipe). With no `from`, it's a plain "Discover" link. Links to a recipe from here pass `{ from: '@minaeats' }`, and the author link passes `{ from: 'Recipe' }`.

## Wiring it up

- **`core/users/`:** add a `PublicProfileDto` and its date conversion, and `UsersService.get(id)`.
- **`RecipesService`:** add a method for the new endpoint. It returns the same type as `search()`.

## Not included

Following people, bios, locations and profile pictures are later Phase 1 features. Don't leave space or stubs for them.

## Tests

Unit tests (Vitest) for:
- The service calls: URLs, paging and the date conversion.
- The page: every state in the table, including the recipes failing on their own; pronouns set and not set; "1 recipe shared"; "Show more".
- The author link: `/users/<id>` on someone else's recipe and `/profile` on the user's own.
- Discover is highlighted on `/users/:id`.
