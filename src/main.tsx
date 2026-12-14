import React, { useSyncExternalStore } from 'react';
import { createRoot } from 'react-dom/client';
import ClientApp from './client/App';
import { inject } from '@vercel/analytics';

// Rose's page moved to /admin/. Old #mine links and home-screen shortcuts forward there, keeping the tab,
// and so does a password-reset link sent before the move.
const toAdmin = (hash: string) => {
  const old = hash.match(/^#mine-?(.*)$/);
  if (old) location.replace(`admin/${old[1] ? `#${old[1]}` : ''}`);
  else if (/[#&](type=recovery|error_code=)/.test(hash)) location.replace(`admin/${hash}`);
  return !!old;
};
toAdmin(location.hash);

// Vercel Web Analytics: cookieless page counts, on the live Vercel site only (not the Claude preview or local tests).
// The part after # is dropped so booking codes never leave the phone.
if (location.hostname.endsWith('.vercel.app')) {
  inject({
    beforeSend: (e) => ({ ...e, url: e.url.split('#')[0] }),
  });
}

// Hash routes for the client side (designed in Figma Make, src/client): #t-<CODE> opens a booking's ticket,
// #book the service list, #time and #review the next steps, any other address the welcome page.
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
  if (toAdmin(`#${hash}`)) return null;
  // The client side stays mounted while its address changes (Back and Forward step through it).
  return (
    <React.StrictMode>
      <ClientApp start={hash} />
    </React.StrictMode>
  );
}

createRoot(document.getElementById('root')!).render(<App />);
