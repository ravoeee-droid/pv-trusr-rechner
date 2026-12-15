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

## Automatische Dachvermessung (Google Solar API)
Nach der Adresse vermisst Google das Dach selbst: jede Dachfläche mit Neigung, Richtung und Verschattung, dazu die Position
jedes Moduls und sein Jahresertrag. Der Kunde muss nichts zeichnen, er wählt nur Dachflächen an oder ab.
Gibt es für ein Haus keine Daten, fällt der Rechner automatisch aufs Einzeichnen zurück. Auf dem Handy liegt dann ein fertiges
Rechteck auf dem Haus, dessen Ecken man mit dem Finger auf die Dachkanten zieht.

Einrichten (einmalig):
1. In der Google Cloud Console ein Projekt mit Abrechnungskonto anlegen.
2. „Solar API“ und „Map Tiles API“ aktivieren.
3. Einen **neuen** API-Schlüssel anlegen (nicht den alten, der im Base44-Code stand):
   - Anwendungsbeschränkung: Websites (HTTP-Referrer), z. B. `https://eure-domain.de/*` und die Vercel-Adresse
   - API-Beschränkung: nur Solar API und Map Tiles API
   - Unter „Kontingente“ ein Tageslimit setzen, z. B. 500 Solar-Abfragen pro Tag
4. In Vercel die Umgebungsvariable `VITE_GOOGLE_MAPS_API_KEY` mit diesem Schlüssel setzen und neu deployen.
Ohne Schlüssel läuft der Rechner wie bisher nur mit Einzeichnen.

Kosten laut Google-Preisliste (Stand Dezember 2026): Building Insights 10.000 Abfragen pro Monat frei, danach 10 $ je 1.000.
Satellitenbilder (2D Map Tiles) 100.000 Kacheln pro Monat frei, danach 0,60 $ je 1.000.

Regeln von Google, die der Code einhält:
- Solardaten werden nur auf Google-Bildern gezeigt, mit dem Hinweis „Enthält Solardaten von Google“.
- Eingezeichnet wird nie auf Google-Bildern (Nachzeichnen von Google-Bildern ist verboten), sondern auf Esri.
- Die Google-Antwort bleibt nur im Arbeitsspeicher und wird nicht im Browser gespeichert.
- Im Lead stehen bei automatischer Vermessung keine Modul-Koordinaten, nur Anzahl, Leistung, Ertrag und Dachflächen-Kennzahlen.
  Bitte prüft die Google Maps Platform Service Specific Terms zur Solar API, ob das Speichern dieser Kennzahlen für euch passt.
- Statt des offiziellen Google-Logos steht „Google Maps“ als Text in der Quellenzeile. Das offizielle Logo könnt ihr aus
  Googles Brand-Ressourcen einsetzen.

Ertrag: Google liefert den Gleichstrom-Ertrag je Modul (mit Verschattung und Wetter vor Ort). Wir ziehen 15 % für
Wechselrichter und Leitungen ab und rechnen auf unser 430-Watt-Modul um.
Datei: src/lib/googleSolar.js, Ansicht: src/components/pv/RoofAuto.jsx.

### Eingerichteter Stand (Google Cloud und Vercel)

- Google-Cloud-Projekt: `pv-trust-rechner-21934` („PV-Trust Rechner“), mit Rechnungskonto verknüpft.
- Aktiviert: Solar API und Map Tiles API.
- Schlüssel „PV-Trust Rechner Browser“: nur für diese zwei APIs und nur für
  `pv-trust-rechner-30.vercel.app`, die zwei Vercel-Vorschauadressen und `localhost:5173`.
  Eigene Domain später in der Cloud Console unter APIs & Dienste → Anmeldedaten ergänzen.
- Limits: höchstens 10 Dachabfragen pro Minute (ein Tageslimit bietet die Solar API nicht),
  höchstens 3.000 Satellitenkacheln pro Tag.
- Vercel-Variablen: `VITE_BASE44_APP_ID`, `VITE_BASE44_APP_BASE_URL`, `VITE_GOOGLE_MAPS_API_KEY`.
  Nach jeder Änderung an Variablen in Vercel neu bauen (Redeploy).
