# Brief — RideShare web UI redesign

**Date:** 2026-11-22 · **Branch:** `feature/web-ui-redesign` · **Repo:** `app/web` (Vite + React 19 + TypeScript, MSAL)

## Request
"Düzgün bir UI yap" — a proper, professional UI for the RideShare web front end, used for the
Cloud Computing term project demo (due 2026-12-13).

## Scope (agreed in chat)
- Visual redesign of **all screens and flows**: landing / sign-in, top bar + navigation,
  Find a ride (search, results, booking), Offer a ride (form), My bookings (ticket status,
  PDF download, cancel, retry), My trips (passengers, cancel).
- Loading, empty and error states are designed for every list screen.
- Flow-level UX improvements included: ticket progress indicator (Booked → Creating
  ticket → Ready / Failed), in-app confirmation dialog instead of `window.confirm()`,
  empty states that point to the next action.
- **Out of scope:** dark mode (can be added later), API / infrastructure changes.
- All existing behaviour and GA4 custom events (`login_click`, `search_trips`,
  `create_trip`, `book_seat`, `download_ticket`, `cancel_booking`) stay as they are.

## Questions and answers
| Question | Answer |
|---|---|
| UI language | English (matches code and README) |
| Extra UX improvements | "UI for all screens and flows" → the three flow improvements above; dark mode left out |

## Process notes
- ai-dev-kit is not set up in this repo (no `.claude/ai-dev-kit.json`): there is no task
  record; this brief is the record. Branch name follows the common `feature/<topic>` form.
- Only one environment exists (the live demo). Visual and interaction checks run locally
  with mocked API data; the real end-to-end test is done by the user on the live site.
- Existing token set: 8 CSS colour variables in `src/styles.css`; ~30 other raw values
  (spacing, radii, font sizes, a few colours) are design debt. The redesign introduces a
  complete token set and removes the raw values.
