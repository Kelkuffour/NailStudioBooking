import React, { useLayoutEffect, useSyncExternalStore } from 'react';
import { createRoot } from 'react-dom/client';
import { BUSINESSES } from './data';
import { Dashboard } from './pages/Dashboard';
import { Toaster } from './components/UI';
import ClientApp from './client/App';
import MyBookings from './owner/MyBookings';
import { inject } from '@vercel/analytics';
import { resetLink } from './lib/remote';

// Vercel Web Analytics: cookieless page counts, on the live Vercel site only (not the Claude preview or local tests).
// Rose's own pages are left out, and the part after # is dropped so booking codes never leave the phone.
if (location.hostname.endsWith('.vercel.app')) {
  inject({
    beforeSend: (e) => (/^#(mine|dashboard)/.test(location.hash) ? null : { ...e, url: e.url.split('#')[0] }),
  });
}

// This branch is Haizel Luxe Studio's demo and carries only her business.
const BIZ = BUSINESSES[0];

// Hash routes: #mine is Rose's phone page for her bookings; #dashboard (or #dashboard-haizel-luxe-studio) is her dashboard. Everything else is
// the client side (designed in Figma Make, src/client): #t-<CODE> opens a booking's ticket,
// #book the service list, #time and #review the next steps, #gallery the gallery, any other
// address the welcome page.
const useHash = () =>
  useSyncExternalStore(
    (f) => {
      window.addEventListener('hashchange', f);
      return () => window.removeEventListener('hashchange', f);
    },
    () => location.hash.slice(1),
  );

// Each side has its own stylesheet; only the one on screen is switched on, so neither restyles the other.
function useSheet(side: 'client' | 'dash') {
  useLayoutEffect(() => {
    const on = document.getElementById(`css-${side}`);
    const off = document.getElementById(`css-${side === 'client' ? 'dash' : 'client'}`);
    on?.setAttribute('media', 'all');
    off?.setAttribute('media', 'not all');
  }, [side]);
}

function App() {
  const hash = useHash();
  const dash = hash === 'dashboard' || hash === `dashboard-${BIZ.slug}`;
  // A password-reset link shows Rose's page while the database client reads the link.
  const mine = hash === 'mine' || hash.startsWith('mine-') || (resetLink === 'recovery' && (hash === '' || hash.startsWith('access_token')));
  useSheet(dash ? 'dash' : 'client');
  useLayoutEffect(() => {
    window.scrollTo(0, 0);
    document.title = dash ? `${BIZ.name} dashboard` : BIZ.name;
  }, [dash]);
  if (mine) return <MyBookings />;
  if (dash)
    return (
      <>
        <div className="route">
          <Dashboard />
        </div>
        <Toaster />
      </>
    );
  // The client side stays mounted while its address changes (Back and Forward step through it).
  return (
    <React.StrictMode>
      <ClientApp start={hash} />
    </React.StrictMode>
  );
}

createRoot(document.getElementById('root')!).render(<App />);
