import { Car, Users } from 'lucide-react';
import { useEffect, useState } from 'react';
import { api, type MyTrip } from '../api';
import { formatPrice, isPast, plural } from '../format';
import { Avatar } from './ui/Avatar';
import { ConfirmDialog } from './ui/ConfirmDialog';
import { Route } from './ui/Route';
import { EmptyState, ErrorNotice, LoadingCards } from './ui/States';

export function MyTrips({ onOffer }: { onOffer: () => void }) {
  const [trips, setTrips] = useState<MyTrip[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [toCancel, setToCancel] = useState<MyTrip | null>(null);
  const [cancelling, setCancelling] = useState(false);

  const load = () =>
    api
      .myTrips()
      .then(setTrips)
      .catch((e: Error) => setError(e.message));

  useEffect(() => {
    void load();
  }, []);

  async function confirmCancel() {
    if (!toCancel) return;
    setCancelling(true);
    setError(null);
    try {
      await api.cancelTrip(toCancel.trip.id);
      await load();
    } catch (e) {
      setError((e as Error).message);
    }
    setCancelling(false);
    setToCancel(null);
  }

  return (
    <section aria-labelledby="trips-title">
      <h1 id="trips-title" className="page-title">
        My trips
      </h1>
      <p className="page-lead">Rides you offer. Passengers appear here as soon as they book.</p>

      {error && <ErrorNotice message={error} onRetry={() => void load()} />}
      {trips === null && !error && <LoadingCards label="Loading your trips…" />}
      {trips?.length === 0 && (
        <EmptyState
          icon={Car}
          title="You have not offered any rides yet"
          text="Driving to campus anyway? Publish a ride and fill your empty seats."
          action={{ label: 'Offer a ride', onClick: onOffer }}
        />
      )}

      {trips && trips.length > 0 && (
        <ul className="card-grid card-grid-spaced">
          {trips.map(({ trip, passengers }) => {
            const cancelled = trip.status === 'Cancelled';
            const past = isPast(trip.departureTime);
            const booked = trip.seatsTotal - trip.seatsAvailable;
            return (
              <li key={trip.id} className={`card ${cancelled || past ? 'card-muted' : ''}`}>
                <div className="card-top">
                  <Route from={trip.origin} to={trip.destination} departureTime={trip.departureTime} />
                  <div className="price">
                    <strong>{formatPrice(trip.pricePerSeat)}</strong>
                    {trip.pricePerSeat ? <span>per seat</span> : null}
                  </div>
                </div>

                <div>
                  <div className="person">
                    <Users size={18} aria-hidden="true" />
                    <span>
                      {booked} of {plural(trip.seatsTotal, 'seat')} booked
                    </span>
                  </div>
                  <div className="seat-meter" aria-hidden="true">
                    {Array.from({ length: trip.seatsTotal }, (_, i) => (
                      <span key={i} className={i < booked ? 'taken' : ''} />
                    ))}
                  </div>
                </div>

                {passengers.length === 0 ? (
                  <p className="card-note">No passengers yet.</p>
                ) : (
                  <ul className="passengers" aria-label="Passengers">
                    {passengers.map((p, i) => (
                      <li key={i} className="person">
                        <Avatar name={p.name} />
                        <div>
                          <strong>{p.name}</strong>
                          <span>{plural(p.seats, 'seat')}</span>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}

                <div className="card-bottom">
                  {cancelled ? (
                    <span className="chip">Cancelled</span>
                  ) : past ? (
                    <span className="chip">Completed</span>
                  ) : (
                    <>
                      <span className="chip chip-success">Open</span>
                      <button
                        type="button"
                        className="btn btn-danger-text btn-compact"
                        onClick={() => setToCancel({ trip, passengers })}
                      >
                        Cancel trip
                      </button>
                    </>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <ConfirmDialog
        open={toCancel !== null}
        title="Cancel this trip?"
        description={
          toCancel && toCancel.passengers.length > 0
            ? `${plural(toCancel.passengers.length, 'passenger')} will lose their booking. This cannot be undone.`
            : 'The trip will be removed from search. This cannot be undone.'
        }
        confirmLabel="Cancel trip"
        cancelLabel="Keep trip"
        busy={cancelling}
        onConfirm={() => void confirmCancel()}
        onCancel={() => setToCancel(null)}
      />
    </section>
  );
}
