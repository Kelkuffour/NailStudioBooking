import React, { useEffect, useSyncExternalStore } from 'react';
import { createRoot } from 'react-dom/client';
import { BUSINESSES } from './data';
import { Landing } from './pages/Landing';
import { BookingPage, TicketPage } from './pages/Booking';
import { Dashboard } from './pages/Dashboard';
import { Toaster } from './components/UI';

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
    const b = BUSINESSES.find((x) => x.slug === hash);
    document.title = hash === 'dashboard' ? 'Slotted dashboard' : b ? `Book ${b.name}` : 'Slotted booking';
  }, [hash]);
  let page: React.ReactNode;
  if (hash === 'dashboard') page = <Dashboard />;
  else if (hash.startsWith('t-')) page = <TicketPage code={hash.slice(2)} />;
  else if (BUSINESSES.some((b) => b.slug === hash)) page = <BookingPage key={hash} slug={hash} />;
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
