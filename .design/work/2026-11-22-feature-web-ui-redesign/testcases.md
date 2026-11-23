# Test Case: RideShare web UI redesign (C layout + Terracotta)
Date: 2026-11-23 · Source: approved cards `cards/alt-c-antalya-yellow.html` (layout) + `cards/palettes.html` (Terracotta), impact report `impact.md`
Environment of the pre-test: local harness (real React components; MSAL, API and GA4 replaced by test doubles that record calls and events), Chrome, 1280×900 and 390×844. The real end-to-end run happens on the live site (section 4).
Accounts for the live test: driver `nalangelir@outlook.com`, passenger `passenger@nalangeliroutlook.onmicrosoft.com` (Default Directory).

## 1. Acceptance scenarios
| No | Scenario | Path and steps | Expected | Pre-test |
|---|---|---|---|---|
| TC-01 | Landing | Open the site signed out | Hero "Share the ride to campus.", terracotta "Sign in with Microsoft", "How it works" with three white icons in terracotta circles | PASSED |
| TC-02 | Navigation (desktop) | Signed in, 1280 px → click each item in the top bar | Active item is a terracotta pill with white text; page title changes | PASSED |
| TC-03 | Navigation (mobile) | Signed in, 390 px → bottom tab bar → Bookings | Tab bar fixed at the bottom; active tab has a terracotta pill; "My bookings" opens | PASSED |
| TC-04 | Trip card states | Find a ride → result list | Bookable card: seat selector + Book; own trip: highlighted card + "Your trip"; booked: green "Booked"; full: muted card + "Full" | PASSED |
| TC-05 | Ticket progress | My bookings → a booking created seconds ago | Steps: Seat booked ✓ → Creating your ticket… (spinner) → Ready to download; turns all green with "Download ticket" without reloading | PASSED |
| TC-06 | Failed ticket | My bookings → booking whose ticket failed | Red "Ticket could not be created" step + "Try the ticket again" button | PASSED |
| TC-07 | Confirmation dialog | My bookings → Cancel booking | Modal with route and seat count; focus on "Keep booking"; "Cancel booking" in red | PASSED |
| TC-08 | My trips | My trips | Seat meter, passengers with initials and seat counts, "Open" / "Completed" / "Cancelled" chips | PASSED |
| TC-09 | Offer form | Offer a ride | Form on the left (Route, When and how many, Details, price hint, "Publish ride"); on the right a live preview card that updates while typing (route, time, price, car, notes, free seats) and four tips; below 960 px the preview moves under the form | PASSED |
| TC-10 | Empty states | Account with no trips/bookings → each list | Icon, title, text and a button to the next step | PASSED |
| TC-11 | Error state | API unavailable → Find a ride | Red notice with the API message and "Try again" | PASSED |
| TC-12 | Loading state | Slow API → Find a ride | Placeholder cards + "Loading rides… the database may take a few seconds to wake up." | PASSED |

## 2. Regression scenarios (impact report)
| No | Scenario | Path and steps | Expected (unchanged behaviour) | Pre-test |
|---|---|---|---|---|
| TR-01 | Sign-in | Landing → Sign in with Microsoft | `login_click` GA event, MSAL redirect | PASSED |
| TR-02 | Initial search + filters | Find a ride → type "Lara" in Leaving from → Search | Search on page load; request carries origin "Lara"; GA `search_trips` {has_origin: true, has_destination: false, has_date: false} | PASSED |
| TR-03 | Seat limit | Find a ride → bookable trip with 2 free seats | Selector offers 1–2 seats (min(4, free)) | PASSED |
| TR-04 | Booking | Choose 2 seats → Book | Booking request (trip, 2 seats); GA `book_seat` {seats: 2, route}; switches to My bookings | PASSED |
| TR-05 | Offer validation | Offer a ride → Publish ride with empty fields | Browser validation stops the request | PASSED |
| TR-06 | Offer submit | Fill From/To/Seats → Publish ride | Departure sent as UTC ISO, price null when empty; GA `create_trip` {seats, paid: false}; switches to My trips | PASSED |
| TR-07 | Ticket polling | My bookings with a pending ticket | Reloads every 3 s until the ticket is ready, then stops | PASSED |
| TR-08 | Download | Ready ticket → Download ticket | Signed URL requested for that booking, GA `download_ticket`, browser opens the URL | PASSED |
| TR-09 | Retry | Failed ticket → Try the ticket again | Retry request for that booking | PASSED |
| TR-10 | Cancel booking only after confirmation | Cancel booking → Keep booking; again → Escape; again → Cancel booking | No request and no GA event for Keep/Escape; exactly one cancel request and one `cancel_booking` event on confirm | PASSED |
| TR-11 | Cancel / past rules | My bookings → cancelled and past bookings | Cancelled: chip only, no buttons. Past: no cancel, download still available | PASSED |
| TR-12 | Cancel trip | My trips → Cancel trip → confirm | Cancel request for that trip; dialog text depends on passengers | PASSED |
| TR-13 | Past / cancelled trips | My trips | Past → "Completed", cancelled → "Cancelled", no cancel button | PASSED |

## 3. Edge cases
| No | Scenario | Path and steps | Expected | Pre-test |
|---|---|---|---|---|
| TE-01 | No horizontal scroll on phones | Every screen at 390 px | Page width never exceeds the viewport | PASSED |
| TE-02 | Last card above the tab bar | 390 px → scroll Find a ride to the bottom | Last card ends above the fixed tab bar | PASSED |
| TE-03 | Long place names | Card with "Campus sports hall" at 390 px | Wraps inside the card, price stays visible | PASSED |
| TE-04 | Decimal price | Trip priced 12.5 | Shown as "₺12.50"; price 0 or empty shows "Free" | PASSED |
| TE-05 | Console | All screens and flows | No console errors (favicon 404 found and fixed during the pre-test) | PASSED |
| TE-06 | Reduced motion | OS "reduce motion" on | Spinner and skeleton stop animating (CSS `prefers-reduced-motion`) | NOT TESTED |

## 4. Not tested — tester focus list
| No | Scenario | Why | What the tester should do |
|---|---|---|---|
| TX-01 | Real sign-in, API and ticket on Google Cloud | Only the live environment exists; the pre-test used test doubles | On the live site: driver publishes a ride, passenger (private window) books it, waits for "Ready", downloads the PDF |
| TX-02 | GA4 events reach Google Analytics | Pre-test recorded events locally | GA4 → Reports → Realtime while doing TX-01: `search_trips`, `create_trip`, `book_seat`, `download_ticket`, `cancel_booking` |
| TX-03 | Safari / iOS | Only Chrome was available | Open the site on an iPhone: tab bar above the home indicator, date pickers usable |
| TX-04 | Reduced motion (TE-06) | Not emulated in the harness | macOS Settings → Accessibility → Reduce motion → My bookings with a pending ticket: no spinning |
| TX-05 | Screen reader | No screen reader in the pre-test | VoiceOver: tab bar and top bar announce the current page; ticket progress changes are announced |
