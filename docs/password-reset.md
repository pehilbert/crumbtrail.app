# Password reset

The "Forgot password?" flow: three steps and a success screen, reached from the login page. Phase 1.

- **API contract:** [api/endpoints/password_reset.txt](api/endpoints/password_reset.txt). The prose there is the contract; this doc covers how the app uses it.
- **Mockups:** the "Butter & Crumb · Password reset" row on [Crumbtrail — Aesthetic Proof of Concepts](https://claude.ai/artifact/KYmJ9fXsZsbyqEZCo9PCxh). Read each screen with the Artifact tool before building it:

| Screen | Mockup file | Route |
|---|---|---|
| Log in (add the link) | `project/Auth-Login.dc.html` | `/login` |
| Step 1: enter email | `project/Reset-Email.dc.html` | `/forgot-password` |
| Step 2: enter code | `project/Reset-Code.dc.html` | `/forgot-password/code` |
| Step 3: new password | `project/Reset-NewPassword.dc.html` | `/forgot-password/new-password` |
| Success | `project/Reset-Success.dc.html` | `/forgot-password/done` |

The mockups are mobile only (390px). On desktop, keep the same centered column as login and register (max 480px). The mockups use hex colors inline; build with the design system's tokens as usual.

## Change to the login page

Add a **"Forgot password?"** link under the password field, right-aligned, as in `Auth-Login.dc.html`. It is a real `<a routerLink="/forgot-password">`, at least `var(--tap-target)` tall, in the link color and bold weight the mockup uses. Nothing else on the login page changes.

## How the flow works

1. **Email:** the user enters their email and taps "Send code". The app calls `request-code` and moves to step 2 on success. The API answers 204 whether or not the email has an account, so the app always moves on.
2. **Code:** the user enters the 6-digit code from the email and taps "Continue". The app calls `present-code` and keeps the returned reset token. "Send a new code" calls `request-code` again with the same email.
3. **New password:** the user enters and confirms a new password and taps "Save new password". The app calls `reset-password` with the reset token.
4. **Success:** "Back to log in" goes to `/login`. The API has ended every session for the account, so the user logs in fresh.

### Routes and state

- All four routes are public and use `signedOutGuard`, like login and register. They sit outside the app shell.
- Put them under one parent route, `forgot-password`, with a `PasswordResetFlow` service in that route's `providers`. It holds the flow's state in signals. Angular keeps a route's providers alive after the route is left, so the route's parent component clears the state when the user leaves the flow. A response that arrives after the user has left a step is ignored. The state is:
  - `email`: set in step 1, shown in step 2 ("We sent a 6-digit code to …") and sent again by "Send a new code" and `present-code`.
  - `resetToken`: set in step 2, used in step 3, then cleared.
  - `done`: set when step 3 succeeds.
  - The resend countdown (see [Rate limits](#rate-limits)), so it carries on if the user goes back and forth between steps.
- **Each step guards on the step before it.** Code needs `email`, new password needs `resetToken`, and done needs `done`; otherwise redirect to `/forgot-password`. Reloading the page mid-flow loses this state and starts over at step 1, which is fine.
- **The reset token stays in memory only,** like the access token: never in `localStorage`, `sessionStorage`, a cookie or the URL. It is **not** an access token: don't give it to `AuthService` or `TokenStore`.
- Keep the email out of the URL too (no query parameters).

### Back buttons

- Step 1's back button and "Remembered it? Log in" go to `/login`.
- Step 2's back button goes to step 1 with the email still filled in.
- **Step 3's back button goes to step 1, not step 2** (this differs from the mockup). The code was spent when it was exchanged for the reset token, so going back to the code screen would only show a code that no longer works. Clear `resetToken` when leaving step 3.
- The same goes for the browser's back button: moving from step 2 to step 3, and from step 3 to success, replaces the history entry.

## Wiring up the API

Add the three calls to a `PasswordResetService` in `core/auth/` (API calls only from services). Request and response types:

```ts
interface RequestCodeRequest { email: string }                   // 204, no body
interface PresentCodeRequest { email: string; code: string }     // code: exactly 6 digits
interface PresentCodeResponse { id: string; resetToken: string }
interface ResetPasswordRequest { password: string }              // 204, no body
```

**All three calls must be marked with the `AUTH_CALL` context token** so `authInterceptor` skips them:
- `reset-password` sends its own `Authorization: Bearer <resetToken>`. The interceptor would otherwise replace it with the access token (or none).
- A 401 from `reset-password` means the reset token is bad. It must not trigger a refresh.

Use `withCredentials: true` on `reset-password`, like the other auth calls, so the browser applies the `Set-Cookie` that clears the refresh cookie.

| Step | Call | Success | Errors |
|---|---|---|---|
| 1 | `POST /api/v1/auth/request-code` `{ email }` | 204: store `email`, go to step 2 | 400: invalid email. 429: see rate limits |
| 2 | `POST /api/v1/auth/present-code` `{ email, code }` | 200: store `resetToken`, go to step 3 | 400: one generic error for every failure. 429 |
| 2 | "Send a new code": `POST /api/v1/auth/request-code` `{ email }` | 204: clear the code input, show a confirmation | 429 |
| 3 | `POST /api/v1/auth/reset-password` `{ password }`, header `Authorization: Bearer <resetToken>` | 204: clear `resetToken`, set `done`, go to success | 400: invalid or same as old password. 401: token expired or spent. 429 |

Any call can also fail with 0 (offline) or 500. `errorMessage()` in `core/api.ts` already covers those.

### Errors and messages

Use `errorMessage()` with per-status overrides, and show the message in the form's `ct-alert`, as login does. Suggested copy (sentence case, friendly and short):

- **Step 2, 400:** "That code didn't work. Check it, or send a new one." The API returns the same 400 for a wrong, expired or used-up code (3 wrong tries spend it) and for an email with no account, on purpose. Don't try to tell these apart.
- **Step 3, 400:** show the API's message (for example the password is too short, or the same as the old one).
- **Step 3, 401:** the reset token lasts 5 minutes and works once. Clear `resetToken` (keep the email, so the user doesn't retype it), go back to step 1 and show "That took a little too long. Let's send you a new code."
- **429:** the response has a `Retry-After` header in seconds. Use it in the message ("Wait 30 seconds, then try again.") when it's there.

### Rate limits

- `request-code`: 1 per 30 seconds per client. After a successful send (step 1 or "Send a new code"), disable "Send a new code" for 30 seconds and show the countdown in its label ("Send a new code in 24s"), so the user doesn't hit the limit.
- `present-code` and `reset-password`: 10 per minute per client. Normal use won't reach this; the 429 message covers it.

## Form details

- **Step 1:** one email field (`type="email"`, `autocomplete="email"`). Trim it; check it's non-empty and email-shaped before sending.
- **Step 2:** the code field is `inputmode="numeric"`, `autocomplete="one-time-code"` (lets phones fill the code from the email or a text) and `maxlength="6"`. Strip anything that isn't a digit as the user types or pastes. Enable "Continue" only at exactly 6 digits. The hint "Not there? Check your spam." stays.
- **Step 3:** "New password" and "Confirm password", both `type="password"` with `autocomplete="new-password"`. Check in the app that the password is 8 to 128 characters (registration's rules, see [api/endpoints/users.txt](api/endpoints/users.txt)) and that the two fields match, before calling the API. Show a mismatch as a field error under "Confirm password". "Same as the old password" can only be checked by the API (400).
- **Step indicator:** "Step 1 of 3" text (shown in caps with CSS, as in the mockup) plus the three bars, which are `aria-hidden`. Move focus to the new screen's heading on each step so screen readers announce it.
- Buttons show a busy label while a call is in flight ("Sending…", "Checking…", "Saving…") and are disabled, as login does.

## Tests

Unit tests (Vitest) for:
- `PasswordResetService`: each call's URL, body, `AUTH_CALL` context, and the `Authorization` header on `reset-password`.
- The flow: each step's guard redirects to step 1 without the state it needs; a 401 in step 3 clears state and returns to step 1; the resend cooldown.
- Login: the "Forgot password?" link goes to `/forgot-password`.
