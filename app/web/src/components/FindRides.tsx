import { useEffect, useState, type FormEvent } from 'react';
import { trackEvent } from '../analytics';
import { api, type Trip } from '../api';
import { dayRange, formatDeparture, formatPrice } from '../format';

export function FindRides({ onBooked }: { onBooked: () => void }) {
  const [origin, setOrigin] = useState('');
  const [destination, setDestination] = useState('');
  const [day, setDay] = useState('');
  const [trips, setTrips] = useState<Trip[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const search = async () => {
    setError(null);
    try {
      setTrips(await api.searchTrips({ origin, destination, ...(day ? dayRange(day) : {}) }));
    } catch (e) {
      setError((e as Error).message);
    }
  };

  useEffect(() => {
    void search();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    trackEvent('search_trips', { has_origin: Boolean(origin), has_destination: Boolean(destination), has_date: Boolean(day) });
    void search();
  };

  return (
    <section>
      <form className="search" onSubmit={onSubmit}>
        <input value={origin} onChange={(e) => setOrigin(e.target.value)} placeholder="From" />
        <input value={destination} onChange={(e) => setDestination(e.target.value)} placeholder="To" />
        <input type="date" value={day} onChange={(e) => setDay(e.target.value)} />
        <button type="submit">Search</button>
      </form>

      {error && <p className="error">{error}</p>}
      {trips === null && !error && <p className="muted">Loading rides… (the database may take a few seconds to wake up)</p>}
      {trips?.length === 0 && <p className="muted">No rides found. Try another date, or offer one yourself.</p>}

      <ul className="cards">
        {trips?.map((trip) => <TripCard key={trip.id} trip={trip} onBooked={onBooked} />)}
      </ul>
    </section>
  );
}

function TripCard({ trip, onBooked }: { trip: Trip; onBooked: () => void }) {
  const [seats, setSeats] = useState(1);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const maxSeats = Math.min(4, trip.seatsAvailable);

  async function book() {
    setBusy(true);
    setError(null);
    try {
      await api.bookSeats(trip.id, seats);
      // Custom GA4 event required by the assignment
      trackEvent('book_seat', { seats, route: `${trip.origin} → ${trip.destination}` });
      onBooked();
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  }

  return (
    <li className="card">
      <div className="route">
        {trip.origin} <span className="arrow">→</span> {trip.destination}
      </div>
      <div className="when">{formatDeparture(trip.departureTime)}</div>
      <div className="meta">
        <span>{trip.driverName}</span>
        {trip.carDescription && <span>{trip.carDescription}</span>}
        <span>{formatPrice(trip.pricePerSeat)}</span>
        <span className={trip.seatsAvailable === 0 ? 'full' : ''}>
          {trip.seatsAvailable}/{trip.seatsTotal} seats free
        </span>
      </div>
      {trip.notes && <p className="notes">{trip.notes}</p>}

      <div className="actions">
        {trip.isMine ? (
          <span className="badge">Your trip</span>
        ) : trip.bookedByMe ? (
          <span className="badge ok">Booked</span>
        ) : trip.seatsAvailable === 0 ? (
          <span className="badge">Full</span>
        ) : (
          <>
            <select value={seats} onChange={(e) => setSeats(Number(e.target.value))} disabled={busy}>
              {Array.from({ length: maxSeats }, (_, i) => i + 1).map((n) => (
                <option key={n} value={n}>
                  {n} seat{n > 1 ? 's' : ''}
                </option>
              ))}
            </select>
            <button onClick={book} disabled={busy}>
              {busy ? 'Booking…' : 'Book'}
            </button>
          </>
        )}
      </div>
      {error && <p className="error">{error}</p>}
    </li>
  );
}
