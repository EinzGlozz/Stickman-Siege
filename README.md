# Stickman Siege · Version 28

Ein 2D-Stickman-Shooter für Handy und Computer. Du kämpfst gegen Zombies, Skelette, Ghule, Golems, Geister und Dämonen, sammelst Münzen, XP und animierte Powerups, kaufst Upgrades und besiegst Kartenbosse.

## Sofort spielen und auf dem Handy installieren

**Spiel-Link:** [Stickman Siege öffnen](https://stickman-siege-2d-20261106.bestcurry2.chatgpt.site/)

**Nur Querformat.** Im Hochformat erscheint der Drehhinweis und ein laufender Kampf hält an. Die installierte Web-App fordert auf unterstützten Geräten Querformat an.

Die Web-Version läuft lokal in deinem Browser. Spielstände und Einstellungen bleiben im Browserspeicher des jeweiligen Geräts. Für einen Gerätewechsel gibt es die Sicherung in den Einstellungen.

| Gerät | Installation |
| --- | --- |
| **Android** | Den Spiel-Link in **Chrome** öffnen → Menü **⋮** → **App installieren** oder **Zum Startbildschirm hinzufügen**. |
| **iPhone / iPad** | Den Spiel-Link in **Safari** öffnen → **Teilen** → **Zum Home-Bildschirm** → **Hinzufügen**. |
| **PC / Mac** | [Offline-Paket als ZIP herunterladen](downloads/Stickman-Siege-PC-v28.zip), entpacken und `index.html` öffnen. Das Browserfenster muss breiter als hoch sein. In Chrome oder Edge kann die Web-App über das Installationssymbol in der Adressleiste installiert werden. |

Android und iOS verwenden bis zum Play-Store-Start die installierbare Web-App.

## Android-App

Unter `android/` liegt die native App für Google Play: Sie zeigt dasselbe Spiel aus `dist/` offline in einer WebView an. Sie braucht keine Berechtigungen, auch keinen Internetzugriff. Die Zurück-Geste führt durch die Menüs und pausiert einen laufenden Kampf. Sicherungen und Geisterläufe speichert sie über die Android-Dateiauswahl. Das Admin-Labor ist in der App gesperrt.

- **Bauen:** GitHub → **Actions → Android → Run workflow**. Das Artefakt enthält das AAB für Google Play, eine Debug-APK und den Lint-Bericht. Lokal mit JDK 21 und Android SDK 36: `cd android && ./gradlew bundleRelease assembleDebug`.
- **Version:** `versionCode` = Spielversion × 100 + `-PandroidBuild` (Standard 0), `versionName` = Spielversion. Beides kommt aus `release-manifest.json`.
- **Veröffentlichen:** Schritt für Schritt in [`store/PLAY_STORE.md`](store/PLAY_STORE.md), mit Upload-Schlüssel, Secrets, Formularantworten und Testphase. Store-Texte, Screenshots und Grafiken liegen in `store/`, die Datenschutzerklärung in `dist/datenschutz.html`.

## Neu in v28

- **Neue Helden.** Fallensteller, Nachtfalke, Sicheljäger, Felsbrecher, Funkentüftler und Sturmrufer ersetzen die bisherigen Helden-Skins mit eigenem Aussehen. Gekaufte und ausgerüstete Skins bleiben erhalten, Spezialattacken und Preise sind unverändert.

## Neu in v27

- Joystick und Feuerbutton sind auf Tablets standardmäßig größer. Unter **Einstellungen → Handy-Steuerung** kannst du ihre Größen unabhängig auf 75–175 % stellen. Die Werte werden automatisch gespeichert. Bei wenig Platz kann das Spielfeld die tatsächliche Größe begrenzen.

## Neu in v26

- **Meisterschaft.** In der Kampagne gibt ein Schadenspunkt einen Meisterschaftspunkt für die auslösende Waffe. Ein Kill gibt zusätzlich 40 Punkte. Jede Waffe hat fünf Stufen und bis zu 8 % mehr Schaden bei voller Meisterschaft. Bonus und Fortschritt stehen unter **Ausrüstung → Waffen**. Nachtgarten und Training haben eigene Regeln.
- **Boss-Phasen.** Die sechs Kampagnenbosse schalten bei halbem Leben in Phase 2. Die eigene Ansage erscheint in der Boss-Leiste. Angriffe behalten ihre Warnzeit und folgen danach schneller aufeinander.
- **Zieltest.** Im Admin-Labor zuerst das Testprofil aktivieren und **Zieltest öffnen · DPS** wählen. Zwei Zielpuppen eignen sich für Durchschuss und Kettenfunke. Die Anzeige rechnet Schaden aus den letzten fünf aktiven Sekunden auf eine Sekunde um. Der Zähler umfasst normale Waffen, Synergien, automatische Perks und Spezialangriffe. Über Pause gelangst du zur Ausrüstung oder kannst die Messung neu starten.
- **Medaillen.** Unter **Aufträge → Medaillen** stehen sechs Abzeichen für besiegte Kartenbosse, die beste Kill-Serie und die tiefste Nachtgarten-Welle. Die Sicherung enthält Meisterschaft und erreichte Medaillenfortschritte.

## Neu in v25

- **Synergien.** Bogen + Autopfeile geben mehr Durchschuss. Ziegelwerfer + Ziegelregen vergrößern Explosionen. Fußballkanone + Ballhagel geben einen zusätzlichen Abpraller. Der Schutzorb ergänzt je nach Waffe Frostschrot, Kettenfunke und Sammelfeld.
- **Wochenmutatoren.** In der Bestenliste wählst du Standard oder den Wochenmutator. Glas-Kanone, Adrenalin und Perk-Fokus wechseln montags um 00:00 UTC. Jede Kategorie hat eigene Läufe und Geister. Ein laufender Versuch behält seine Regeln. Geisterdateien der Version 1 gehören zur Standardliste.
- **Karten.** Deckungsgras erhöht das Lauftempo, Rückenwind das Projektiltempo, Grabnebel verringert die Reichweite von Fernkampfmonstern. Glutstein verstärkt Salven nahe Deckung, Glatteis beschleunigt auf markierten Feldern und Leitbahnen vergrößern dort den Sammelradius.
- **Spielgefühl.** Der Nachladestreifen zeigt den Fortschritt bis zum vollen Magazin. Der Magnetimpuls jeder fünften Eliminierung einer Serie erhöht zwei Sekunden lang den Sammelradius. Die optionale Einstellung für hohen Kontrast macht Warnflächen besser erkennbar. Zielhilfe ist standardmäßig aktiv. Ohne Zielhilfe nutzt Touch die letzte Bewegungsrichtung. Die Maus zielt weiterhin direkt.
- **Auswertung.** Nach Boss-Siegen und beendeten Nachtgarten-Läufen siehst du die beste Serie, Ausrüstungseffekte, Beute und den letzten gemeinsamen Wellenvergleich mit dem Geist.
- **Sicherung.** Das Spiel ergänzt bei älteren lokalen Daten `schemaVersion: 1`. Das JSON-Backup-Format bleibt kompatibel. Eine Vorschau geht der Wiederherstellung voraus, und ein vorheriger Stand lässt sich zurückholen. Ein unbekanntes Schema bleibt lokal geschützt.

## Releases v13 bis v28

| Version | Änderungen |
| --- | --- |
| [v28](https://github.com/EinzGlozz/Stickman-Siege/releases/tag/v28) | Neue Helden-Skins mit eigenem Aussehen |
| [v27](https://github.com/EinzGlozz/Stickman-Siege/releases/tag/v27) | Skalierbare Touch-Steuerung für Handy und Tablet |
| [v26](https://github.com/EinzGlozz/Stickman-Siege/releases/tag/v26) | Meisterschaft, Boss-Phasen, Zieltest und Medaillen |
| [v25](https://github.com/EinzGlozz/Stickman-Siege/releases/tag/v25) | Synergien, Wochenmutatoren und Spielstand-Migration |
| [v24](https://github.com/EinzGlozz/Stickman-Siege/releases/tag/v24) | Kompaktes Tutorial |
| [v23](https://github.com/EinzGlozz/Stickman-Siege/releases/tag/v23) | Safari-Zoomschutz |
| [v22](https://github.com/EinzGlozz/Stickman-Siege/releases/tag/v22) | Neue Figuren |
| [v21](https://github.com/EinzGlozz/Stickman-Siege/releases/tag/v21) | Aufträge und Siege Pass |
| [v20](https://github.com/EinzGlozz/Stickman-Siege/releases/tag/v20) | Spiel im Querformat |
| [v19](https://github.com/EinzGlozz/Stickman-Siege/releases/tag/v19) | Skin-Studio, Themes und Touch-Steuerung |
| [v18](https://github.com/EinzGlozz/Stickman-Siege/releases/tag/v18) | Kürzeres Patch-Archiv |
| [v17](https://github.com/EinzGlozz/Stickman-Siege/releases/tag/v17) | Blätterbares Patch-Archiv |
| [v16](https://github.com/EinzGlozz/Stickman-Siege/releases/tag/v16) | Menüs und Munitionsanzeige |
| [v15](https://github.com/EinzGlozz/Stickman-Siege/releases/tag/v15) | Wochenliste, Geister und Wellenwahl |
| [v14](https://github.com/EinzGlozz/Stickman-Siege/releases/tag/v14) | Kompakte Patch Notes |
| [v13](https://github.com/EinzGlozz/Stickman-Siege/releases/tag/v13) | Nachtgarten und Kampf-Balance |

## Aufträge und Siege Pass

- Drei Wochenaufträge und drei dauerhafte Meilensteine stehen unter **Aufträge** im Hauptmenü. Abgeholte Ziele geben Münzen und einen Passpunkt. Kampagnenziele zählen normale Kämpfe, Nachtgarten-Ziele zählen deine geschafften Wellen.
- Die Wochenziele beginnen montags um 00:00 Uhr UTC neu. Die Passpunkte und bereits abgeholten Passbelohnungen bleiben bestehen.
- Der kostenlose **Siege Pass „Aufbruch“** hat sechs Stufen. Neben Münzen gibt es den Treffer-Effekt **Nachleuchten** und den Hintergrund **Polarlicht**. Freigeschaltete Kosmetik lässt sich im Studio aktivieren.

## Skin-Studio

- **Eigener Skin.** Wähle über **Studio** je eine Farbe für Kopf, Körper, Arme und Beine. Drei Plätze sowie die Muster „Ohne Muster“ und „Streifen“ sind frei. „Punkte“ kostet 120 Münzen. Zwei weitere Plätze kosten nacheinander 250 und 450 Münzen. „Speichern & tragen“ aktiviert den Entwurf. „Zurücksetzen“ setzt den offenen Entwurf auf die Standardfarben.
- **Themes & Effekte.** Drei zusätzliche Hintergründe kosten 180 bis 340 Münzen, drei Trefferstile 120 bis 240 Münzen. Jede Option ist vor dem Kauf in der Vorschau sichtbar. Kosmetik und Münzstand werden zusammen lokal gespeichert und in Spielstandsicherungen übernommen.
- **Vorhandene Skins.** Freigeschaltete Skins findest du weiterhin unter **Upgrades & Skins → Skins**. Dein eigener Skin nutzt die bereits ausgerüstete Spezialattacke.

## Neu im Nachtgarten

- **Wochenliste und Geisterrennen.** Die meisten geschafften Wellen zählen, bei Gleichstand entscheidet die kürzere Spielzeit. Dein Wochenrekord erscheint ab der ersten geschafften Welle. Die Liste wechselt montags um 00:00 Uhr UTC.
- **Mit Freunden vergleichen.** Öffne im Hauptmenü „Bestenliste“, wähle optional einen Spitznamen und tippe auf „Lauf teilen“. Empfänger laden die JSON-Datei über „Datei öffnen“ und wählen „Geist starten“. Die Rangliste ist lokal, importierte Rekorde sind ungeprüft. Die Spur zeigt die ersten 30 Minuten. Zwischen den Wellen siehst du den Zeitabstand zum Geist.
- **Wellenwahl.** Zwischen regulären Wellen stehen Standard, XP-Rausch mit doppelter XP bei 18 % mehr Gegnertempo und Schwarm mit zwei zusätzlichen Gegnern bei 20 % mehr Münzen pro Gegner zur Wahl. Die Auswahl gilt jeweils eine Welle.
- **Kill-Serien.** Ein Abschuss innerhalb von zehn aktiven Sekunden verlängert die Serie. Die Tonhöhe steigt, und alle fünf Abschüsse gibt es einen zusätzlichen Effekt.

## Kampf-Update vom 29.11.2026

- **Fünf Salven:** Über der Figur zeigen fünf beleuchtete Segmente die übrigen Salven. Nach dem fünften Schuss lädt das Magazin automatisch 1,8 Sekunden nach. Schrot und gleichzeitig feuernde Waffen verbrauchen zusammen eine Salve. Automatische Perks bleiben unabhängig.
- **Langsamere normale Schüsse:** Die Grundintervalle sind um 50 % länger. Der Blaster schießt ohne Upgrades alle 0,645 statt 0,43 Sekunden. Auch mit Upgrades bleibt eine Mindestpause bestehen.
- **Dauerfeuer abgeschwächt:** Vier Sekunden lang höchstens 25 % kürzere Schusspausen, statt der bisherigen festen 0,085 Sekunden. Magazin und Nachladen gelten weiter. Das Einsammeln setzt weder Munition noch laufende Cooldowns zurück.
- **Kompakte Patch Notes:** Kurze Stichpunkte mit kleinen Illustrationen für Magazin, Feuer-Balance und Nachtgarten. Die Übersicht erscheint einmal pro Update, lässt sich sofort per X, Escape oder „Schließen“ schließen und im Hauptmenü über „Updates“ erneut öffnen.
- **Nachtgarten:** Eigenständiger Endlosmodus mit unbegrenzt steigenden Wellen und Bossen alle fünf Wellen. Käufe gelten nur für den aktuellen Lauf und verändern die Kampagnen-Upgrades nicht.

Die Überprüfung und ihre Grenzen stehen in [gameforge/COMBAT_UPDATE_20261129.md](gameforge/COMBAT_UPDATE_20261129.md).

## Neu in Version 12

- **Elite-Monster:** Ab Level 5 kann in einer regulären Welle selten ein golden markiertes Monster auftauchen. Pro Welle ist höchstens eines möglich; es hat etwas mehr Leben und Tempo und lässt nach dem Sieg genau ein Powerup zusätzlich zu Münzen und XP fallen. Bosskampf und Tutorial bleiben ohne Elite-Monster.
- **Beute-Kompass:** Liegt ein Powerup außerhalb der sichtbaren Arena, zeigt ein kleiner Pfeil am Spielfeldrand seine Richtung und sein Symbol. Er verschwindet, sobald die Beute gesammelt wurde oder abläuft. Dafür ist keine zusätzliche Handy-Taste nötig.

## Seit Version 11 enthalten

- **Proportionales Spielfeld:** Die Zeichenfläche übernimmt nach Größen- und Orientierungsänderungen sofort die tatsächliche Breite und Höhe. Kisten sind quadratisch; die Figur bleibt auf kurzen Querformat-Bildschirmen oberhalb der Tutorialkarte sichtbar.
- **Joystick löst zuverlässig:** Verliert das Handy die Fingererfassung, wird der Stick sofort neutral. Dasselbe gilt beim Pausieren, beim Wechsel in ein Menü und wenn die App in den Hintergrund geht. Ein kleiner Totbereich verhindert unbeabsichtigtes Loslaufen durch Berührungen nahe der Mitte.

## Seit Version 10 enthalten

- **Lebendigere Karten:** Kleine, kartenfarbene Lichtpunkte und ein sanft pulsierender Ring am Startbereich beleben die Arena. Der Partikelregler steuert ihre Stärke; bei 0 % oder aktivierter Option für reduzierte Bewegung bleiben sie aus.
- **Leuchtende Menüs und Buttons:** Langsam wandernde Hintergrundakzente, sanfte Lichtläufe auf Schaltflächen und ein pulsierender Feuerknopf. „Menü-Effekte“ im Grafik-Reiter schaltet die Menüanimationen aus; reduzierte Bewegung wird berücksichtigt.

## Seit Version 9 enthalten

- **Klarer Levelstart:** Jede Karte beginnt in einer freien Zone in der Mitte. Eine dezente Markierung zeigt den Startbereich; die Kamera hält die Figur beim Tutorial etwas höher, damit die Anleitung sie nicht verdeckt.
- **Übersichtliches Querformat:** Kartenname, Leben, Münzen und XP stehen in einer kompakten Zeile. Die Tutorial-Anleitung sitzt zwischen Joystick und Feuerknopf. Das Startmenü passt ohne abgeschnittene Überschrift auf kleine Handybildschirme.
- **Ruhigeres Grasland:** Kleinere Bodenflecken ersetzen die großen ovalen Flächen.

## Seit Version 8 enthalten

- **Verstecktes Admin-Menü:** Tippe auf der Startseite zweimal schnell auf den roten Punkt nach „SIEGE“. Am PC kann der Punkt zweimal per Maus oder Enter aktiviert werden. Der Admin-Schalter erscheint nicht mehr in den allgemeinen Einstellungen.
- **Mehr Admin-Einstellungen:** Im Admin-Labor kannst du Unverwundbarkeit und „Ein Treffer“ aktivieren sowie Monstertempo und Spawnrate einstellen. Diese Optionen wirken ausschließlich im lokalen Admin-Testprofil und werden getrennt vom normalen Spielstand gespeichert.

## Seit Version 7 enthalten

- **Spielstand sichern:** Einstellungen → „Sicherung herunterladen“ speichert das normale Spielerprofil als JSON-Datei. Das Admin-Testprofil wird nicht exportiert.
- **Spielstand wiederherstellen:** Eine Sicherungsdatei wird vorab geprüft. Eine Vorschau zeigt Münzen, Kartenfortschritt und Skin. Erst „Diesen Stand wiederherstellen“ ersetzt den normalen Spielstand. Der vorherige Stand lässt sich anschließend über „Letzten Stand zurückholen“ wiederherstellen.
- **Handywechsel:** Öffne die Site auf dem neuen Gerät und wähle in den Einstellungen die heruntergeladene Sicherung aus. Die Datei bleibt bei dir; es gibt keine Cloud-Synchronisierung.

## Bereits enthalten

- **Startseite:** Der Stickman bewegt Körper, Arme und Beine mit einer dezenten, flüssigen Idle-Animation. Die Animation lässt sich im Grafik-Reiter ausschalten und respektiert reduzierte Bewegung des Betriebssystems.
- **Einstellungen aus der Pause:** Ton, Grafik, Handy-Steuerung und PC-Steuerung sind während einer pausierten Runde erreichbar. Zurück führt in die Pause, ohne die Runde fortzusetzen.
- **Neuer Klang:** Ein dichterer Rhythmus für normale Levels und Bosskämpfe; leisere SFX und ein Audiobegrenzer reduzieren Übersteuerung.
- **Vier Einstellungsreiter:** Ton, Grafik, Handy-Steuerung und PC-Steuerung. Grafik bietet Regler für Partikel, Kamerawackeln und Menüanimation.

- **Interaktive Trainingskarte:** Sieben echte Aufgaben führen durch Bewegung, Schießen, Beute, Deckung, Powerup, Probe-Upgrade und Bosskampf. Die Karte wird beim ersten Spielstart automatisch angeboten und kann später über das Menü wiederholt werden. Überspringen ist möglich; der Fortschritt bleibt dann ohne Belohnung.
- **Einmaliger Abschlussbonus:** Erst nach dem besiegten Übungsboss erhält das normale Profil 300 Münzen. Trainingsbeute ist nur zur Übung. Wiederholungen und das Admin-Testprofil geben keinen weiteren Bonus.

- **6 Karten mit je 30 Levels:** Grasland, Wüste, Friedhof, Vulkaninsel, Frostfestung und Neonruinen. Level 30 jeder Karte enthält einen Boss und schaltet die nächste Karte frei.
- **Monster mit eigenen Angriffen:** Zombies und Ghule greifen im Nahkampf an, Skelette schießen Pfeile. Jeder Kartenboss besitzt eine eigene normale und eine eigene Superattacke: Dornen/Wurzeln, Sandlanzen/Sandsturm, Geister/Grabruf, Lavakugel/Eruption, Eissplitter/Frostnova oder Energiestrahl/Kreuzblitz. Die Angriffe werden vor dem Treffer sichtbar angekündigt.
- **Schwierigere Wellen:** Mehr Gegner pro Welle, etwas stärkere Gegner in späteren Wellen und längere normale Schusspausen. Dauerfeuer gibt einen begrenzten, vorübergehenden Tempovorteil.
- **Beute und Entwicklung:** Jeder besiegte Gegner lässt Münzen und XP fallen. Dazu kommen zufällige Powerups wie 4 Sekunden Dauerfeuer, Unsterblichkeit, Doppelschaden, Super-Magnet und Zeitlupe.
- **Ausrüstung:** Acht teurer werdende Upgrades, sechs Waffen, drei gleichzeitig ausrüstbare Waffen und zwei automatische Perks wie Pfeile, Ziegel oder Fußbälle.
- **Helden-Skins:** Fallensteller, Nachtfalke, Sicheljäger, Felsbrecher, Funkentüftler, Sturmrufer und Schattenninja kosten Münzen und besitzen eigene Spezialattacken und Animationen. Bereits gekaufte Skins aus älteren Versionen bleiben erhalten.
- **Steuerung und Klang:** Einstellbare Lautstärken für Musik und Effekte, frei belegbare Computertasten und anpassbare Positionen der Handy-Buttons. Die Musik wird im Browser erzeugt und wechselt im Bosskampf das Tempo.
- **Admin-Testprofil:** Im versteckten Admin-Labor lässt sich ein lokales Testprofil mit unbegrenzten Ressourcen und allen Freischaltungen aktivieren. Es ist kein Online-Konto und bietet keine Zugriffssicherheit.

## Steuerung

| Gerät | Bewegung | Schießen | Pause |
| --- | --- | --- | --- |
| Handy | Linker Joystick | Rechter Feuer-Button | Taste oben rechts |
| Computer | WASD oder Pfeiltasten | Leertaste oder Mausklick | P oder Escape |

Unter **Einstellungen → Handy-Steuerung** kannst du Positionen, Joystick-Radius und Totzone anpassen. Halte Feuer und Stick gleichzeitig, um dich beim Schießen zu bewegen. Unter **Grafik** findest du „Bewegung reduzieren“. Die [Handy-Prüfliste](gameforge/MOBILE_QA.md) beschreibt die noch offenen Gerätetests.

## Entwicklung und Tests

Die Web-App liegt in `dist/` und verwendet keine externen Runtime-Pakete. GitHub Pages nutzt die gespiegelten Dateien im Repository-Hauptverzeichnis. Änderungen an der Anwendung kommen in `dist/`.

```sh
node tools/sync-web.js
node tools/sync-web.js --check
node --test tests/*.test.js
python3 -m http.server 8765 --directory dist
```

Der lokale Server läuft unter `http://localhost:8765`. Bei jedem Push und Pull Request prüft der Workflow **Tests** die Synchronisierung, die Syntax und die Node-Tests.

### Neue Version

Die Versionsnummer steht nur in `release-manifest.json`: Der höchste Eintrag ist die aktuelle Version. `node tools/sync-web.js` trägt sie in Cache-Namen und Asset-Links (`dist/sw.js`, `dist/index.html`), in `UPDATE_ID` (`dist/core.js`) sowie in Titel und ZIP-Link dieses README ein und spiegelt danach `dist/` ins Hauptverzeichnis.

1. In `release-manifest.json` einen Eintrag mit neuer `version` und dem ZIP-Pfad ergänzen.
2. Oben in `dist/index.html` die Patch Notes `data-patch="vNN · …"` und `release-notes/vNN.md` schreiben.
3. `node tools/sync-web.js` ausführen und das PC-ZIP aus `dist/` unter dem eingetragenen Pfad ablegen.
4. `node tools/sync-web.js --check` meldet fehlende Stellen, Patch Notes, Release Notes oder das ZIP.

Der Workflow **Publish Stickman Siege versions** veröffentlicht ZIP und Release Notes, sobald eine Änderung an `release-manifest.json` auf `main` landet. Auf anderen Branches wird nichts veröffentlicht.

`tools/generate_icons.py` erzeugt die App-Icons. Der Quellcode liegt auch im [GitHub-Repository](https://github.com/EinzGlozz/Stickman-Siege). GitHub Pages ist zusätzlich nutzbar, sobald es im Repository unter **Settings → Pages → Deploy from a branch → main / (root)** aktiviert wird.
