# Stickman Siege im Google Play Store veröffentlichen

Diese Anleitung führt vom Play-Console-Konto bis zur Produktion. Alles, was im Repository vorbereitet werden konnte, liegt bereit:

| Was | Wo |
| --- | --- |
| Android-Projekt (AAB, Ziel-API 36) | `android/` |
| Build in GitHub Actions | `.github/workflows/android.yml` → Workflow **Android** |
| Datenschutzerklärung | `dist/datenschutz.html` (gespiegelt nach `datenschutz.html`) |
| Store-Texte | `store/de-DE/*.txt` |
| Screenshots 1920 × 1080 | `store/de-DE/screenshots/` |
| App-Symbol 512 × 512 und Feature-Grafik 1024 × 500 | `store/graphics/` |

**Paketname:** `io.github.einzglozz.stickmansiege`. Er lässt sich nach dem ersten Upload nie mehr ändern.

---

## 1. Upload-Schlüssel erstellen (einmalig, auf deinem PC)

Google signiert die App für die Nutzer selbst („Play App Signing“). Du brauchst nur einen **Upload-Schlüssel**, mit dem GitHub das AAB unterschreibt. Dafür ist ein Java-JDK nötig (z. B. Temurin 21).

```bash
keytool -genkeypair -v -keystore stickman-siege-upload.jks -keyalg RSA -keysize 4096 -validity 10000 -alias upload
```

`keytool` fragt nach einem Passwort und nach Namen und Ort; diese Angaben sind nicht öffentlich. Bewahre die Datei `stickman-siege-upload.jks` und das Passwort sicher auf, etwa in einem Passwortmanager. **Lege die Datei nie ins Repository.** Geht sie verloren, kann der Upload-Schlüssel über den Play-Support zurückgesetzt werden. Das dauert aber einige Tage.

Danach die Datei als Base64-Text kopieren:

- **Windows (PowerShell):**
  ```powershell
  [Convert]::ToBase64String([IO.File]::ReadAllBytes("stickman-siege-upload.jks")) | Set-Clipboard
  ```
- **macOS:**
  ```bash
  base64 -i stickman-siege-upload.jks | pbcopy
  ```
- **Linux:**
  ```bash
  base64 -w0 stickman-siege-upload.jks
  ```

## 2. Secrets in GitHub hinterlegen

GitHub → Repository **Stickman-Siege** → **Settings → Secrets and variables → Actions → New repository secret**:

| Name | Inhalt |
| --- | --- |
| `SIEGE_UPLOAD_KEYSTORE_BASE64` | der Base64-Text aus Schritt 1 |
| `SIEGE_UPLOAD_STORE_PASSWORD` | das Keystore-Passwort |
| `SIEGE_UPLOAD_KEY_ALIAS` | `upload` |
| `SIEGE_UPLOAD_KEY_PASSWORD` | das Schlüssel-Passwort (bei `keytool` meist dasselbe wie oben) |

Ohne diese Secrets baut der Workflow trotzdem, aber das AAB ist dann unsigniert und Google lehnt es ab.

## 3. AAB bauen

GitHub → **Actions → Android → Run workflow** → Branch `main` → **Run workflow**. Nach etwa fünf Minuten liegt unten im Lauf das Artefakt **stickman-siege-android**. Es enthält:

- `app-release.aab`: diese Datei kommt in die Play Console,
- `app-debug.apk`: zum direkten Installieren auf einem eigenen Handy,
- den Lint-Bericht.

**Versionsnummern:** `versionCode` = Spielversion × 100 + App-Build-Nummer. v28 ergibt also `2800`. Musst du für dieselbe Spielversion eine korrigierte App hochladen, starte den Workflow mit **android_build** = `1` (ergibt `2801`), dann `2` usw. Eine neue Spielversion (Eintrag in `release-manifest.json`) erhöht die Nummer automatisch.

## 4. Datenschutzerklärung veröffentlichen

1. In `dist/datenschutz.html` die drei gelb markierten Platzhalter ersetzen: Name, Anschrift, Kontakt-E-Mail. Danach `node tools/sync-web.js` ausführen.
2. GitHub Pages einschalten: **Settings → Pages → Source: Deploy from a branch → Branch `main`, Ordner `/ (root)` → Save**.
3. Die Adresse lautet dann **https://einzglozz.github.io/Stickman-Siege/datenschutz.html**. Prüfe einmal im Browser, dass sie lädt.

Die Seite muss öffentlich und ohne Anmeldung erreichbar sein. Als Nebeneffekt läuft auch das Spiel selbst unter https://einzglozz.github.io/Stickman-Siege/.

## 5. App in der Play Console anlegen

**Alle Apps → App erstellen:**

