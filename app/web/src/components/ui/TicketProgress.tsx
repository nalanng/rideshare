import { Check, X } from 'lucide-react';
import type { Booking } from '../../api';

type Step = { label: string; state: 'done' | 'active' | 'todo' | 'failed' };

function steps(ticketStatus: Booking['ticketStatus']): Step[] {
  switch (ticketStatus) {
    case 'Ready':
      return [
        { label: 'Seat booked', state: 'done' },
        { label: 'Ticket created on Google Cloud', state: 'done' },
        { label: 'Ready to download', state: 'done' },
      ];
    case 'Failed':
      return [
        { label: 'Seat booked', state: 'done' },
        { label: 'Ticket could not be created', state: 'failed' },
        { label: 'Ready to download', state: 'todo' },
      ];
    default:
      return [
        { label: 'Seat booked', state: 'done' },
        { label: 'Creating your ticket…', state: 'active' },
        { label: 'Ready to download', state: 'todo' },
      ];
  }
}

/** Booked → ticket created (asynchronously on Google Cloud) → ready. Updates are announced politely. */
export function TicketProgress({ ticketStatus }: { ticketStatus: Booking['ticketStatus'] }) {
  return (
    <ol className="progress" aria-label="Ticket progress" aria-live="polite">
      {steps(ticketStatus).map((step) => (
        <li key={step.label} className={step.state}>
          <span className="progress-dot" aria-hidden="true">
            {step.state === 'done' && <Check size={12} strokeWidth={3} />}
            {step.state === 'failed' && <X size={12} strokeWidth={3} />}
          </span>
          {step.label}
          {step.state === 'done' && <span className="sr-only"> (done)</span>}
        </li>
      ))}
    </ol>
  );
}
