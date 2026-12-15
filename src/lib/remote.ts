// Rose's admin: the full Supabase SDK, for signing in and live updates. The booking page
// doesn't load this file; it uses the lighter client in db.ts.
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { settings } from './db';

export { projectUrl, unreachable, toDbStatus, fromDbStatus, fromRow, fromTicket, why, type BookingRow, type TicketRow } from './db';

function connect(): { client: SupabaseClient | null; problem: string } {
  if (!settings.url) return { client: null, problem: settings.problem };
  try {
    return { client: createClient(settings.url, settings.key, { auth: { persistSession: true, autoRefreshToken: true } }), problem: '' };
  } catch (e) {
    // Never let a settings mistake blank the whole site.
    console.error('[Nails Voyage] Could not connect to the database:', e);
    return { client: null, problem: 'The database settings in Vercel could not be used. Check SUPABASE_URL and SUPABASE_ANON_KEY.' };
  }
}
const link = connect();
const host = link.client ? new URL(settings.url).hostname : '';
export const remote: SupabaseClient | null = link.client;
/** Set when the build was given database settings that could not be used: the site falls back to demo mode. */
export const remoteProblem = link.problem;
/** Set when SUPABASE_URL isn't a Supabase project address (https://<ref>.supabase.co): requests will likely fail. */
export const remoteWarning = host && !/^[a-z0-9]{20}\.supabase\.co$/.test(host)
  ? `SUPABASE_URL in Vercel points to ${host}, which isn’t a Supabase project address. Copy the Project URL from Supabase (Project Settings → Data API), save it in Vercel, then redeploy.`
  : '';
