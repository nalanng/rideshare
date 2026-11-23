import { AuthenticatedTemplate, UnauthenticatedTemplate, useMsal } from '@azure/msal-react';
import { Car, CirclePlus, LogOut, Search, Ticket, type LucideIcon } from 'lucide-react';
import { useState } from 'react';
import { trackEvent } from './analytics';
import { loginRequest } from './auth';
import { FindRides } from './components/FindRides';
import { MyBookings } from './components/MyBookings';
import { MyTrips } from './components/MyTrips';
import { OfferRide } from './components/OfferRide';
import { Avatar } from './components/ui/Avatar';

type Tab = 'find' | 'offer' | 'trips' | 'bookings';

const TABS: { id: Tab; label: string; short: string; icon: LucideIcon }[] = [
  { id: 'find', label: 'Find a ride', short: 'Find', icon: Search },
  { id: 'offer', label: 'Offer a ride', short: 'Offer', icon: CirclePlus },
  { id: 'bookings', label: 'My bookings', short: 'Bookings', icon: Ticket },
  { id: 'trips', label: 'My trips', short: 'My trips', icon: Car },
];

export function App() {
  const { instance, accounts } = useMsal();
  const [tab, setTab] = useState<Tab>('find');
  const account = instance.getActiveAccount() ?? accounts[0];
  const userName = account?.name ?? account?.username ?? '';

  const signIn = () => {
    trackEvent('login_click');
    void instance.loginRedirect(loginRequest);
  };

  const go = (next: Tab) => {
    setTab(next);
    window.scrollTo({ top: 0 });
  };

  return (
    <>
      <header className="app-header">
        <div className="app-header-inner">
          <a className="brand" href="/">
            <span className="brand-mark">
              <Car size={20} aria-hidden="true" />
            </span>
            RideShare
          </a>
          <AuthenticatedTemplate>
            <nav className="main-nav" aria-label="Main">
              {TABS.map(({ id, label, icon: Icon }) => (
                <button
                  key={id}
                  type="button"
                  className="nav-item"
                  aria-current={tab === id ? 'page' : undefined}
                  onClick={() => go(id)}
                >
                  <Icon size={18} aria-hidden="true" />
                  {label}
                </button>
              ))}
            </nav>
            <div className="user-menu">
              <Avatar name={userName} />
              <span className="user-name">{userName}</span>
              <button type="button" className="btn btn-ghost btn-compact" onClick={() => instance.logoutRedirect()}>
                <LogOut size={18} aria-hidden="true" />
                Sign out
              </button>
            </div>
          </AuthenticatedTemplate>
          <UnauthenticatedTemplate>
            <div className="user-menu">
              <button type="button" className="btn btn-secondary btn-compact" onClick={signIn}>
                Sign in
              </button>
            </div>
          </UnauthenticatedTemplate>
        </div>
      </header>

      <UnauthenticatedTemplate>
        <main className="hero">
          <div className="hero-copy">
            <h1>
              Share the ride to <mark>campus</mark>.
            </h1>
            <p className="hero-text">
              Offer the empty seats in your car, or find a ride with someone going your way. Book in seconds and get a PDF
              ticket.
            </p>
            <button type="button" className="btn btn-primary" onClick={signIn}>
              <span className="ms-logo" aria-hidden="true">
                <span />
                <span />
                <span />
                <span />
              </span>
              Sign in with Microsoft
            </button>
            <p className="hero-note">Use your university Microsoft account.</p>
          </div>
          <section className="how" aria-labelledby="how-title">
            <h2 id="how-title">How it works</h2>
            <div className="how-item">
              <span className="icon-circle">
                <Search size={22} aria-hidden="true" />
              </span>
              <div>
                <strong>Find a ride</strong>
                <span>Search by place and day; see the driver, the car and the free seats.</span>
              </div>
            </div>
            <div className="how-item">
              <span className="icon-circle">
                <CirclePlus size={22} aria-hidden="true" />
              </span>
              <div>
                <strong>Offer your empty seats</strong>
                <span>Publish a trip in under a minute, free or with a price per seat.</span>
              </div>
            </div>
            <div className="how-item">
              <span className="icon-circle">
                <Ticket size={22} aria-hidden="true" />
              </span>
              <div>
                <strong>Get your ticket</strong>
                <span>A PDF ticket with a QR code is created for every booking.</span>
              </div>
            </div>
          </section>
        </main>
      </UnauthenticatedTemplate>

      <AuthenticatedTemplate>
        <main className="page">
          {tab === 'find' && <FindRides onBooked={() => go('bookings')} onOffer={() => go('offer')} />}
          {tab === 'offer' && <OfferRide driverName={userName} onCreated={() => go('trips')} />}
          {tab === 'bookings' && <MyBookings onFind={() => go('find')} />}
          {tab === 'trips' && <MyTrips onOffer={() => go('offer')} />}
        </main>
        <nav className="tabbar" aria-label="Main">
          {TABS.map(({ id, short, icon: Icon }) => (
            <button
              key={id}
              type="button"
              className="tab-item"
              aria-current={tab === id ? 'page' : undefined}
              onClick={() => go(id)}
            >
              <span className="tab-icon">
                <Icon size={22} aria-hidden="true" />
              </span>
              {short}
            </button>
          ))}
        </nav>
      </AuthenticatedTemplate>
    </>
  );
}
