import { Check, MessageCircle } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { trackEvent } from '../analytics';
import { api } from '../api';
import { formatPrice, plural, toLocalInputValue } from '../format';
import { Avatar } from './ui/Avatar';
import { Route } from './ui/Route';
import { ErrorNotice } from './ui/States';

export function OfferRide({ driverName, onCreated }: { driverName: string; onCreated: () => void }) {
  const tomorrowMorning = new Date();
  tomorrowMorning.setDate(tomorrowMorning.getDate() + 1);
  tomorrowMorning.setHours(8, 0, 0, 0);

  const [form, setForm] = useState({
    origin: '',
    destination: '',
    departure: toLocalInputValue(tomorrowMorning),
    seats: 3,
    price: '',
    car: '',
    notes: '',
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const set = (field: keyof typeof form) => (e: { target: { value: string } }) =>
    setForm({ ...form, [field]: e.target.value });

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await api.createTrip({
        origin: form.origin,
        destination: form.destination,
        departureTime: new Date(form.departure).toISOString(), // local time → UTC
        seats: Number(form.seats),
        pricePerSeat: form.price === '' ? null : Number(form.price),
        carDescription: form.car || null,
        notes: form.notes || null,
      });
      trackEvent('create_trip', { seats: Number(form.seats), paid: form.price !== '' && Number(form.price) > 0 });
      onCreated();
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  // Live preview of the card passengers will see in search results.
  const departure = Number.isNaN(Date.parse(form.departure)) ? null : new Date(form.departure).toISOString();
  const price = form.price === '' ? null : Number(form.price);
  const seats = Number(form.seats);
  const previewMeta = [form.car, seats > 0 ? `${seats} of ${plural(seats, 'seat')} free` : null]
    .filter(Boolean)
    .join(' · ');

  return (
    <section aria-labelledby="offer-title">
      <h1 id="offer-title" className="page-title">
        Offer a ride
      </h1>
      <p className="page-lead">Share your empty seats. Passengers book directly and appear under My trips.</p>

      <div className="offer-layout">
        <div className="offer-main">
          <form className="form-card" onSubmit={submit}>
            <div className="form-section">
              <h2>Route</h2>
              <div className="form-grid">
                <label className="field">
                  <span className="field-label">From</span>
                  <input
                    className="input"
                    required
                    minLength={2}
                    maxLength={100}
                    value={form.origin}
                    onChange={set('origin')}
                    placeholder="e.g. Konyaaltı"
                  />
                </label>
                <label className="field">
                  <span className="field-label">To</span>
                  <input
                    className="input"
                    required
                    minLength={2}
                    maxLength={100}
                    value={form.destination}
                    onChange={set('destination')}
                    placeholder="e.g. Campus main gate"
                  />
                </label>
              </div>
            </div>

            <div className="form-section">
              <h2>When and how many</h2>
              <div className="form-grid-3">
                <label className="field">
                  <span className="field-label">Departure</span>
                  <input
                    className="input"
                    required
                    type="datetime-local"
                    value={form.departure}
                    onChange={set('departure')}
                  />
                </label>
                <label className="field">
                  <span className="field-label">Seats</span>
                  <input
                    className="input"
                    required
                    type="number"
                    min={1}
                    max={8}
                    value={form.seats}
                    onChange={set('seats')}
                  />
                </label>
                <label className="field">
                  <span className="field-label">Price per seat (₺)</span>
                  <input
                    className="input"
                    type="number"
                    min={0}
                    step="0.5"
                    value={form.price}
                    onChange={set('price')}
                    placeholder="Free"
                    aria-describedby="price-hint"
                  />
                  <span id="price-hint" className="field-hint">
                    Leave empty for a free ride.
                  </span>
                </label>
              </div>
            </div>

            <div className="form-section">
              <h2>Details (optional)</h2>
              <label className="field">
                <span className="field-label">Car</span>
                <input
                  className="input"
                  maxLength={100}
                  value={form.car}
                  onChange={set('car')}
                  placeholder="e.g. Grey Clio, 07 ABC 123"
                />
              </label>
              <label className="field">
                <span className="field-label">Notes</span>
                <textarea
                  className="textarea"
                  maxLength={500}
                  value={form.notes}
                  onChange={set('notes')}
                  placeholder="Meeting point, luggage, music…"
                />
              </label>
            </div>

            <div className="form-footer">
              <p>Passengers see your name, car and notes.</p>
              <button type="submit" className="btn btn-primary" disabled={busy}>
                {busy ? 'Publishing…' : 'Publish ride'}
              </button>
            </div>
          </form>
          {error && <ErrorNotice message={error} />}
        </div>

        <aside className="offer-aside" aria-labelledby="preview-title">
          <h2 id="preview-title" className="aside-title">
            Preview
          </h2>
          <p className="aside-text">This is how passengers see your ride in their search results.</p>
          <div className="card" aria-hidden="true">
            <div className="card-top">
              <Route
                from={form.origin || 'Leaving from'}
                to={form.destination || 'Going to'}
                departureTime={departure}
              />
              <div className="price">
                <strong>{formatPrice(price)}</strong>
                {price ? <span>per seat</span> : null}
              </div>
            </div>
            {form.notes && (
              <p className="card-note">
                <MessageCircle size={16} aria-hidden="true" />
                {form.notes}
              </p>
            )}
            <div className="card-bottom">
              <div className="person">
                <Avatar name={driverName} />
                <div>
                  <strong>{driverName}</strong>
                  <span>{previewMeta}</span>
                </div>
              </div>
            </div>
          </div>

          <ul className="tips">
            <li>
              <Check size={16} aria-hidden="true" />
              Leave the price empty to offer a free ride.
            </li>
            <li>
              <Check size={16} aria-hidden="true" />
              Passengers who book appear under My trips with the seats they took.
            </li>
            <li>
              <Check size={16} aria-hidden="true" />
              Every passenger gets a PDF ticket with a QR code.
            </li>
            <li>
              <Check size={16} aria-hidden="true" />
              You can cancel before departure; passengers then lose their booking.
            </li>
          </ul>
        </aside>
      </div>
    </section>
  );
}
