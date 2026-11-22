import { useEffect, useState } from 'react';
import { api, type MyTrip } from '../api';
import { formatDeparture, formatPrice, isPast } from '../format';

export function MyTrips() {
  const [trips, setTrips] = useState<MyTrip[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = () =>
    api
      .myTrips()
      .then(setTrips)
      .catch((e: Error) => setError(e.message));

  useEffect(() => {
    void load();
  }, []);

  async function cancel(id: string) {
    if (!window.confirm('Cancel this trip? All passengers will lose their booking.')) return;
    setError(null);
    try {
      await api.cancelTrip(id);
      await load();
    } catch (e) {
      setError((e as Error).message);
    }
  }

  return (
    <section>
      {error && <p className="error">{error}</p>}
      {trips === null && !error && <p className="muted">Loading your trips…</p>}
      {trips?.length === 0 && <p className="muted">You have not offered any rides yet.</p>}

      <ul className="cards">
        {trips?.map(({ trip, passengers }) => {
          const cancelled = trip.status === 'Cancelled';
          const past = isPast(trip.departureTime);
          return (
            <li key={trip.id} className={`card ${cancelled || past ? 'dim' : ''}`}>
              <div className="route">
                {trip.origin} <span className="arrow">→</span> {trip.destination}
              </div>
              <div className="when">{formatDeparture(trip.departureTime)}</div>
              <div className="meta">
                <span>
                  {trip.seatsTotal - trip.seatsAvailable}/{trip.seatsTotal} seats booked
                </span>
                <span>{formatPrice(trip.pricePerSeat)}</span>
              </div>

              <div className="passengers">
                {passengers.length === 0 ? (
                  <span className="muted">No passengers yet</span>
                ) : (
                  passengers.map((p, i) => (
                    <span key={i} className="chip">
                      {p.name} · {p.seats}
                    </span>
                  ))
                )}
              </div>

              <div className="actions">
                {cancelled ? (
                  <span className="badge">Cancelled</span>
                ) : past ? (
                  <span className="badge">Completed</span>
                ) : (
                  <button className="danger" onClick={() => cancel(trip.id)}>
                    Cancel trip
                  </button>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
