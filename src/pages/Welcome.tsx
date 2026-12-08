import React, { useState } from 'react';
import { Business } from '../data';
import { brandVars } from '../lib/color';
import { WELCOME_PHOTO } from '../welcome';

// The first thing a client sees on her link: one photo, her name and Book now.
// No navbar. Book now opens the booking flow (#book); back returns here.
export function Welcome({ biz }: { biz: Business }) {
  const [loaded, setLoaded] = useState(false);
  return (
    <main className={`wl${loaded ? ' is-loaded' : ''}`} style={brandVars(biz.brand)}>
      {WELCOME_PHOTO.src && <img className="wl-photo" src={WELCOME_PHOTO.src} alt="" onLoad={() => setLoaded(true)} />}
      <div className="wl-veil" aria-hidden="true" />
      <div className="wl-body">
        <h1 className="wl-name">{biz.name}</h1>
        {biz.tagline && <p className="wl-tag">{biz.tagline}</p>}
        <a className="wl-btn" href="#book">
          Book now
        </a>
      </div>
      <p className="wl-foot">
        {biz.sample && <>Demo with sample times and prices. </>}
        {WELCOME_PHOTO.credit && <>Photo: {WELCOME_PHOTO.credit}</>}
      </p>
    </main>
  );
}
