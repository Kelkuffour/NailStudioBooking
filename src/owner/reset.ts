// A password-reset email opens /admin/ with the sign-in in the address (#access_token=…&type=recovery),
// or with an error when the link has expired. Read it before the database client clears it:
// this module is imported first by src/admin.tsx.
function readResetLink(): 'recovery' | 'expired' | null {
  const p = new URLSearchParams(location.hash.slice(1));
  if (p.get('type') === 'recovery' && p.get('access_token')) return 'recovery';
  if (p.get('error_code') || p.get('error_description')) return 'expired';
  return null;
}
/** How the admin was opened from a password-reset email, if it was. */
export const resetLink = readResetLink();
// An expired link's error is shown on the page; take it out of the address.
if (resetLink === 'expired') history.replaceState(null, '', location.pathname);
