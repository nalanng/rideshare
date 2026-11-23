# Delivery — RideShare web UI redesign

**Branch:** `feature/web-ui-redesign` (worktree `../rideshare-worktrees/feature-web-ui-redesign`), not committed yet.
**Approved:** layout and components of proposal C + Terracotta palette (2026-11-23, see `decisions.md`).

## Requirements → where they are met
| Requirement | Where |
|---|---|
| Professional UI for every screen and flow | `App.tsx` (header, landing, desktop nav, mobile tab bar), `FindRides.tsx`, `OfferRide.tsx`, `MyBookings.tsx`, `MyTrips.tsx` |
| C layout: big search, vertical route timeline, pill buttons, 48 px controls, 12/16 px radii, H1–caption scale | `styles.css` tokens + `components/ui/Route.tsx` |
| Terracotta palette, AA contrast | `styles.css` `:root` (all pairs measured, see `decisions.md`) |
| Offer a ride uses the full width (user request after the first review) | `OfferRide.tsx`: form + sticky live preview of the passenger card + tips; `Route` accepts a missing date |
| Ticket progress indicator | `components/ui/TicketProgress.tsx` |
| In-app confirmation instead of `window.confirm()` | `components/ui/ConfirmDialog.tsx` (native `<dialog>`), used in My bookings and My trips |
| Empty states that lead to the next step; loading and error states | `components/ui/States.tsx` |
| English UI, behaviour and GA4 events unchanged | `testcases.md` TR-01…TR-13 |
| Tokens centralised, no raw values in components | `styles.css` `:root`; `.design/manifest.json` (46 tokens). Only raw colours left: Microsoft logo squares on the sign-in button |
| Mobile, keyboard focus, reduced motion | breakpoints 960 / 720 px, `:focus-visible`, `prefers-reduced-motion` |

## Server-side work
None (`data-needs.md`): every field comes from the existing endpoints.

## Other changes
- Dependency: `lucide-react` **1.70.0**, pinned exactly (released 2026-11-06; newer releases were less than two weeks old).
- `index.html`: Inter from Google Fonts (no CSP on the Static Web App), description, theme colour, new `public/favicon.svg` (the app had no favicon; the browser logged a 404).
- `format.ts`: 24-hour en-GB dates, prices as "₺25" / "₺12.50"; a price of 0 now shows "Free" like an empty price.
- `.gitignore`: `.design/local.json`, `.design/work/*/evidence/tmp/`.

## Verification
- `npm run build` (TypeScript check + Vite build): passes, 0 errors.
- Local harness pre-test (real components, MSAL/API/GA4 test doubles, Chrome 1280 and 390): **47/47 checks passed** after 3 rounds, and again after the Offer a ride layout change. Round 1 fixed harness assumptions (StrictMode double effects in dev, poll-based mock), round 2 found two CSS selector leaks (icons in "How it works" and avatar initials rendered grey), round 3 clean.
- Evidence: `evidence/desktop-find-a-ride.webp`, `evidence/desktop-my-bookings.webp`, `evidence/mobile-my-bookings.webp` (79 KB total).
- Test cases with pre-test results: `testcases.md`.

## Remaining differences / not verified
- Not verified against the live API, Entra sign-in and Google Cloud (only one environment exists, so the pre-test used test doubles): `testcases.md` §4 TX-01…TX-05.
- The remaining screens (Offer a ride, My trips, dialog, states) were derived from the approved C components; they were not shown as cards before approval.
- The design canvas (https://claude.ai/artifact/AAa7EG6EnpZZbAhEg7Zy8L) still shows the yellow palette.

## Changed files
`.gitignore`, `app/web/index.html`, `app/web/package.json`, `app/web/package-lock.json`, `app/web/public/favicon.svg` (new), `app/web/src/styles.css`, `app/web/src/format.ts`, `app/web/src/App.tsx`, `app/web/src/components/{FindRides,OfferRide,MyBookings,MyTrips}.tsx`, `app/web/src/components/ui/{Avatar,Route,States,ConfirmDialog,TicketProgress}.tsx` (new), `.design/**` (new).
