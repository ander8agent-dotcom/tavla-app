# Tavla

Tavla (türkisches Backgammon) gegen den Computer – als installierbare Web-App (PWA) für Handy und PC, auch offline spielbar.

Entstanden aus Andreas' Claude-Artefakt „Tavla – Backgammon gegen den Computer“.

## Regeln

- Türkische Tavla-Regeln: Eröffnungswurf mit einem Würfel, kein Doppelwürfel, kein Backgammon.
- Mars (Gammon) zählt 2 Punkte. Der Sieger beginnt die nächste Partie.
- Hausregeln: Kein „Hit-and-Run“ im Heimfeld (der schlagende Stein bleibt in diesem Zug stehen), Abtragen ist Pflicht, wenn der Würfel es erlaubt.

## Bedienung

- Auf die Würfel tippen oder klicken, um zu würfeln.
- Stein antippen, dann das Ziel. Abtragen auch direkt ins Ablagefach rechts.
- Erzwungene Züge spielt die App selbst, außer beim Herauswürfeln: Dort ist der Stein markiert und du tippst ihn selbst an.
- Der Spielstand bleibt auf dem Gerät gespeichert.

## Installieren

- **iPhone/iPad (Safari):** Seite öffnen → Teilen → „Zum Home-Bildschirm“.
- **Android (Chrome):** Seite öffnen → Menü → „App installieren“.
- **PC (Chrome/Edge):** Seite öffnen → Installieren-Symbol rechts in der Adressleiste.

## Aufbau

| Datei | Inhalt |
| --- | --- |
| `index.html` | Seite und Spielfeld |
| `css/style.css` | Design (Holzbrett, Perlmutt, Schiefer, Steine, Würfel, Layouts) |
| `js/engine.js` | Regel-Engine und KI-Bewertung, ohne Oberfläche |
| `js/app.js` | Spielablauf und Bedienung |
| `sw.js` | Service Worker für Offline-Betrieb |
| `manifest.webmanifest`, `icons/` | App-Name und Symbole |
| `tests/` | Regeltests |

Kein Build-Schritt nötig: Die Dateien werden so wie sie sind ausgeliefert (z. B. über GitHub Pages).

## Entwickeln

```bash
npm test        # Regeltests (Node 18+)
npm start       # lokaler Server auf http://localhost:8080
```

Nach Änderungen an App-Dateien in `sw.js` die `VERSION` erhöhen, damit installierte Apps das Update laden.
