// Emails Rose when the database reports a new request, a client cancelling, or a waitlist join.
// Called by the database (supabase/migrations/0003_notify.sql) with a shared secret.
// Vercel settings: NOTIFY_SECRET (the secret the database sends), RESEND_API_KEY, NOTIFY_EMAIL (Rose's inbox).
const crypto = require('crypto');

const SITE = (process.env.SITE_URL || 'https://nailsvoyage.vercel.app').replace(/\/$/, '');
const TZ = 'Africa/Accra';
const WINE = '#612b40';

const fmt = (iso, o) => new Intl.DateTimeFormat('en-GB', { ...o, timeZone: TZ }).format(new Date(iso));
const when = (iso) => `${fmt(iso, { weekday: 'short', day: 'numeric', month: 'short' })}, ${fmt(iso, { hour: 'numeric', minute: '2-digit', hour12: true }).replace(' ', '').toLowerCase()}`;
const day = (d) => fmt(`${d}T12:00:00Z`, { weekday: 'short', day: 'numeric', month: 'short' });
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const phone = (p) => {
  const d = String(p || '').replace(/\D/g, '');
  return d.startsWith('233') && d.length === 12 ? `0${d.slice(3, 5)} ${d.slice(5, 8)} ${d.slice(8)}` : d;
};

function sameSecret(given, expected) {
  const a = Buffer.from(String(given || ''));
  const b = Buffer.from(String(expected || ''));
  return b.length > 0 && a.length === b.length && crypto.timingSafeEqual(a, b);
}

const first = (name) => String(name || '').trim().split(/\s+/)[0] || 'them';
const initials = (name) => String(name || '?').trim().split(/\s+/).slice(0, 2).map((w) => w[0] || '').join('').toUpperCase();
const longDay = (iso) => fmt(iso, { weekday: 'long', day: 'numeric', month: 'long' });
const clock = (iso) => fmt(iso, { hour: 'numeric', minute: '2-digit', hour12: true }).replace(' ', '').toLowerCase();

/** What each email says, laid out like a receipt: a summary card, then a detail card. */
function compose(e) {
  const name = e.client || 'A client';
  const money = e.total != null && e.total !== '' ? `GH₵${Number(e.total).toLocaleString('en-GB')}` : '';
  const wa = (label) => (e.phone ? [label, `https://wa.me/${String(e.phone).replace(/\D/g, '')}`] : null);
  const who = [['Client', name], ['Phone', e.phone ? phone(e.phone) : '']];
  if (e.kind === 'request')
    return {
      subject: `New request: ${name}, ${when(e.starts_at)}`,
      kicker: `Booking request from ${name}`,
      big: clock(e.starts_at),
      sub: `${longDay(e.starts_at)}${e.service ? ` · ${e.service}` : ''}`,
      title: e.code ? `Request #${e.code}` : 'Booking request',
      when: when(e.starts_at),
      item: [e.service || 'Nail appointment', e.extras || ''],
      rows: [...who, ['Note', e.note || '']],
      total: money,
      status: ['Status', 'Waiting for you'],
      actions: [['Review request', `${SITE}/admin/#requests`], wa(`WhatsApp ${first(name)}`)],
      foot: ['Confirm or decline it in your ', 'admin', `${SITE}/admin/#requests`],
    };
  if (e.kind === 'cancelled')
    return {
      subject: `Cancelled: ${name}, ${when(e.starts_at)}`,
      kicker: `Booking cancelled by ${name}`,
      big: clock(e.starts_at),
      sub: `${longDay(e.starts_at)} · now free to book`,
      title: e.code ? `Booking #${e.code}` : 'Booking',
      when: when(e.starts_at),
      item: [e.service || 'Nail appointment', ''],
      rows: who,
      total: '',
      status: ['Status', 'Cancelled'],
      actions: [['View upcoming', `${SITE}/admin/#upcoming`], wa(`WhatsApp ${first(name)}`)],
      foot: ['See your week in your ', 'admin', `${SITE}/admin/#upcoming`],
    };
  if (e.kind === 'waitlist')
    return {
      subject: `Waitlist: ${name} wants ${day(e.day)}`,
      kicker: `Waitlist request from ${name}`,
      big: day(e.day),
      sub: `Any time${e.service ? ` · ${e.service}` : ''}`,
      title: 'Waitlist',
      when: fmt(`${e.day}T12:00:00Z`, { weekday: 'long', day: 'numeric', month: 'long' }),
      item: [e.service || 'Nail appointment', 'Any time that day'],
      rows: who,
      total: '',
      status: ['Status', 'Waiting for a space'],
      actions: [['View waitlist', `${SITE}/admin/#requests`], wa(`Offer ${first(name)} a time`)],
      foot: ['If a time opens up, offer it from your ', 'admin', `${SITE}/admin/#requests`],
    };
  return null;
}

