'use client';

import { useEffect } from 'react';

/** Registers the service worker for the PWA offline shell. */
export function SwRegister() {
  useEffect(() => {
    if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;
    if (process.env.NODE_ENV !== 'production') return; // SW only in prod builds
    navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(() => {
      /* offline shell is a progressive enhancement */
    });
  }, []);
  return null;
}