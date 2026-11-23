import { Download, RotateCw, Ticket } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { trackEvent } from '../analytics';
import { api, type Booking } from '../api';
import { formatPrice, isPast, plural } from '../format';
import { Avatar } from './ui/Avatar';
import { ConfirmDialog } from './ui/ConfirmDialog';
import { Route } from './ui/Route';
import { EmptyState, ErrorNotice, LoadingCards } from './ui/States';
import { TicketProgress } from './ui/TicketProgress';

export function MyBookings({ onFind }: { onFind: () => void }) {
  const [bookings, setBookings] = useState<Booking[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [toCancel, setToCancel] = useState<Booking | null>(null);
  const [cancelling, setCancelling] = useState(false);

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

  async function confirmCancel() {
    if (!toCancel) return;
    setCancelling(true);
    trackEvent('cancel_booking'); // only after the user confirmed
    await act(() => api.cancelBooking(toCancel.id));
    setCancelling(false);
    setToCancel(null);
  }

  return (
    <section aria-labelledby="bookings-title">
      <h1 id="bookings-title" className="page-title">
        My bookings
      </h1>
      <p className="page-lead">Your seats and PDF tickets. Tickets are created on Google Cloud a few seconds after you book.</p>

      {error && <ErrorNotice message={error} onRetry={() => void load()} />}
      {bookings === null && !error && <LoadingCards label="Loading your bookings…" />}
      {bookings?.length === 0 && (
        <EmptyState
          icon={Ticket}
          title="No bookings yet"
          text="Find a ride and book a seat. Your PDF ticket will be waiting here."
          action={{ label: 'Find a ride', onClick: onFind }}
        />
      )}

      {bookings && bookings.length > 0 && (
        <ul className="card-stack">
          {bookings.map((b) => {
            const past = isPast(b.departureTime);
            const cancelled = b.status === 'Cancelled';
            return (
              <li key={b.id} className={`card booking ${cancelled || past ? 'card-muted' : ''}`}>
                <Route from={b.origin} to={b.destination} departureTime={b.departureTime} />

                <div className="booking-meta">
                  <div className="person">
                    <Avatar name={b.driverName} />
                    <div>
                      <strong>{b.driverName}</strong>
                      <span>
                        {[
                          b.carDescription,
                          plural(b.seats, 'seat'),
                          b.pricePerSeat ? `${formatPrice(b.pricePerSeat)} per seat` : 'Free',
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </span>
                    </div>
                  </div>
                  {cancelled ? (
                    <span className="chip chip-start">
                      Cancelled
                    </span>
                  ) : (
                    <TicketProgress ticketStatus={b.ticketStatus} />
                  )}
                </div>

                <div className="booking-actions">
                  {!cancelled && b.ticketStatus === 'Ready' && (
                    <button type="button" className="btn btn-primary" onClick={() => download(b)}>
                      <Download size={18} aria-hidden="true" />
                      Download ticket
                    </button>
                  )}
                  {!cancelled && b.ticketStatus === 'Failed' && (
                    <button type="button" className="btn btn-secondary" onClick={() => act(() => api.retryTicket(b.id))}>
                      <RotateCw size={18} aria-hidden="true" />
                      Try the ticket again
                    </button>
                  )}
                  {!cancelled && !past && (
                    <button type="button" className="btn btn-danger-text btn-compact" onClick={() => setToCancel(b)}>
                      Cancel booking
                    </button>
                  )}
                  {!cancelled && past && <span className="chip">Past trip</span>}
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <ConfirmDialog
        open={toCancel !== null}
        title="Cancel this booking?"
        description={
          toCancel
            ? `Your ${plural(toCancel.seats, 'seat')} from ${toCancel.origin} to ${toCancel.destination} will be released for other passengers.`
            : ''
        }
        confirmLabel="Cancel booking"
        cancelLabel="Keep booking"
        busy={cancelling}
        onConfirm={() => void confirmCancel()}
        onCancel={() => setToCancel(null)}
      />
    </section>
  );
}
