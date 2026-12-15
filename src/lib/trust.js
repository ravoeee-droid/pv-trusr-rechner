// Trust content for the funnel: Google rating, reviews, reference projects, advisor.
//
// IMPORTANT: everything below is EXAMPLE content so you can see the layout.
// Replace it with your real data before going live. Do not publish invented reviews,
// customers or ratings: that is misleading to customers and unlawful (UWG, Google policies).
//
// While `example: true` is set, the page shows a small "Beispiel" tag on that block.
// Set it to false once the block contains your real data.
//
// Photos: put image files into /public/trust/ and reference them as '/trust/name.jpg'.
// Without a photo the page shows the person's initials instead.

import { IS_DEMO } from './brand';

const LIVE = {
  google: {
    example: true,
    rating: 4.9, // average stars from your Google Business Profile
    count: 0, // number of Google reviews; 0 hides the count
    url: '', // link to your Google reviews, e.g. https://g.page/r/.../review
  },

  stats: {
    example: true,
    // short facts shown under the hero; leave value empty to hide an item
    items: [
      { value: '', label: 'Anlagen installiert' },
      { value: '', label: 'Jahre Erfahrung' },
      { value: '', label: 'Meisterbetrieb aus der Region' },
    ],
  },

  advisor: {
    example: true,
    name: 'Vorname Nachname',
    role: 'Dein Solarberater',
    photo: '', // e.g. '/trust/berater.jpg' (square, at least 400 × 400 px)
    phone: '', // e.g. '+49 89 1234567'; shown as a call button
    quote: 'Ich prüfe dein Dach persönlich und melde mich mit einem Festpreis. Keine Hotline, kein Callcenter.',
    responseTime: 'Antwort innerhalb von 24 Stunden',
  },

  reviews: {
    example: true,
    items: [
      { name: 'Kunde A.', place: 'Ort', stars: 5, when: 'vor 2 Wochen', text: 'Hier steht eine echte Google-Bewertung eines Kunden. Kopiere den Text wörtlich und mit Einverständnis.' },
      { name: 'Kundin B.', place: 'Ort', stars: 5, when: 'vor 1 Monat', text: 'Zweite echte Bewertung. Kurz und konkret wirkt am stärksten: was wurde gebaut, wie lief es, was spart es.' },
      { name: 'Kunde C.', place: 'Ort', stars: 5, when: 'vor 2 Monaten', text: 'Dritte echte Bewertung. Am besten mit einem Detail, das nur ein echter Kunde kennt.' },
    ],
  },

  references: {
    example: true,
    items: [
      // kwp, modules, savingEur (per year) and battery come from the real project.
      // photo = picture of the house or system, avatar = optional portrait of the customer.
      { name: 'Familie A.', place: 'Ort', photo: '', kwp: 9.9, modules: 23, battery: 10, savingEur: 1650, quote: 'Ein Satz vom Kunden zu seiner Anlage.' },
      { name: 'Familie B.', place: 'Ort', photo: '', kwp: 14.6, modules: 34, battery: 0, savingEur: 2100, quote: 'Ein Satz vom Kunden zu seiner Anlage.' },
      { name: 'Herr C.', place: 'Ort', photo: '', kwp: 7.3, modules: 17, battery: 7, savingEur: 1240, quote: 'Ein Satz vom Kunden zu seiner Anlage.' },
    ],
  },

  promises: ['Festpreis ohne Nachträge', 'Ein Ansprechpartner von Anfang bis Ende', 'Kostenlos und unverbindlich'],
};

// Content of the sales demo at /demo: a made-up installer ("Muster Solartechnik GmbH").
// Only shown there, with a "Demo" mark in the header and footer. Never use it on a live site.
const DEMO = {
  google: { example: false, rating: 4.9, count: 127, url: '' },
  stats: {
    example: false,
    items: [
      { value: '480+', label: 'Anlagen installiert' },
      { value: '12', label: 'Jahre Erfahrung' },
      { value: '24 h', label: 'bis zum Festpreis-Angebot' },
    ],
  },
  advisor: {
    example: false,
    name: 'Max Mustermann',
    role: 'Dein Solarberater',
    photo: '',
    phone: '',
    quote: 'Ich prüfe dein Dach persönlich und melde mich mit einem Festpreis. Keine Hotline, kein Callcenter.',
    responseTime: 'Antwort innerhalb von 24 Stunden',
  },
  reviews: {
    example: false,
    items: [
      { name: 'Thomas K.', place: 'Planegg', stars: 5, when: 'vor 2 Wochen', text: 'Vom ersten Anruf bis zur fertigen Anlage sieben Wochen. Der Festpreis hat gehalten, und die Monteure haben alles sauber hinterlassen.' },
      { name: 'Sabine W.', place: 'Germering', stars: 5, when: 'vor 1 Monat', text: 'Der Rechner hat 26 Module ausgerechnet, am Ende wurden es 25. Genau so transparent lief auch die Beratung.' },
      { name: 'Markus R.', place: 'Starnberg', stars: 5, when: 'vor 2 Monaten', text: 'Mit Speicher decken wir im Sommer fast alles selbst. Herr Mustermann war jederzeit erreichbar.' },
    ],
  },
  references: {
    example: false,
    items: [
      { name: 'Familie K.', place: 'Gräfelfing', photo: '', kwp: 9.9, modules: 23, battery: 10, savingEur: 1650, quote: 'Unsere Stromrechnung ist um mehr als zwei Drittel gesunken.' },
      { name: 'Familie B.', place: 'Fürstenfeldbruck', photo: '', kwp: 14.6, modules: 34, battery: 0, savingEur: 2100, quote: 'Das ganze Dach belegt, der Überschuss läuft ins Netz.' },
      { name: 'Herr C.', place: 'Puchheim', photo: '', kwp: 7.3, modules: 17, battery: 7, savingEur: 1240, quote: 'Klein, aber genau passend für unser Reihenhaus.' },
    ],
  },
  promises: LIVE.promises,
};

export const TRUST = IS_DEMO ? DEMO : LIVE;

export const initials = (name) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0].toUpperCase())
    .join('');
