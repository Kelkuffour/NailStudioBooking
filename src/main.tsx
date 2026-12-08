import React, { useLayoutEffect, useSyncExternalStore } from 'react';
import { createRoot } from 'react-dom/client';
import { BUSINESSES } from './data';
import { Dashboard } from './pages/Dashboard';
import { Toaster } from './components/UI';
import ClientApp from './client/App';

// This branch is Haizel Luxe Studio's demo and carries only her business.
const BIZ = BUSINESSES[0];

// Hash routes: #dashboard (or #dashboard-haizel-luxe-studio) is her dashboard. Everything else is
// the client side (designed in Figma Make, src/client): #t-<CODE> opens a booking's ticket,
// #book the service list, #gallery the gallery, any other address the welcome page.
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
  useSheet(dash ? 'dash' : 'client');
  useLayoutEffect(() => {
    window.scrollTo(0, 0);
    document.title = dash ? `${BIZ.name} dashboard` : BIZ.name;
  }, [dash]);
  if (dash)
    return (
      <>
        <div className="route">
          <Dashboard />
        </div>
        <Toaster />
      </>
    );
  // A new ticket link or a jump back to the welcome page starts the client side afresh.
  const key = hash.startsWith('t-') ? hash : hash === 'book' ? 'book' : hash === 'gallery' ? 'gallery' : 'home';
  return (
    <React.StrictMode>
      <ClientApp key={key} start={hash} />
    </React.StrictMode>
  );
}

createRoot(document.getElementById('root')!).render(<App />);
