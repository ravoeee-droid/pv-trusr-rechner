// Brand shown in the funnel. The demo at /demo shows a made-up installer for sales calls,
// marked as a demo on every screen; it never saves leads or sends e-mails.

export const IS_DEMO = typeof window !== 'undefined' && /^\/demo(\/|$)/.test(window.location.pathname);

export const BRAND = IS_DEMO
  ? {
      name: 'Muster Solartechnik',
      company: 'Muster Solartechnik GmbH',
      team: 'Dein Team von Muster Solartechnik',
      footer: 'Demo-Version mit einem erfundenen Musterbetrieb · PV-Trust Solarrechner by Digitale Gewinner',
      imprintUrl: '',
      privacyUrl: '',
    }
  : {
      name: 'PV-Trust',
      company: 'PV-Trust',
      team: 'Dein PV-Trust Team',
      footer: 'PV-Trust · by Digitale Gewinner',
      // Required in Germany: links to your Impressum and Datenschutzerklärung (full URLs).
      imprintUrl: '',
      privacyUrl: '',
    };
