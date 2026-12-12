import React, { useLayoutEffect, useSyncExternalStore } from 'react';
import { createRoot } from 'react-dom/client';
import { BUSINESSES } from './data';
import { Dashboard } from './pages/Dashboard';
import { Toaster } from './components/UI';
import ClientApp from './client/App';
import OwnerSchedule from './panelo/OwnerSchedule';

// This branch is Haizel Luxe Studio's demo and carries only her business.
const BIZ = BUSINESSES[0];

// Hash routes: #dashboard (or #dashboard-haizel-luxe-studio) is her dashboard. Everything else is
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
function useSheet(side: 'client' | 'dash' | 'panelo') {
  useLayoutEffect(() => {
    for (const s of ['client', 'dash', 'panelo']) document.getElementById(`css-${s}`)?.setAttribute('media', s === side ? 'all' : 'not all');
  }, [side]);
}

function App() {
  const hash = useHash();
  const dash = hash === 'dashboard' || hash === `dashboard-${BIZ.slug}`;
  // #schedule: the owner's day as a dispatch board (Panelo UI), being tried beside the dashboard.
  const schedule = hash === 'schedule';
  useSheet(schedule ? 'panelo' : dash ? 'dash' : 'client');
  useLayoutEffect(() => {
    window.scrollTo(0, 0);
    document.title = dash ? `${BIZ.name} dashboard` : BIZ.name;
  }, [dash]);
  if (schedule) return <OwnerSchedule />;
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
