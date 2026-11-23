# Impact analysis

## Affected areas
| File | Change |
|---|---|
| `app/web/src/styles.css` | Rewritten: full token set (colour, space, radius, type, shadow) + component classes |
| `app/web/src/App.tsx` | New top bar (brand, user menu), navigation, landing page |
| `app/web/src/components/FindRides.tsx` | Search panel, trip card layout, loading/empty/error states |
| `app/web/src/components/OfferRide.tsx` | Form layout (sections, hints), error/submitting states |
| `app/web/src/components/MyBookings.tsx` | Ticket progress indicator, actions, confirm dialog |
| `app/web/src/components/MyTrips.tsx` | Seat occupancy, passenger list, confirm dialog |
| `app/web/src/format.ts` | Display helpers only (date parts for the time block, price label) |
| new `app/web/src/components/ui/*` | Small shared pieces: `ConfirmDialog`, `EmptyState`, `TicketProgress`, `Avatar` |
| `app/web/index.html` | Title / meta only |

## Behaviour that must stay exactly the same (regression list)
1. Sign-in with MSAL redirect; `login_click` event; sign-out.
2. Initial search on load; filters origin / destination / day; `search_trips` event with the same parameters.
3. Booking: seat selector (max = min(4, free seats)); "Your trip" / "Booked" / "Full" states; `book_seat` event; switch to My bookings after booking.
4. Offer a ride: same validation (required, min/max length, 1–8 seats, price ≥ 0 step 0.5), local time → UTC; `create_trip` event; switch to My trips after publishing.
5. My bookings: polling every 3 s while a ticket is `Pending`; download via signed URL (`download_ticket` event); retry on `Failed`; cancel only for future, non-cancelled bookings (`cancel_booking` event).
6. My trips: occupancy, passenger chips, cancel only for future open trips; past → "Completed".
7. `redirect.html` / `redirect.ts` (MSAL popup/redirect bridge) untouched.

## Risks
- Replacing `window.confirm()` with a dialog changes *when* `cancel_booking` fires; it must still fire only after the user confirms.
- Mobile layout (390 px): search fields and card actions must stack without horizontal scroll.

## Backend / API
None. Every value shown in the design comes from the existing endpoints (`Trip`, `MyTrip`, `Booking` types in `src/api.ts`). Details: `data-needs.md`.

## Reuse
`api.ts`, `auth.ts`, `analytics.ts`, `config.ts`, `redirect.ts`, `main.tsx` stay untouched.
