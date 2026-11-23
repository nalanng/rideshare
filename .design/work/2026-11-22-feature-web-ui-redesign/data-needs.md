# Data needs

Every field the design shows, and where it comes from (checked against `app/web/src/api.ts`
and the API endpoints in `app/api/RideShare.Api/Endpoints`).

| Shown in the design | Source | Status |
|---|---|---|
| Route (from → to), departure date/time | `Trip.origin`, `destination`, `departureTime` | existing |
| Driver name + initials avatar | `Trip.driverName` (initials computed in the browser) | existing |
| Car, notes | `Trip.carDescription`, `notes` | existing |
| Price per seat / "Free" | `Trip.pricePerSeat` | existing |
| Seats free / total, occupancy bar | `Trip.seatsAvailable`, `seatsTotal` | existing |
| "Your trip" / "Booked" / "Full" | `Trip.isMine`, `bookedByMe`, `seatsAvailable` | existing |
| Booking seats, status, ticket status | `Booking.seats`, `status`, `ticketStatus` | existing |
| Passengers on my trip | `MyTrip.passengers[].name/seats` | existing |
| Signed-in user name + initials | MSAL account (`name` / `username`) | existing |

**Result:** this design works with the existing data. No server-side work is needed.

Note: prices have no currency field. The design shows them with "₺" (the app is used in
Antalya); this is display-only in `format.ts`.
