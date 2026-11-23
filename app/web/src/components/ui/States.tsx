import { CircleExclamationPoint, Hourglass, type LucideIcon } from 'lucide-react';
import { useEffect, useState } from 'react';

export function EmptyState({
  icon: Icon,
  title,
  text,
  action,
}: {
  icon: LucideIcon;
  title: string;
  text: string;
  action?: { label: string; onClick: () => void };
}) {
  return (
    <div className="empty">
      <span className="icon-circle">
        <Icon size={22} aria-hidden="true" />
      </span>
      <h2>{title}</h2>
      <p>{text}</p>
      {action && (
        <button type="button" className="btn btn-primary" onClick={action.onClick}>
          {action.label}
        </button>
      )}
    </div>
  );
}

export function ErrorNotice({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="notice notice-error" role="alert">
      <CircleExclamationPoint size={18} aria-hidden="true" />
      <span>{message}</span>
      {onRetry && (
        <button type="button" className="btn btn-secondary btn-compact" onClick={onRetry}>
          Try again
        </button>
      )}
    </div>
  );
}

/** After this long, a load is probably waiting for the API or the database to wake up. */
const SLOW_LOAD_MS = 5000;

/** Placeholder cards while a list loads; the label is read out by screen readers. */
export function LoadingCards({ label, count = 2 }: { label: string; count?: number }) {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const timer = window.setTimeout(() => setSlow(true), SLOW_LOAD_MS);
    return () => window.clearTimeout(timer);
  }, []);

  return (
    <div className="skeleton" role="status" aria-live="polite">
      <span className="sr-only">{label}</span>
      <p className="page-lead" aria-hidden="true">
        {label}
      </p>
      {slow && (
        <p className="notice notice-info">
          <Hourglass size={18} aria-hidden="true" />
          <span>Waking up the server. After a quiet spell this can take up to a minute.</span>
        </p>
      )}
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="card" aria-hidden="true">
          <div className="skeleton-line wide" />
          <div className="skeleton-line mid" />
          <div className="skeleton-line short" />
        </div>
      ))}
    </div>
  );
}
