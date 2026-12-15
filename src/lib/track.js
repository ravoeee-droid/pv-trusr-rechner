// Funnel events for analytics and ad platforms. Nothing is sent by this file itself:
// events go to tools already on the page (Google Tag Manager via dataLayer, gtag, Meta Pixel).
// Load those tools only after the visitor's consent (cookie banner).
// Events: pv_step (each step), pv_address, pv_result, pv_lead (form sent, the conversion).

import { IS_DEMO } from './brand';

export function track(event, data = {}) {
  if (IS_DEMO || typeof window === 'undefined') return;
  try {
    window.dataLayer = window.dataLayer || [];
    window.dataLayer.push({ event, ...data });
    if (typeof window.gtag === 'function') window.gtag('event', event, data);
    if (typeof window.fbq === 'function' && event === 'pv_lead') window.fbq('track', 'Lead', data);
  } catch { /* analytics must never break the calculator */ }
}
