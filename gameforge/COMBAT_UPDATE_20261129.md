# Kampf-Update · 29. November 2026

## Nachtrag: kompakte Patch Notes

- Fließtext durch drei Einträge mit jeweils zwei kurzen Stichpunkten ersetzt.
- Drei lokale SVG-Miniaturen, je 48 × 48 Pixel; im Offline-Cache enthalten.
- Browserprüfung bei 568 × 320 und 844 × 390: alle Bilder geladen, Stichpunkte lesbar; X sofort erreichbar. Auf dem kürzeren Bildschirm ist die Karte scrollbar, auf dem größeren vollständig sichtbar. Schließen und Wiederöffnen sowie Escape geprüft, keine Konsolenfehler.
- Spielregeln, Update-Gesehen-Schlüssel und Spielstand bleiben unverändert.

## Verhalten

Das Magazin fasst fünf Salven. Nur ein tatsächlich ausgeführter Angriff kostet eine Salve, unabhängig von Pelletzahl oder gleichzeitig feuernden Waffen. Der fünfte Angriff löst seine Spezialattacke noch aus und startet danach ein automatisches Nachladen von 1,8 Sekunden. Pause, Einstellungen und Hochformat halten den Timer an. Anschließend funktioniert gehaltenes Feuer weiter. Munition gehört zur Runde und wird nicht in das dauerhafte Profil geschrieben.

Normale Waffenintervalle sind um Faktor 1,5 verlängert; die Mindestpause beträgt 0,24 Sekunden. Dauerfeuer bleibt vier Sekunden aktiv, verkürzt die aktuelle Pause höchstens um 25 % und hat eine Mindestpause von 0,20 Sekunden. Es ignoriert weder das Magazin noch das Nachladen. Aufheben setzt laufende Cooldowns und Munition nicht zurück.

Die Update-Übersicht erscheint einmal je Update im Hauptmenü und bleibt dort manuell erreichbar. X, Schließen, Escape und ein Klick außerhalb der Karte schließen sie. Ihr separater Gesehen-Schlüssel verändert den Spielstand nicht. Auch bei gesperrtem Browserspeicher bleibt sie schließbar.

## Prüfung

- 37 automatisierte Node-Tests bestanden: Kernregeln, interaktives Tutorial mit einmaligem Bonus, Save-Sicherung, Endlos-Isolation, alle drei Spielstarts, erfolgreiche/abgewiesene Schüsse, Schrot und Mehrwaffen, Nachladen, Pause/Hochformat, Dauerfeuer und Update-Schließwege.
- Unabhängiger QA-Agent führte dieselbe Suite aus und prüfte zusätzlich blockierten Speicher, automatische Perks ohne Munitionsverbrauch und Reload-Pause in den Einstellungen. Kein blockierender Fehler gefunden.
- Kritischer Review fand einen inkorrekten Fortschrittsring unter Dauerfeuer. Die Anzeige nutzt jetzt das tatsächliche Intervall; eine Regressionserwartung deckt den leeren Ring nach dem Angriff ab.
- Browserprüfung bei 568 × 320: News-X 48 × 48 Pixel sofort erreichbar; Menü passt, Schließen per X/Escape funktioniert, Neuigkeiten bleiben nach Neuladen geschlossen. Fünf Segmente im Tutorial sichtbar, im Kampf leeres Magazin mit Nachladeanzeige beobachtet.
- Browserprüfung bei 1280 × 720: proportionale Arena, Figur und Magazin ohne Überlappung mit Tutorial/HUD. Keine Browser-Konsolenfehler beobachtet.
- Syntaxprüfungen und `git diff --check` bestanden.

Die Browserprüfung simuliert Bildschirmgrößen. Es gab keine Tests auf echten iOS-/Android-Geräten und keinen nachgewiesenen Service-Worker-Upgrade-Test aus einem bereits gecachten Altstand. Ein neuer Cache-Name ist gesetzt. Die Balancewerte wurden rechnerisch und mit Runtime-Tests überprüft, nicht durch einen vollständigen Spieldurchlauf aller 180 Levels.

## Balanceentscheidung

Der Balance-Agent stellte fest, dass drei Sekunden Dauerfeuer beim Basisblaster mit dem neuen Magazin häufig keine zusätzliche Salve erlauben. Die Dauer bleibt deshalb vier Sekunden; die festen extrem kurzen Intervalle entfallen. Ohne Upgrades sinkt der theoretische Blaster-Schaden pro Sekunde vor Nachladen von 41,86 auf 27,91 im Normalmodus und von 211,76 auf 37,21 mit Dauerfeuer. Mit Magazin und Nachladen liegt er bei ungefähr 20,55 beziehungsweise 24,10. Damit bleibt das Powerup hilfreich, ohne das Nachladen zu umgehen.
