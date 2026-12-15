// Checks for the email endpoint (api/notify.js) without sending anything: Resend is replaced by a stub.
// Run:  node tests/notify.test.cjs
const path = require('path');
const handler = require(path.join(__dirname, '..', 'api', 'notify.js'));
let sent = [];
const stub = async (url, o) => { sent.push({ url, ...o, body: JSON.parse(o.body) }); return { ok: true, status: 200, text: async () => '' }; };
global.fetch = stub;
const call = async (headers, body, method = 'POST') => {
  Object.assign(process.env, { NOTIFY_SECRET: 's3cret-abcdefghijklmnop', RESEND_API_KEY: 're_test', NOTIFY_EMAIL: 'owner@example.com' });
  let code, out;
  const res = { status(c) { code = c; return this; }, json(j) { out = j; return this; } };
  await handler({ method, headers, body }, res);
  return [code, out];
};
let failed = 0;
const ok = (c, m) => { console.log(c ? 'PASS ' : 'FAIL ', m); if (!c) failed++; };
(async () => {
  const H = { 'x-notify-secret': 's3cret-abcdefghijklmnop' };
  ok((await call(H, {}, 'GET'))[0] === 405, 'only POST is accepted');
  ok((await call({ 'x-notify-secret': 'wrong' }, {}))[0] === 401 && sent.length === 0, 'a wrong secret is refused and sends nothing');
  ok((await call({}, {}))[0] === 401, 'a missing secret is refused');
  const req = { kind: 'request', business: 'Nails Voyage', client: 'Ama <script>x</script> Boateng', phone: '233245551234', service: 'Acrylic, short', starts_at: '2026-12-15T09:00:00Z', extras: 'Square shape', total: 135, note: 'Gold tips', code: 'AB12CD' };
  const [c1] = await call(H, req);
  const m = sent.at(-1);
  ok(c1 === 200 && m.url === 'https://api.resend.com/emails' && m.body.to[0] === 'owner@example.com' && m.headers.authorization === 'Bearer re_test', 'a request email goes to NOTIFY_EMAIL through Resend');
  ok(!m.body.html.includes('<script>') && m.body.html.includes('&lt;script&gt;'), 'the client name is escaped in the HTML');
  ok(m.body.html.includes('/admin/#requests') && m.body.html.includes('wa.me/233245551234') && m.body.html.includes('GH₵135'), 'the request email has the details and links');
  await call(H, { kind: 'cancelled', client: 'Ama Boateng', service: 'Acrylic, short', starts_at: '2026-12-15T09:00:00Z', code: 'AB12CD', phone: '233245551234' });
  ok(sent.at(-1).body.subject === 'Cancelled: Ama Boateng, Tue 15 Dec, 9:00am', 'cancel email subject');
  await call(H, { kind: 'waitlist', client: 'Esi Mensah', service: 'BIAB, short', day: '2026-12-18', phone: '233551112222' });
  ok(sent.at(-1).body.subject === 'Waitlist: Esi Mensah wants Fri 18 Dec', 'waitlist email subject');
  ok((await call(H, { kind: 'other' }))[0] === 400, 'an unknown kind is refused');
  ok((await call(H, '{not json'))[0] === 400, 'a body that is not JSON is refused, not a crash');
  ok((await call(H, 'null'))[0] === 400, 'an empty JSON body is refused');
  ok((await call(H, { kind: 'request', starts_at: 'not a date' }))[0] === 400, 'a bad date is refused, not a crash');
  const quiet = console.error; console.error = () => {};
  global.fetch = async () => ({ ok: false, status: 403, text: async () => 'refused' });
  ok((await call(H, req))[0] === 502, 'a Resend refusal returns 502');
  global.fetch = async () => { throw Object.assign(new Error('timed out'), { name: 'TimeoutError' }); };
  ok((await call(H, req))[0] === 502, 'an unreachable or slow Resend returns 502');
  console.error = quiet;
  console.log(failed ? `\n${failed} failed` : '\nAll notify checks passed.');
  process.exitCode = failed ? 1 : 0;
})();
