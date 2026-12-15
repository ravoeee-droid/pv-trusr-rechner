# PV-Trust Solarrechner 3.0 – Übergabe

## Ablauf
1. Adresse (Vorschläge über Photon/OpenStreetMap, Ausweichsuche über Nominatim beim Absenden)
2. Dach einzeichnen auf dem Satellitenbild (Esri World Imagery)
   - Ecken antippen, ersten Punkt antippen = Fläche schließen
   - Ecken lassen sich verschieben, mehrere Dachflächen möglich
   - Traufe (untere Dachkante) antippen = Himmelsrichtung wird berechnet
   - Neigung einstellbar; echte Dachfläche = Fläche von oben / cos(Neigung)
   - Module 430 Wp (1,722 × 1,134 m) werden mit 40 cm Randabstand gelegt, hoch- und querformat, beste Variante gewinnt
   - Fallback: Fläche ohne Zeichnen angeben
3. Verbrauch (Personen, Abschlag in € oder kWh, Strompreis)
4. Extras (Wärmepumpe, E-Auto)
5. Ergebnis mit drei Paketen aus dem echten Dach (Kompakt, Ganzes Dach, Ganzes Dach + Speicher),
   Empfehlung = höchster Vorteil nach 25 Jahren, Kostenkurve, Annahmen
6. Angebot: speichert SolarLead in Base44 und schickt eine Bestätigungsmail (base44.integrations.Core.SendEmail)

## Dateien
- src/pages/SolarFunnel.jsx – Ablauf, Zustand (bleibt bei Neuladen in sessionStorage), Lead-Speicherung
- src/components/pv/* – Schritte, Karte, Kurve, Design (pv.css)
- src/lib/roofGeometry.js – Fläche, Traufe → Ausrichtung, Modulbelegung, Ertragsfaktor
- src/lib/roofModel.js – Dachflächen auswerten, optional Google Solar API für die Neigung
- src/lib/savings.js – Wirtschaftlichkeit; ALLE Preise und Annahmen stehen oben in ASSUMPTIONS
- src/lib/packages.js – Pakete
- base44/entities/SolarLead.jsonc – erweitertes Lead-Schema (u. a. roof_faces mit den Eckpunkten)

## Vor dem Livegang prüfen
- Preise in src/lib/savings.js (pvBase, pvPerKwp, Speicher, Einspeisevergütung) auf eure Konditionen setzen
- Optional VITE_GOOGLE_SOLAR_API_KEY setzen (auf eure Domain beschränkt): dann wird die Dachneigung aus Google-Messdaten vorgeschlagen
- Der früher im Code stehende Google-Key wurde entfernt. Bitte in der Google Cloud Console neu erzeugen/rotieren.

## Vertrauens-Elemente (neu)
Alle Inhalte stehen in **src/lib/trust.js**: Google-Bewertung, Kennzahlen, Kundenstimmen, Referenzanlagen, Ansprechpartner, Versprechen.
- Dort stehen bisher nur **Beispielwerte**. Solange `example: true` gesetzt ist, zeigt die Seite an dieser Stelle „Beispiel“.
- Nur echte Daten eintragen: echte Google-Bewertungen wörtlich und mit Einverständnis, echte Projekte, echte Fotos.
  Erfundene Bewertungen oder Kunden sind irreführend und abmahnfähig (UWG) und verstoßen gegen die Google-Richtlinien.
- Fotos in den Ordner `public/trust/` legen und als `'/trust/datei.jpg'` eintragen. Ohne Foto erscheinen die Initialen.
- Kennzahlen (z. B. „Anlagen installiert“) erscheinen erst, wenn ein Wert eingetragen ist. Leere Listen blenden den Block aus.

Wo was erscheint:
- Startseite: Google-Badge unter der Suche, Kennzahlen, Referenzanlagen, Kundenstimmen
- Verbrauch und Extras: wechselnde Kundenstimme
- Nach Dach und Verbrauch: kurzer Hinweis oben mit Zahlen aus der eigenen Rechnung des Kunden
- Ergebnis: einmaliger Konfetti-Effekt, Google-Badge, „Anlagen wie deine“ (nach Größe sortiert), Kundenstimmen
- Angebot: Ansprechpartner mit Foto, Ablauf, Versprechen, Google-Badge; Danke-Seite mit Ansprechpartner

## Vercel
- Repo in Vercel importieren, Framework „Vite“ wird erkannt (steht auch in vercel.json).
- Umgebungsvariablen in Vercel setzen: `VITE_BASE44_APP_ID` (eure Base44-App-ID) und `VITE_BASE44_APP_BASE_URL` (z. B. https://dashing-solar-trust-flow.base44.app).
- vercel.json leitet `/api/apps` und `/api/app-logs` an **https://dashing-solar-trust-flow.base44.app** weiter, damit Anfragen in Base44 gespeichert werden.
  Hat eure Base44-App eine andere Adresse, diese beiden Zeilen anpassen.
- Ohne diese Einstellungen läuft der Rechner trotzdem, nur das Absenden der Anfrage schlägt mit einer Fehlermeldung fehl.