const FONT = "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";
const INK = '#1a1a1a';
const GREY = '#8c8c8c';
const LINE = '#e6e6e6';

function render(e, m) {
  const rows = m.rows.filter(([, v]) => v !== '' && v != null);
  const preheader = [m.sub, m.total].filter(Boolean).join(' · ');
  const row = (k, v, { bold = false, faint = false, top = false } = {}) =>
    `<tr><td style="padding:12px 0;${top ? `border-top:2px solid ${LINE};` : ''}font:${bold ? 600 : 400} 15px/1.4 ${FONT};color:${faint ? GREY : INK}">${esc(k)}</td>` +
    `<td align="right" style="padding:12px 0;${top ? `border-top:2px solid ${LINE};` : ''}font:${bold ? 600 : 400} 15px/1.4 ${FONT};color:${faint ? GREY : INK}">${esc(v)}</td></tr>`;
  // A small grey "receipt" drawn with table cells, as images and SVG are unreliable in email.
  const bar = (w, mt = 6) => `<div style="height:4px;width:${w}px;border-radius:2px;background:#e9e9e9;margin-top:${mt}px"></div>`;
  const doc = `<table role="presentation" cellpadding="0" cellspacing="0" style="width:64px;border:1px solid #ededed;border-radius:6px;background:#fff;box-shadow:0 2px 6px rgba(0,0,0,.05)"><tr><td style="padding:10px 9px 12px">
    <table role="presentation" cellpadding="0" cellspacing="0"><tr><td><div style="width:8px;height:8px;border-radius:4px;background:#e4e4e4"></div></td><td style="padding-left:5px">${bar(16, 0)}</td></tr></table>
    ${bar(40, 8)}${bar(30)}${bar(44, 10)}${bar(36)}</td></tr></table>`;
  const acts = m.actions.filter(Boolean);
  const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><title>${esc(m.subject)}</title></head>
<body style="margin:0;padding:0;background:#f0efea;-webkit-text-size-adjust:100%">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent">${esc(preheader)}&#8203;&nbsp;&#8203;&nbsp;&#8203;&nbsp;</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f0efea"><tr><td align="center" style="padding:36px 16px 40px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:540px">
  <tr><td style="padding:0 2px 24px">
    <table role="presentation" cellpadding="0" cellspacing="0"><tr>
      <td style="vertical-align:middle;font:700 22px/1 Georgia,'Times New Roman',serif;color:${INK};letter-spacing:-.04em">NV</td>
      <td style="vertical-align:middle;padding-left:12px;font:500 16px/1 ${FONT};color:${INK}">${esc(e.business || 'Nails Voyage')}</td>
    </tr></table>
  </td></tr>
  <tr><td style="background:#ffffff;border:1px solid ${LINE};border-radius:12px;padding:28px 26px">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
      <td style="vertical-align:top">
        <div style="font:400 14px/1.4 ${FONT};color:${GREY}">${esc(m.kicker)}</div>
        <div style="margin-top:4px;font:700 34px/1.15 ${FONT};color:${INK};letter-spacing:-.02em">${esc(m.big)}</div>
        <div style="margin-top:6px;font:400 14px/1.4 ${FONT};color:${GREY}">${esc(m.sub)}</div>
      </td>
      <td width="72" align="right" style="vertical-align:top">${doc}</td>
    </tr></table>
  </td></tr>
  <tr><td style="height:16px;line-height:16px;font-size:0">&nbsp;</td></tr>
  <tr><td style="background:#ffffff;border:1px solid ${LINE};border-radius:12px">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td style="padding:28px 26px 10px">
      <div style="font:500 17px/1.3 ${FONT};color:${INK}">${esc(m.title)}</div>
      <div style="margin-top:20px;font:400 14px/1.4 ${FONT};color:${GREY}">${esc(m.when)}</div>
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:8px">
        <tr><td style="font:400 15px/1.4 ${FONT};color:${INK}">${esc(m.item[0])}</td><td align="right" style="font:400 15px/1.4 ${FONT};color:${INK}">${esc(m.total)}</td></tr>
        ${m.item[1] ? `<tr><td colspan="2" style="padding-top:4px;font:400 13px/1.4 ${FONT};color:${GREY}">${esc(m.item[1])}</td></tr>` : ''}
      </table>
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:12px">
        ${rows.map(([k, v], i) => row(k, v, { faint: true, top: i === 0 })).join('')}
        ${m.total ? row('Total', m.total, { bold: true, top: true }) : ''}
        ${row(m.status[0], m.status[1], { bold: true, top: true })}
      </table>
    </td></tr>
    <tr><td style="border-top:1px solid ${LINE};padding:18px 10px">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
        ${acts.map(([label, href], i) => `<td align="center" width="${Math.floor(100 / acts.length)}%" style="${i ? `border-left:1px solid ${LINE};` : ''}padding:2px 6px"><a href="${esc(href)}" style="font:500 15px/1.4 ${FONT};color:#5c5c5c;text-decoration:none">${esc(label)}&nbsp;&rarr;</a></td>`).join('')}
      </tr></table>
    </td></tr>
    </table>
  </td></tr>
  <tr><td align="center" style="padding:24px 8px 0;font:400 15px/1.5 ${FONT};color:${INK}">
    ${esc(m.foot[0])}<a href="${esc(m.foot[2])}" style="color:${INK};font-weight:700;text-decoration:none">${esc(m.foot[1])}</a>.
  </td></tr>
  <tr><td align="center" style="padding:14px 8px 0;font:400 12px/1.6 ${FONT};color:${GREY}">
    Sent by your booking page at ${esc(SITE.replace(/^https?:\/\//, ''))} because booking alerts are on.
  </td></tr>
</table>
</td></tr></table>
</body></html>`;
  const text = [
    m.kicker, `${m.big}, ${m.sub}`, '', m.title, m.when, [m.item[0], m.item[1]].filter(Boolean).join(', '),
    ...rows.map(([k, v]) => `${k}: ${v}`), ...(m.total ? [`Total: ${m.total}`] : []), `${m.status[0]}: ${m.status[1]}`, '',
    ...acts.map(([l, h]) => `${l}: ${h}`),
  ].join('\n');
  return { html, text };
}

module.exports = async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'POST only' });
  if (!sameSecret(req.headers['x-notify-secret'], process.env.NOTIFY_SECRET)) return res.status(401).json({ error: 'unauthorised' });
  if (!process.env.RESEND_API_KEY || !process.env.NOTIFY_EMAIL) return res.status(500).json({ error: 'RESEND_API_KEY or NOTIFY_EMAIL is not set in Vercel' });
  let e;
  try {
    e = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {};
  } catch {
    return res.status(400).json({ error: 'body is not JSON' });
  }
  if (!e || typeof e !== 'object') return res.status(400).json({ error: 'body is not an object' });
  let m;
  try {
    m = compose(e);
  } catch {
    return res.status(400).json({ error: 'bad booking details' });
  }
  if (!m) return res.status(400).json({ error: 'unknown kind' });
  const { html, text } = render(e, m);
  let r;
  try {
    r = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { authorization: `Bearer ${process.env.RESEND_API_KEY}`, 'content-type': 'application/json' },
      body: JSON.stringify({ from: 'Nails Voyage <onboarding@resend.dev>', to: [process.env.NOTIFY_EMAIL], subject: m.subject, html, text }),
      signal: AbortSignal.timeout(10000), // never hang the function if the email service is slow
    });
  } catch (err) {
    console.error('[notify] Could not reach Resend:', err && err.name);
    return res.status(502).json({ error: 'email service unreachable' });
  }
  if (!r.ok) {
    console.error('[notify] Resend refused the email:', r.status, (await r.text()).slice(0, 300));
    return res.status(502).json({ error: 'email not sent', status: r.status });
  }
  return res.status(200).json({ sent: e.kind });
};
module.exports.compose = compose;
module.exports.render = render;
