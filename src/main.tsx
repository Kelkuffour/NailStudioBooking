import React, { useEffect, useSyncExternalStore } from 'react';
import { createRoot } from 'react-dom/client';
import { BUSINESSES } from './data';
import { Landing } from './pages/Landing';
import { BookingPage, TicketPage } from './pages/Booking';
import { Dashboard } from './pages/Dashboard';
import { Toaster } from './components/UI';

// A client demo build opens straight on that client's booking page (set by
// SLOTTED_HOME at build time, e.g. SLOTTED_HOME=haizel-luxe-studio npm run build).
declare const __HOME__: string;
const HOME_ROUTE = BUSINESSES.some((b) => b.slug === __HOME__) ? __HOME__ : '';

// Hash routes: #home, #<business-slug>, #dashboard, #t-<CODE>.
// In Next.js these become /, /[slug], /dashboard and /t/[code].
const useHash = () =>
  useSyncExternalStore(
    (f) => {
      window.addEventListener('hashchange', f);
      return () => window.removeEventListener('hashchange', f);
    },
    () => location.hash.slice(1),
  );

function App() {
  const hash = useHash();
  useEffect(() => {
    window.scrollTo(0, 0);
    const b = BUSINESSES.find((x) => x.slug === (hash || HOME_ROUTE));
    document.title = hash.startsWith('dashboard') ? 'Slotted dashboard' : b ? `Book ${b.name}` : 'Slotted booking';
  }, [hash]);
  let page: React.ReactNode;
  // #dashboard-<slug> opens the dashboard on that business (used for client demos).
  if (hash === 'dashboard' || hash.startsWith('dashboard-')) page = <Dashboard initialSlug={BUSINESSES.find((b) => `dashboard-${b.slug}` === hash)?.slug} />;
  else if (hash.startsWith('t-')) page = <TicketPage code={hash.slice(2)} />;
  else if (BUSINESSES.some((b) => b.slug === hash)) page = <BookingPage key={hash} slug={hash} />;
  else if (!hash && HOME_ROUTE) page = <BookingPage key={HOME_ROUTE} slug={HOME_ROUTE} />;
  else page = <Landing />;
  return (
    <>
      <div key={hash.startsWith('t-') ? 't' : hash || 'home'} className="route">
        {page}
      </div>
      <Toaster />
    </>
  );
}

createRoot(document.getElementById('root')!).render(<App />);
