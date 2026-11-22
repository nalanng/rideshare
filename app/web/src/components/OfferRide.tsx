import { useState, type FormEvent } from 'react';
import { trackEvent } from '../analytics';
import { api } from '../api';
import { toLocalInputValue } from '../format';

export function OfferRide({ onCreated }: { onCreated: () => void }) {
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

  return (
    <section>
      <form className="form" onSubmit={submit}>
        <label>
          From
          <input required minLength={2} maxLength={100} value={form.origin} onChange={set('origin')} placeholder="e.g. Konyaaltı" />
        </label>
        <label>
          To
          <input required minLength={2} maxLength={100} value={form.destination} onChange={set('destination')} placeholder="e.g. Campus main gate" />
        </label>
        <label>
          Departure
          <input required type="datetime-local" value={form.departure} onChange={set('departure')} />
        </label>
        <div className="row">
          <label>
            Seats
            <input required type="number" min={1} max={8} value={form.seats} onChange={set('seats')} />
          </label>
          <label>
            Price per seat (optional)
            <input type="number" min={0} step="0.5" value={form.price} onChange={set('price')} placeholder="Free" />
          </label>
        </div>
        <label>
          Car (optional)
          <input maxLength={100} value={form.car} onChange={set('car')} placeholder="e.g. Grey Clio, 07 ABC 123" />
        </label>
        <label>
          Notes (optional)
          <textarea maxLength={500} value={form.notes} onChange={set('notes')} placeholder="Meeting point, luggage, music…" />
        </label>
        {error && <p className="error">{error}</p>}
        <button type="submit" disabled={busy}>
          {busy ? 'Publishing…' : 'Publish ride'}
        </button>
      </form>
    </section>
  );
}
