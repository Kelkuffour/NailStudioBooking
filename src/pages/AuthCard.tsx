import React, { useEffect, useId, useRef, useState } from 'react';

// Sign up / log in with email. Owners get a one-time link by email (no password).
// This build has no email service yet, so the "check your email" step says so and
// offers the sample dashboard instead of pretending a message was sent.

export type AuthMode = 'signup' | 'login';
export const AUTH_EVENT = 'slotted:auth';
export function openAuth(mode: AuthMode) {
  window.dispatchEvent(new CustomEvent(AUTH_EVENT, { detail: mode }));
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const slugify = (s: string) =>
  s.toLowerCase().replace(/['’]/g, '').normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40);

export function AuthCard() {
  const [mode, setMode] = useState<AuthMode>('signup');
  const [shop, setShop] = useState('');
  const [email, setEmail] = useState('');
  const [errors, setErrors] = useState<{ shop?: string; email?: string }>({});
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const firstField = useRef<HTMLInputElement>(null);
  const emailField = useRef<HTMLInputElement>(null);
  const card = useRef<HTMLDivElement>(null);
  const id = useId();
  const slug = slugify(shop);

  useEffect(() => {
    const on = (e: Event) => {
      const m = (e as CustomEvent<AuthMode>).detail;
      setMode(m);
      setSentTo(null);
      setErrors({});
      card.current?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'center' });
      setTimeout(() => (m === 'signup' ? firstField.current : emailField.current)?.focus({ preventScroll: true }), 350);
    };
    window.addEventListener(AUTH_EVENT, on);
    return () => window.removeEventListener(AUTH_EVENT, on);
  }, []);

  const switchTo = (m: AuthMode) => {
    setMode(m);
    setErrors({});
    setSentTo(null);
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const next: typeof errors = {};
    if (mode === 'signup' && shop.trim().length < 2) next.shop = 'Enter your shop name.';
    else if (mode === 'signup' && slug.length < 3) next.shop = 'Use at least 3 letters or numbers.';
    if (!EMAIL.test(email.trim())) next.email = 'Enter an email address like name@example.com.';
    setErrors(next);
    if (next.shop) return firstField.current?.focus();
    if (next.email) return emailField.current?.focus();
    setBusy(true);
    setTimeout(() => {
      setBusy(false);
      setSentTo(email.trim());
    }, 600);
  };

  if (sentTo) {
    return (
      <div className="auth" ref={card}>
        <div className="auth-done" role="status">
          <h2 className="auth-h">Check your email</h2>
          <p>
            {mode === 'signup' ? 'To finish creating ' : 'To log in to '}
            {mode === 'signup' && slug ? <b>slotted.app/{slug}</b> : 'your account'}, open the link we send to <b>{sentTo}</b>.
          </p>
          <p className="auth-note">This preview can't send emails yet. You can look around the sample dashboard instead.</p>
          <a className="auth-btn" href="#dashboard">Open the sample dashboard</a>
          <button type="button" className="auth-link" onClick={() => setSentTo(null)}>Use a different email</button>
        </div>
      </div>
    );
  }

  return (
    <div className="auth" ref={card}>
      <div className="auth-tabs" role="tablist" aria-label="Account">
        <button type="button" role="tab" id={`${id}-t-signup`} aria-selected={mode === 'signup'} aria-controls={`${id}-panel`} onClick={() => switchTo('signup')}>Create account</button>
        <button type="button" role="tab" id={`${id}-t-login`} aria-selected={mode === 'login'} aria-controls={`${id}-panel`} onClick={() => switchTo('login')}>Log in</button>
      </div>
      <form id={`${id}-panel`} role="tabpanel" aria-labelledby={`${id}-t-${mode}`} className="auth-form" onSubmit={submit} noValidate>
        <h2 className="auth-h">{mode === 'signup' ? 'Get your booking link' : 'Log in to Slotted'}</h2>
        <p className="auth-sub">{mode === 'signup' ? 'Free to set up. We email you a link, no password needed.' : 'We email you a link to log in, no password needed.'}</p>
        {mode === 'signup' && (
          <div className="auth-field">
            <label htmlFor={`${id}-shop`}>Shop name</label>
            <input ref={firstField} id={`${id}-shop`} value={shop} onChange={(e) => { setShop(e.target.value); if (errors.shop) setErrors((x) => ({ ...x, shop: undefined })); }} placeholder="Kofi Cuts" autoComplete="organization"
              aria-invalid={!!errors.shop} aria-describedby={`${id}-shop-hint`} maxLength={60} />
            <p id={`${id}-shop-hint`} className={errors.shop ? 'auth-err' : 'auth-hint'}>
              {errors.shop ?? <>Your link: slotted.app/<b>{slug || 'your-shop'}</b></>}
            </p>
          </div>
        )}
        <div className="auth-field">
          <label htmlFor={`${id}-email`}>Email</label>
          <input ref={emailField} id={`${id}-email`} type="email" inputMode="email" value={email} onChange={(e) => { setEmail(e.target.value); if (errors.email) setErrors((x) => ({ ...x, email: undefined })); }} placeholder="you@example.com"
            autoComplete="email" aria-invalid={!!errors.email} aria-describedby={errors.email ? `${id}-email-err` : undefined} />
          {errors.email && <p id={`${id}-email-err`} className="auth-err">{errors.email}</p>}
        </div>
        <button type="submit" className="auth-btn" disabled={busy}>{busy ? 'Sending…' : mode === 'signup' ? 'Create account' : 'Email me a login link'}</button>
        <p className="auth-foot">
          {mode === 'signup' ? <>Already have an account? <button type="button" className="auth-link" onClick={() => switchTo('login')}>Log in</button></>
            : <>New to Slotted? <button type="button" className="auth-link" onClick={() => switchTo('signup')}>Create an account</button></>}
        </p>
      </form>
    </div>
  );
}
