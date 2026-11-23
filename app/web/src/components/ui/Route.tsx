import { formatDay, formatTime } from '../../format';

/** Departure time and a vertical line from origin to destination. */
export function Route({ from, to, departureTime }: { from: string; to: string; departureTime: string | null }) {
  return (
    <div className="route">
      <div className="route-when">
        <span className="route-time">{departureTime ? formatTime(departureTime) : '--:--'}</span>
        <span className="route-day">{departureTime ? formatDay(departureTime) : 'No date yet'}</span>
      </div>
      <div className="route-line" aria-hidden="true">
        <span className="route-stop" />
        <span className="route-track" />
        <span className="route-stop" />
      </div>
      <div className="route-places">
        <span>
          <span className="sr-only">From </span>
          {from}
        </span>
        <span>
          <span className="sr-only">To </span>
          {to}
        </span>
      </div>
    </div>
  );
}
