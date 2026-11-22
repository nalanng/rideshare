import { useCallback, useEffect, useState } from 'react';
import { trackEvent } from '../analytics';
import { api, type Booking } from '../api';
import { formatDeparture, formatPrice, isPast } from '../format';

export function MyBookings() {
  const [bookings, setBookings] = useState<Booking[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(
    () =>
      api
        .myBookings()
        .then(setBookings)
        .catch((e: Error) => setError(e.message)),
    [],
  );

  useEffect(() => {
    void load();
  }, [load]);

  // The ticket is generated asynchronously on Google Cloud; poll until it is ready.
  const waiting = bookings?.some((b) => b.status === 'Confirmed' && b.ticketStatus === 'Pending');
  useEffect(() => {
    if (!waiting) return;
    const timer = window.setInterval(() => void load(), 3000);
    return () => window.clearInterval(timer);
  }, [waiting, load]);

  const act = async (fn: () => Promise<unknown>) => {
    setError(null);
    try {
      await fn();
      await load();
    } catch (e) {
      setError((e as Error).message);
    }
  };

  async function download(booking: Booking) {
    await act(async () => {
      const { url } = await api.ticketUrl(booking.id);
      trackEvent('download_ticket');
      window.location.assign(url); // signed URL, valid for a few minutes
    });
  }

  return (
    <section>
      {error && <p className="error">{error}</p>}
      {bookings === null && !error && <p className="muted">Loading bookings…</p>}
      {bookings?.length === 0 && <p className="muted">You have not booked any rides yet.</p>}

      <ul className="cards">
        {bookings?.map((b) => {
          const past = isPast(b.departureTime);
          const cancelled = b.status === 'Cancelled';
          return (
            <li key={b.id} className={`card ${cancelled || past ? 'dim' : ''}`}>
              <div className="route">
                {b.origin} <span className="arrow">→</span> {b.destination}
              </div>
              <div className="when">{formatDeparture(b.departureTime)}</div>
              <div className="meta">
                <span>Driver: {b.driverName}</span>
                {b.carDescription && <span>{b.carDescription}</span>}
                <span>
                  {b.seats} seat{b.seats > 1 ? 's' : ''}
                </span>
                <span>{formatPrice(b.pricePerSeat)}</span>
              </div>

              <div className="actions">
                {cancelled ? (
                  <span className="badge">Cancelled</span>
                ) : (
                  <>
                    {b.ticketStatus === 'Ready' && <button onClick={() => download(b)}>Download ticket (PDF)</button>}
                    {b.ticketStatus === 'Pending' && <span className="badge">Creating ticket…</span>}
                    {b.ticketStatus === 'Failed' && (
                      <button className="secondary" onClick={() => act(() => api.retryTicket(b.id))}>
                        Ticket failed, retry
                      </button>
                    )}
                    {!past && (
                      <button
                        className="danger"
                        onClick={() => {
                          if (!window.confirm('Cancel this booking?')) return;
                          trackEvent('cancel_booking');
                          void act(() => api.cancelBooking(b.id));
                        }}
                      >
                        Cancel
                      </button>
                    )}
                  </>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
