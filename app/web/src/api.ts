import { getApiToken } from './auth';
import { config } from './config';

export interface Trip {
  id: string;
  origin: string;
  destination: string;
  departureTime: string;
  seatsTotal: number;
  seatsAvailable: number;
  pricePerSeat: number | null;
  carDescription: string | null;
  notes: string | null;
  driverName: string;
  status: 'Open' | 'Cancelled';
  isMine: boolean;
  bookedByMe: boolean;
}

export interface MyTrip {
  trip: Trip;
  passengers: { name: string; seats: number; bookedAt: string }[];
}

export interface Booking {
  id: string;
  tripId: string;
  origin: string;
  destination: string;
  departureTime: string;
  driverName: string;
  carDescription: string | null;
  pricePerSeat: number | null;
  seats: number;
  status: 'Confirmed' | 'Cancelled';
  ticketStatus: 'Pending' | 'Ready' | 'Failed';
  createdAt: string;
}

export interface NewTrip {
  origin: string;
  destination: string;
  departureTime: string;
  seats: number;
  pricePerSeat: number | null;
  carDescription: string | null;
  notes: string | null;
}

export interface TripSearch {
  origin?: string;
  destination?: string;
  after?: string;
  before?: string;
}

export class ApiError extends Error {}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = await getApiToken();
  const response = await fetch(`${config.apiBaseUrl}${path}`, {
    ...init,
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}`, ...init.headers },
  });
  if (!response.ok) {
    // ASP.NET Core returns RFC 7807 problem details; show the most useful message.
    let message = `${response.status} ${response.statusText}`;
    try {
      const problem = await response.json();
      const firstError = problem.errors ? Object.values(problem.errors as Record<string, string[]>)[0]?.[0] : undefined;
      message = firstError ?? problem.detail ?? problem.title ?? message;
    } catch {
      /* not JSON */
    }
    throw new ApiError(message);
  }
  if (response.status === 202 || response.status === 204) return undefined as T;
  return (await response.json()) as T;
}

/**
 * The API scales to zero and its start-up waits for the serverless database to resume,
 * so the first request after a quiet spell can take up to a minute. Pinging the health
 * endpoint as soon as the page loads starts both while the user is still signing in.
 */
export function wakeApi(): void {
  fetch(`${config.apiBaseUrl}/healthz`, { mode: 'no-cors', cache: 'no-store' }).catch(() => {
    /* best effort: the real request will start the API anyway */
  });
}

const post = <T>(path: string, body?: unknown) =>
  request<T>(path, { method: 'POST', body: body === undefined ? undefined : JSON.stringify(body) });

export const api = {
  searchTrips: (search: TripSearch) => {
    const query = new URLSearchParams(
      Object.entries(search).filter((entry): entry is [string, string] => Boolean(entry[1])),
    );
    return request<Trip[]>(`/api/trips?${query}`);
  },
  createTrip: (trip: NewTrip) => post<Trip>('/api/trips', trip),
  cancelTrip: (id: string) => post<void>(`/api/trips/${id}/cancel`),
  myTrips: () => request<MyTrip[]>('/api/me/trips'),

  bookSeats: (tripId: string, seats: number) => post<Booking>(`/api/trips/${tripId}/bookings`, { seats }),
  myBookings: () => request<Booking[]>('/api/me/bookings'),
  cancelBooking: (id: string) => post<void>(`/api/bookings/${id}/cancel`),
  ticketUrl: (id: string) => request<{ url: string }>(`/api/bookings/${id}/ticket`),
  retryTicket: (id: string) => post<void>(`/api/bookings/${id}/ticket/retry`),
};
