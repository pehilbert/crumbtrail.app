# Email verification

The page that verification links open, plus a "Verify email" button and an "email verified" tag on the profile. Phase 1.

- **API contract:** `docs/endpoints/email_verification.txt` in crumbtrail.api. The prose there is the contract; this doc covers how the app uses it. Copy it to `api/endpoints/` with the other changed API docs before starting (see [README.md](README.md#api-api)).
- **Mockups:** the "Butter & Crumb · Email verification" row on [Crumbtrail — Aesthetic Proof of Concepts](https://claude.ai/artifact/KYmJ9fXsZsbyqEZCo9PCxh). Read each screen with the Artifact tool before building it:

| Screen | Mockup file | Where |
|---|---|---|
| Checking the link | `project/Verify-Loading.dc.html` | `/verify` |
| Verified | `project/Verify-Success.dc.html` | `/verify` |
| Invalid or expired link | `project/Verify-Invalid.dc.html` | `/verify` |
| Something went wrong | `project/Verify-Error.dc.html` | `/verify` |
| Not verified (the button works in Play) | `project/Profile-Unverified.dc.html` | `/profile` |
| Email sent | `project/Profile-EmailSent.dc.html` | `/profile` |
| Verified | `project/Profile-Verified.dc.html` | `/profile` |

The mockups are mobile only (390px). On desktop, the verification page uses the same centered column as login and password reset (max 480px), and the profile keeps its current layout. The mockups use hex colors inline; build with the design system's tokens as usual.

## How it works

1. Registration emails the user a link. They can ask for another from their profile.
2. The link opens `/verify#token=<JWT>`. The page sends the token to the API and shows the result.
3. The profile shows the "email verified" tag instead of the button.

Links last 24 hours and can be used more than once. Unverified users aren't restricted in any way.

## Wiring up the API

Add an `EmailVerificationService` in `core/auth/`, modeled on `PasswordResetService`:

| Call | Body | Success | Errors |
|---|---|---|---|
| `POST /api/v1/auth/verify-email`, header `Authorization: Bearer <token from the link>` | none | 204 | 401: invalid or expired. 429 |
| `POST /api/v1/auth/request-email-verification` | `{ email }` | 204, whether or not an email was sent | 400: invalid email. 429 |

Any call can also fail with 0 (offline) or 500.

**Mark both calls with the `AUTH_CALL` context token.** For `verify-email` this is essential: the interceptor would otherwise replace the link's token with the access token, and treat a 401 as an expired session.

In `core/users/`:
- Add `emailVerified: boolean` to `PublicProfile`. `PrivateProfile`, its DTO and `toPrivateProfile` pick it up. Add it to the user fixtures in the specs too.
- Add a call for `GET /users/me` to `UsersService`, through the interceptor as normal. It's for refreshing the cached user (below).

### Refreshing the cached user

`AuthService` keeps the user it loaded at sign-in, so `emailVerified` goes stale. The link usually opens in a new tab, which leaves the original tab out of date. Fetch `/users/me` and pass it to `AuthService.setUser()`:
- after `verify-email` succeeds, if the user is signed in
- when the profile page opens, showing the cached user in the meantime

If this fetch fails, ignore it and keep the cached user. It must never turn a successful verification into an error.

## The verification page

- **Route:** `/verify`, titled "Verify email · crumbtrail", outside the app shell, with **no guard**. The link has to work on a device where the user is signed out, and `signedOutGuard` would send signed-in users away before the link was checked.
- **Token:** read it from the URL fragment, then remove it from the address bar straight away with Angular's `Location.replaceState`. Keep it in memory only: never in storage or a query parameter, and never give it to `AuthService` or `TokenStore`.
- **No token:** show the invalid state without calling the API. One exception: if the signed-in user is already verified, show success, so that reloading the page after verifying doesn't show an error. Wait for `AuthService.ready` before checking.
- Send the request once, as soon as the page opens.

| State | When | Heading | Text |
|---|---|---|---|
| Checking | the call is in flight | Checking your link… | Hang tight, this only takes a second. |
| Success | 204 | Your email is verified | Thanks for confirming it. Now, what are we making? |
| Invalid | 401, or no token | This link is invalid or expired | You can send yourself a new one from your profile. |
| Error | anything else (0, 429, 500) | Something went wrong | We couldn’t verify your email just now. Please try again later. |

- **Success** has a "Take me home" button to `HOME_URL`. In the **invalid** state, "your profile" links to `/profile`. If the user is signed out, `signedInGuard` sends both through login and then on to the right page. The **error** state has no link.
- **Spinner:** the ring of crumbs turns around the cookie, once every 1.4 seconds. Stop it under `prefers-reduced-motion: reduce`; the text still says what's happening.
- **Accessibility:** the art is `aria-hidden`. The checking text is in a `role="status"` element. When the result arrives, move focus to its heading with the `appFocusOnShow` directive from password reset. Move that directive to `ui/`, since two features now use it.

## The profile

### Verified tag

Shown on the user's own profile and on [public profiles](public-profile.md) (`ct-verified-tag` in `ui/`).

When `emailVerified` is true, show a pill after the pronouns: a check icon and "email verified", on `--tile-sage`, the same size as the pronouns pill. The icon is `aria-hidden`. Show nothing in its place when the user isn't verified. The row already wraps, for long usernames.

It says "email verified" rather than "verified" because it only means the user controls that address, not that anyone checked who they are.

### Verify button

When `emailVerified` is false, show a "Verify email" button next to "Edit profile" (`ct-btn ct-btn--soft ct-btn--sm`). It calls `request-email-verification` with the user's own email.

| State | Button | Below the buttons |
|---|---|---|
| Not sent | Verify email | |
| Sending | Sending… (disabled) | |
| Sent, first 30 seconds | Send again in 28s (disabled, counting down) | Check sam@example.com for your link. Not there? Check your spam. |
| Sent, after that | Send again | the same line |
| Failed | the label it had before | the error, in a `ct-alert` (not in the mockups) |

- **Don't say "We sent a link".** The API answers 204 even when it skips the email: it sends each user at most 1 every 30 seconds and 10 a day, and the one sent at registration counts. "Check … for your link" is true either way.
- Put the line in a `role="status"` element so screen readers announce it.
- For errors, use `errorMessage()` with `retryAfter()`, as password reset does. Move `retry-after.ts` out of `forgot-password/` so both can use it.
- Count down from the clock, as `PasswordResetFlow` does, because browsers slow timers in background tabs. Stop the timer when the page is left. The countdown can start over when the user comes back.

## Deploying

The API won't start without two new environment variables, `EMAIL_VERIFICATION_URL` and `EMAIL_VERIFICATION_TOKEN_SECRET`. On Vercel, set them for production and preview separately: each `EMAIL_VERIFICATION_URL` is that environment's frontend address plus `/verify`.

Deploy the frontend no later than the API. Until `/verify` exists, links in emails land on the library or login page and verify nothing.

## Tests

Unit tests (Vitest) for:
- `EmailVerificationService`: each call's URL, body and `AUTH_CALL` context, and the `Authorization` header on `verify-email`.
- The verification page:
  - 204, 401, 429, 500 and offline each show the right state
  - the token is removed from the address bar
  - with no token, it makes no API call and shows the invalid state, or success if the signed-in user is already verified
  - success refreshes the cached user when signed in, still shows success if that refresh fails, and skips it when signed out
- The `/verify` route opens both signed in and signed out.
- The profile: the tag shows only when verified and the button only when not; sending, the countdown, sending again, and a failed send; the user is refreshed when the page opens.
