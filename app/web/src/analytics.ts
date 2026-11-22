import { config } from './config';

/** Loads Google Analytics 4 (gtag.js) once. No-op when no measurement ID is configured. */
export function initAnalytics(): void {
  if (!config.gaMeasurementId || window.gtag) return;

  window.dataLayer = window.dataLayer || [];
  window.gtag = function gtag() {
    // gtag.js expects the arguments object itself, not an array.
    // eslint-disable-next-line prefer-rest-params
    window.dataLayer.push(arguments);
  };

  const script = document.createElement('script');
  script.async = true;
  script.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(config.gaMeasurementId)}`;
  document.head.appendChild(script);

  const gtag = window.gtag;
  gtag('js', new Date());
  gtag('config', config.gaMeasurementId, {
    // debug_mode makes events show up in GA4 DebugView while recording the demo
    debug_mode: import.meta.env.DEV,
  });
}

/** Sends a GA4 event. Custom events: search_trips, create_trip, book_seat, cancel_booking, download_ticket. */
export function trackEvent(name: string, params: Record<string, string | number | boolean> = {}): void {
  window.gtag?.('event', name, params);
}
