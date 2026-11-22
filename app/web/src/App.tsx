import { AuthenticatedTemplate, UnauthenticatedTemplate, useMsal } from '@azure/msal-react';
import { useState } from 'react';
import { trackEvent } from './analytics';
import { loginRequest } from './auth';
import { FindRides } from './components/FindRides';
import { MyBookings } from './components/MyBookings';
import { MyTrips } from './components/MyTrips';
import { OfferRide } from './components/OfferRide';

type Tab = 'find' | 'offer' | 'trips' | 'bookings';

const TABS: { id: Tab; label: string }[] = [
  { id: 'find', label: 'Find a ride' },
  { id: 'offer', label: 'Offer a ride' },
  { id: 'bookings', label: 'My bookings' },
  { id: 'trips', label: 'My trips' },
];

export function App() {
  const { instance, accounts } = useMsal();
  const [tab, setTab] = useState<Tab>('find');
  const account = instance.getActiveAccount() ?? accounts[0];

  return (
    <div className="app">
      <header className="topbar">
        <h1>
          Ride<span>Share</span>
        </h1>
        <AuthenticatedTemplate>
          <span className="user">{account?.name ?? account?.username}</span>
          <button className="secondary" onClick={() => instance.logoutRedirect()}>
            Sign out
          </button>
        </AuthenticatedTemplate>
      </header>

      <UnauthenticatedTemplate>
        <section className="hero">
          <h2>Share the ride to campus.</h2>
          <p>Offer the empty seats in your car, or find a ride with someone going your way.</p>
          <button
            onClick={() => {
              trackEvent('login_click');
              void instance.loginRedirect(loginRequest);
            }}
          >
            Sign in with Microsoft
          </button>
        </section>
      </UnauthenticatedTemplate>

      <AuthenticatedTemplate>
        <nav className="tabs">
          {TABS.map((t) => (
            <button key={t.id} className={tab === t.id ? 'active' : ''} onClick={() => setTab(t.id)}>
              {t.label}
            </button>
          ))}
        </nav>
        <main>
          {tab === 'find' && <FindRides onBooked={() => setTab('bookings')} />}
          {tab === 'offer' && <OfferRide onCreated={() => setTab('trips')} />}
          {tab === 'bookings' && <MyBookings />}
          {tab === 'trips' && <MyTrips />}
        </main>
      </AuthenticatedTemplate>
    </div>
  );
}
