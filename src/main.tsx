import React, { useEffect, useSyncExternalStore } from 'react';
import { createRoot } from 'react-dom/client';
import { BUSINESSES } from './data';
import { BookingPage, TicketPage } from './pages/Booking';
import { Dashboard } from './pages/Dashboard';
import { Toaster } from './components/UI';

// This branch is Haizel Luxe Studio's demo and carries only her business.
const BIZ = BUSINESSES[0];

// Hash routes: (empty) or #haizel-luxe-studio is her booking page, #dashboard (or
// #dashboard-haizel-luxe-studio) her dashboard, #t-<CODE> a booking ticket.
// Any other address opens her booking page.
const useHash = () =>
  useSyncExternalStore(
    (f) => {
      window.addEventListener('hashchange', f);
      return () => window.removeEventListener('hashchange', f);
    },
    () => location.hash.slice(1),
  );

function route(h: string): 'booking' | 'dashboard' | 'ticket' {
  if (h === 'dashboard' || h === `dashboard-${BIZ.slug}`) return 'dashboard';
  if (h.startsWith('t-')) return 'ticket';
  return 'booking';
}

function App() {
  const hash = useHash();
  const r = route(hash);
  useEffect(() => {
    window.scrollTo(0, 0);
    document.title = r === 'dashboard' ? `${BIZ.name} dashboard` : `Book ${BIZ.name}`;
  }, [hash]);
  const page = r === 'dashboard' ? <Dashboard /> : r === 'ticket' ? <TicketPage code={hash.slice(2)} /> : <BookingPage slug={BIZ.slug} />;
  return (
    <>
      <div key={r === 'ticket' ? hash : r} className="route">
        {page}
      </div>
      <Toaster />
    </>
  );
}

createRoot(document.getElementById('root')!).render(<App />);
