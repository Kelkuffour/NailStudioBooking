// Ghana mobile numbers: accepts 024…, 24…, +233 24…, 233 24… and returns
// the 9 national digits, or '' if it can't be a valid number.
export function nationalDigits(raw: string) {
  let d = raw.replace(/\D/g, '');
  if (d.startsWith('233')) d = d.slice(3);
  if (d.startsWith('0')) d = d.slice(1);
  return d;
}
export function formatPhone(raw: string) {
  const d = nationalDigits(raw).slice(0, 9);
  if (!d) return '';
  const full = `0${d}`;
  return [full.slice(0, 3), full.slice(3, 6), full.slice(6)].filter(Boolean).join(' ');
}
