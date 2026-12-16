# 📦 Scan-Journal

Eine Barcode-Scanner-App, die aus jedem Scan ein Ereignis macht: scannen, anreichern, auswerten. Startete als Lernprojekt-Spike und wächst iterativ in Richtung persönlicher Vorrats-Manager.

**Plattform:** Expo / React Native (iOS & Android) · **Sprache:** TypeScript

## Features

- 📷 **Barcode-Scanner** — Kamera erkennt EAN-13/8, Code128, Code39 und UPC direkt auf dem Gerät
- 🔎 **Produkten-Anreicherung** — Name, Marke, Menge und Produktbild werden parallel über drei freie Datenbanken geladen: [Open Food Facts](https://world.openfoodfacts.org) (Lebensmittel), [Open Beauty Facts](https://world.openbeautyfacts.org) (Kosmetik) und [Open Products Facts](https://world.openproductsfacts.org) (Alltagsprodukte)
- 📓 **Scan-Journal** — jeder Scan wird lokal mit Zeitstempel gespeichert, ganz ohne Account und ohne Backend
- 🏷️ **Manuelles Nachtragen** — unbekannte Produkte lassen sich per Tipp umbenennen, Fehlscans per Long-press löschen
- ⏳ **MHD-Erfassung** — nach dem Scan schlägt die App anhand der Produktkategorie eine plausible Haltbarkeit vor (Fisch 3 Tage, Joghurt 10, Schokolade 180 …), ein Tipp setzt sie
- 🧺 **Bestand & Auswertung** — läuft-bald-ab-Liste, Bestandsübersicht mit „Verbraucht"-Button, Top-5-Produkte der Woche und die Erkennungsrate der Datenbanken

## Architektur-Prinzipien

- **Ereignisse speichern, Zustände berechnen** — der Bestand wird nie gespeichert, sondern aus dem Journal abgeleitet (`scans.filter(s => !s.consumedAt)`)
- **Daten nur an einem Ort** — Auswertungen wie die Erkennungsrate werden aus dem Journal berechnet, nicht doppelt geführt
- **On-device first** — kein Login, kein Server, funktioniert offline; die Produktdatenbanken sind der einzige externe Aufruf

## Projektstruktur

```
src/
├── app/
│   ├── index.tsx    # Scanner-Screen mit Kamera und MHD-Quick-Bar
│   ├── journal.tsx  # Journal: Bestand, Läuft-bald-ab, Top 5
│   └── _layout.tsx  # Navigation (expo-router)
└── lib/
    ├── storage.ts     # Lokale Persistenz (AsyncStorage)
    ├── off.ts         # Parallel-Abfrage der Open-Facts-Datenbanken
    ├── shelflife.ts   # Kategorie → Haltbarkeits-Defaults
    └── dates.ts       # Datums-Helfer
```

## Loslegen

Voraussetzung: [Node.js](https://nodejs.org) und die [Expo Go App](https://expo.dev/go) auf dem Smartphone.

```bash
npm install
npm start
```

Dann den QR-Code mit Expo Go scannen (Handy und Rechner im selben Netzwerk) — oder in Expo Go die angezeigte `exp://`-URL eingeben.

## Roadmap

- [ ] EAS Build: installierbare App statt Expo Go
- [ ] Produktbilder in den Listen anzeigen
- [ ] Einkaufsliste aus abgelaufenen Beständen ableiten
- [ ] Scans an die Open-Facts-Community zurückspenden
- [ ] Später: Sync über mehrere Geräte (z. B. für die WG)