- App-Name: `Stickman Siege`
- Standardsprache: Deutsch (Deutschland) – de-DE
- App oder Spiel: **Spiel**
- Kostenlos oder kostenpflichtig: **Kostenlos**. Das lässt sich später nicht mehr auf kostenpflichtig ändern.
- Beide Erklärungen bestätigen.

## 6. App-Inhalte (Richtlinien)

Unter **Richtlinien → App-Inhalte**. Die Antworten passen zum aktuellen Stand der App: kein Internet, kein Konto, keine Werbung, keine Käufe.

| Abschnitt | Antwort |
| --- | --- |
| Datenschutzerklärung | URL aus Schritt 4 |
| App-Zugriff | Alle Funktionen sind ohne besondere Zugriffsrechte verfügbar |
| Werbung | Nein, die App enthält keine Werbung |
| Einstufung des Inhalts | Fragebogen ausfüllen, Kategorie „Spiel“. Gewalt: ja, gegen Fantasiewesen (Monster) im Comicstil, keine realistische Darstellung, kein Blut. Nutzer interagieren nicht miteinander, keine Käufe, kein Glücksspiel, keine Standortfreigabe. Die Alterseinstufung berechnet das System; ehrlich antworten. |
| Zielgruppe | **13–15, 16–17 und 18+**. Für Altersgruppen unter 13 gilt zusätzlich die Familienrichtlinie mit weiteren Prüfungen. Die Frage, ob die App Kinder anspricht, ehrlich beantworten. |
| Datensicherheit | „Erhebt oder teilt deine App erforderliche Nutzerdatentypen?“ → **Nein**. Spielstände bleiben auf dem Gerät. Sicherungsdateien speichert die Nutzerin oder der Nutzer selbst über die Dateiauswahl; das gilt nicht als Erhebung. |
| Werbe-ID | Die App verwendet keine Werbe-ID |
| Behörden-App, Finanzfunktionen, Gesundheit, Nachrichten | jeweils Nein |

Ändert sich später etwas, etwa durch eine Online-Bestenliste, Werbung oder Analyse, müssen Datenschutzerklärung und Datensicherheit **vor** dem Update angepasst werden.

## 7. Store-Eintrag

**Wachstum → Store-Präsenz → Hauptversion des Store-Eintrags:**

| Feld | Datei |
| --- | --- |
| App-Name (max. 30) | `store/de-DE/title.txt` |
| Kurzbeschreibung (max. 80) | `store/de-DE/short-description.txt` |
| Vollständige Beschreibung (max. 4000) | `store/de-DE/full-description.txt` |
| App-Symbol 512 × 512 | `store/graphics/store-icon-512.png` |
| Feature-Grafik 1024 × 500 | `store/graphics/feature-graphic-1024x500.png` |
| Smartphone-Screenshots (2–8) | `store/de-DE/screenshots/01-…07-*.png` |

Unter **Store-Einstellungen**: Kategorie **Spiele → Action**, Tags nach Wunsch. Außerdem eine Kontakt-E-Mail-Adresse; sie ist im Store öffentlich sichtbar.

## 8. Testen und veröffentlichen

1. **Interner Test** (bis 100 Personen, sofort verfügbar). Unter **Testen → Interner Test → Neuen Release erstellen** das AAB hochladen. Play App Signing beim ersten Mal mit dem von Google verwalteten Schlüssel bestätigen. Als Versionshinweis passt `store/de-DE/release-notes.txt`. Auf mindestens einem echten Handy prüfen: Start, Querformat, Zurück-Geste in Menüs und im Kampf, Sicherung speichern und öffnen, Geisterlauf teilen.
2. **Geschlossener Test.** Für neue private Entwicklerkonten Pflicht: Mindestens **12 Personen** müssen dem Test beitreten und **14 Tage am Stück** dabeibleiben. Tester über eine E-Mail-Liste oder Google Group einladen und ihnen den Opt-in-Link schicken.
3. **Zugriff auf Produktion beantragen.** Erscheint im Dashboard nach den 14 Tagen. Google fragt nach dem Test, etwa wie du Tester gefunden hast und was du geändert hast. Die Prüfung dauert meist bis zu 7 Tage.
4. **Produktion.** Release aus dem geschlossenen Test übernehmen und Länder auswählen. Die erste Prüfung kann einige Tage dauern.

## 9. Wichtig

- Lade **nur** AABs aus dem Workflow **Android** hoch. Die ältere Test-APK im Branch `codex/android-apk` hat einen anderen Paketnamen und eine andere Signatur.
- Google hebt die geforderte Ziel-API jedes Jahr gegen Ende August an. Dann in `android/app/build.gradle` `compileSdk` und `targetSdk` erhöhen, die App testen und ein Update hochladen.
- Das Admin-Labor ist in der App gesperrt. Im Browser bleibt es für Tests erreichbar.
