import { Calendar, Check, MapPin, MessageCircle, Search } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { trackEvent } from '../analytics';
import { api, type Trip } from '../api';
import { dayRange, formatPrice, plural } from '../format';
import { Avatar } from './ui/Avatar';
import { Route } from './ui/Route';
import { EmptyState, ErrorNotice, LoadingCards } from './ui/States';

export function FindRides({ onBooked, onOffer }: { onBooked: () => void; onOffer: () => void }) {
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
    <section aria-labelledby="find-title">
      <h1 id="find-title" className="page-title">
        Where are you going?
      </h1>
      <p className="page-lead">Rides offered by other students, soonest first.</p>

      <form className="search-panel" onSubmit={onSubmit} role="search">
        <label className="field">
          <span className="field-label">Leaving from</span>
          <span className="input-wrap">
            <MapPin size={18} aria-hidden="true" />
            <input value={origin} onChange={(e) => setOrigin(e.target.value)} placeholder="Any place" />
          </span>
        </label>
        <label className="field">
          <span className="field-label">Going to</span>
          <span className="input-wrap">
            <MapPin size={18} aria-hidden="true" />
            <input value={destination} onChange={(e) => setDestination(e.target.value)} placeholder="Any place" />
          </span>
        </label>
        <label className="field">
          <span className="field-label">Date</span>
          <span className="input-wrap">
            <Calendar size={18} aria-hidden="true" />
            <input type="date" value={day} onChange={(e) => setDay(e.target.value)} />
          </span>
        </label>
        <button type="submit" className="btn btn-primary">
          <Search size={18} aria-hidden="true" />
          Search
        </button>
      </form>

      {error && <ErrorNotice message={error} onRetry={() => void search()} />}
      {trips === null && !error && <LoadingCards label="Loading rides… the database may take a few seconds to wake up." />}
      {trips?.length === 0 && (
        <EmptyState
          icon={Search}
          title="No rides found"
          text="Try another place or date, or offer a ride yourself."
          action={{ label: 'Offer a ride', onClick: onOffer }}
        />
      )}

      {trips && trips.length > 0 && (
        <>
          <div className="results-head">
            <h2>{plural(trips.length, 'ride')}</h2>
            <span>Soonest first</span>
          </div>
          <ul className="card-grid">
            {trips.map((trip) => (
              <TripCard key={trip.id} trip={trip} onBooked={onBooked} />
            ))}
          </ul>
        </>
      )}
    </section>
  );
}

function TripCard({ trip, onBooked }: { trip: Trip; onBooked: () => void }) {
  const [seats, setSeats] = useState(1);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const maxSeats = Math.min(4, trip.seatsAvailable);
  const full = trip.seatsAvailable === 0;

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

  const seatsText = full ? 'No seats left' : `${trip.seatsAvailable} of ${trip.seatsTotal} seats left`;
  const cardClass = trip.isMine ? 'card card-highlight' : full && !trip.bookedByMe ? 'card card-muted' : 'card';

  return (
    <li className={cardClass}>
      <div className="card-top">
        <Route from={trip.origin} to={trip.destination} departureTime={trip.departureTime} />
        <div className="price">
          <strong>{formatPrice(trip.pricePerSeat)}</strong>
          {trip.pricePerSeat ? <span>per seat</span> : null}
        </div>
      </div>

      {trip.notes && (
        <p className="card-note">
          <MessageCircle size={16} aria-hidden="true" />
          {trip.notes}
        </p>
      )}

      <div className="card-bottom">
        <div className="person">
          <Avatar name={trip.driverName} />
          <div>
            <strong>{trip.driverName}</strong>
            <span>{[trip.carDescription, seatsText].filter(Boolean).join(' · ')}</span>
          </div>
        </div>

        {trip.isMine ? (
          <span className="chip chip-primary">Your trip</span>
        ) : trip.bookedByMe ? (
          <span className="chip chip-success">
            <Check size={14} strokeWidth={3} aria-hidden="true" />
            Booked
          </span>
        ) : full ? (
          <span className="chip">Full</span>
        ) : (
          <div className="actions">
            <label>
              <span className="sr-only">Seats to book</span>
              <select
                className="select select-compact"
                value={seats}
                onChange={(e) => setSeats(Number(e.target.value))}
                disabled={busy}
              >
                {Array.from({ length: maxSeats }, (_, i) => i + 1).map((n) => (
                  <option key={n} value={n}>
                    {plural(n, 'seat')}
                  </option>
                ))}
              </select>
            </label>
            <button type="button" className="btn btn-primary btn-compact" onClick={book} disabled={busy}>
              {busy ? 'Booking…' : 'Book'}
            </button>
          </div>
        )}
      </div>
      {error && (
        <p className="card-error" role="alert">
          {error}
        </p>
      )}
    </li>
  );
}
