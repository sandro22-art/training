# Training

Trainings-App für Krafttraining und Laufen. Sie läuft als Web-App (PWA) auf dem iPhone. Alle Daten bleiben lokal auf dem Gerät: kein Server, kein Konto.

## Dateien

| Datei | Zweck |
|---|---|
| `index.html` | Grundgerüst und Oberfläche |
| `style.css` | Layout und die vier Designs |
| `app.js` | Logik: Speichern, Diagramme, Woche, Sicherung |
| `sw.js` | Service Worker für den Offline-Betrieb |
| `manifest.webmanifest` | App-Name, Farben, Icons |
| `icons/` | App-Icons (180, 192, 512 px) |

## Veröffentlichen mit GitHub Pages (kostenlos)

Service Worker und Installation funktionieren nur über HTTPS. GitHub Pages liefert HTTPS automatisch. Das Repository ist öffentlich. Darin liegt nur der Code, deine Trainingsdaten bleiben auf dem iPhone.

1. Auf github.com ein kostenloses Konto anlegen, falls noch keins vorhanden ist.
2. Oben rechts auf **+** und dann **New repository** tippen.
   - Name: zum Beispiel `training`
   - Sichtbarkeit: **Public**
   - Auf **Create repository** klicken.
3. Auf der leeren Repository-Seite auf den Link **uploading an existing file** klicken.
4. Den **Inhalt** des Ordners `training-app` ins Fenster ziehen, also `index.html`, `style.css`, `app.js`, `sw.js`, `manifest.webmanifest`, `README.md` und den Ordner `icons`. Den Ordner `training-app` selbst nicht mit hochladen. `index.html` muss direkt auf oberster Ebene liegen.
5. Unten auf **Commit changes** klicken.
6. Im Repository auf **Settings** gehen, dann links auf **Pages**.
7. Unter **Build and deployment** einstellen:
   - Source: **Deploy from a branch**
   - Branch: **main**
   - Ordner: **/ (root)**
   - Dann **Save**.
8. Ein bis zwei Minuten warten und die Seite neu laden. Oben steht dann die Adresse, zum Beispiel `https://DEINNAME.github.io/training/`.

### Änderungen später hochladen

1. Geänderte Dateien wie in Schritt 3 bis 5 erneut hochladen. Gleichnamige Dateien werden ersetzt.
2. In `sw.js` die Zeile `var VERSION = 'training-v1';` hochzählen, zum Beispiel auf `training-v2`, und diese Datei mit hochladen. Ohne neue Version behält das iPhone die alte Fassung aus dem Cache.
3. Die App auf dem iPhone zweimal ganz schließen und wieder öffnen. Beim ersten Öffnen lädt sie die neue Fassung im Hintergrund, beim zweiten wird sie verwendet.

## Zum Home-Bildschirm hinzufügen (iPhone)

1. Die Adresse in **Safari** öffnen. Das muss Safari sein, unter iOS 16.4 und neuer geht es auch aus anderen Browsern.
2. Unten auf das **Teilen**-Symbol tippen (Quadrat mit Pfeil nach oben).
3. Nach unten scrollen und **Zum Home-Bildschirm** wählen.
4. Den Namen "Training" lassen oder ändern und auf **Hinzufügen** tippen.
5. Die App ab jetzt nur noch über das Icon auf dem Home-Bildschirm öffnen.

## Wichtig zu den Daten

- **Getrennte Speicher:** Safari und die Home-Bildschirm-App haben getrennte Speicher. Hast du vorher in Safari Daten eingetragen, ist die App zunächst leer. Übertragen geht so: In Safari unter **Einstellungen**, **Daten als Text erzeugen**, **Kopieren**. Dann in der App unter **Einstellungen** den Text ins Import-Feld einfügen und **Zusammenführen** tippen.
- **Regelmäßig sichern:** Safari kann Website-Daten löschen, wenn eine Seite längere Zeit nicht genutzt wird. Das Löschen der App vom Home-Bildschirm entfernt die Daten ebenfalls. Exportiere deshalb etwa einmal pro Woche und lege den Text zum Beispiel in der Notizen-App ab ("Teilen", dann "Notizen"). Unter Einstellungen zeigt die App, wann zuletzt gesichert wurde, und erinnert nach 14 Tagen.
- **Import:**
  - **Zusammenführen** ergänzt nur fehlende Einträge und erzeugt keine Doppelten.
  - **Ersetzen** löscht vorher alle Einträge auf dem Gerät.

## Bedienhinweise

- Kraft: Sätze, Wiederholungen pro Satz und Gewicht gelten zunächst für alle Sätze. Unter "Sätze einzeln anpassen" lässt sich jeder Satz einzeln ändern (z. B. 8, 8, 6 Wiederholungen oder ein leichteres Gewicht im letzten Satz).
- Dezimalzahlen gehen mit Komma oder Punkt (`62,5` oder `62.5`).
- Die Dauer beim Laufen geht in Minuten (`28,5`) oder als `28:30` bzw. `1:05:00`.
- Übungen werden ohne Rücksicht auf Groß- und Kleinschreibung zusammengefasst. "bankdrücken" und "Bankdrücken" sind also dieselbe Übung.
- Eine Kraft-Einheit ist ein Tag mit mindestens einem Krafteintrag.
- Das Trainingsvolumen ist die Summe aus Wiederholungen × Gewicht über alle Sätze.
- Zwischen Wochen blätterst du mit den Pfeilen oder durch Wischen über die Tagesleiste.
