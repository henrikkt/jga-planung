# JGA Planung: Produkt- und Technikplan

## Kurzfassung
- **Frontend:** Vite, React, TypeScript, Tailwind, als PWA (installierbar auf dem Homescreen)
- **Backend:** Supabase in der EU-Region (Frankfurt). Postgres mit Row Level Security (RLS) über Gruppenmitgliedschaft, Login per E-Mail-Code (OTP), Realtime und Storage
- **Zugang:** Einladungslink in der WhatsApp-Gruppe, dann Login und Beitritt. Die Braut wird nie eingeladen. Ohne Mitgliedschaft gibt die Datenbank keine Daten heraus.
- **Hosting:** GitHub Pages (für ein privates Repo braucht man GitHub Pro) oder Cloudflare Pages (kostenlos, auch mit privatem Repo)

## 1. Funktionen

### MVP (Phase 1)
1. **Event und Einladungslink:** Name, Zeitraum, Ort. Der Link läuft ab oder lässt sich widerrufen. Rollen Orga und Mitglied. Knopf „In WhatsApp teilen“.
2. **Ideensammlung:** Kategorien (Aktivität, Location, Motto, Essen, Übernachtung). Link, Foto, Kostenschätzung. Daumen hoch/runter, Kommentare. Status: offen, engere Wahl, gebucht, verworfen.
3. **Umfragen:** Einfach- oder Mehrfachauswahl, anonym möglich, mit Deadline. **Terminumfrage wie bei Doodle** (ja/vielleicht/nein, als Matrix). Eine Idee lässt sich direkt als Umfrage-Option übernehmen.
4. **Ablaufplan:** Timeline der JGA-Tage mit Zeit, Ort (Maps-Link), Notiz und verantwortlicher Person
5. **Aufgaben:** Zuständige Person, Fälligkeit, erledigt-Haken, Filter „Meine Aufgaben“
6. **Kosten teilen (wie Splitwise light):** Wer hat was bezahlt, gleiche oder individuelle Aufteilung, **der Anteil der Braut wird auf alle umgelegt**. Salden und Ausgleichsvorschläge, optional mit PayPal-Link.
7. **Teilnehmerliste:** Zusage pro Person (RSVP), Allergien und Ernährung (freiwillig)
8. **Startseite:** Countdown, offene Umfragen, nächste Aufgaben. Updates kommen live.

### Phase 2
- Infoboard mit angepinnten Ankündigungen
- Export in den Kalender (.ics), einzelne Termine oder der ganze Ablauf
- Pack- und Einkaufsliste („ich bringe mit“)
- Ablage für Dateien und Fotos (Tickets, Buchungsbestätigungen, Fotos danach), Bilder werden vor dem Upload komprimiert
- Aktivitäts-Feed und Anzeige für Ungelesenes

### Phase 3 / optional
- Push-Benachrichtigungen (auf iOS nur, wenn die App installiert ist). Bis dahin übernimmt WhatsApp die Benachrichtigung über die Teilen-Knöpfe.
- E-Mail-Zusammenfassung, Vorlagen wie eine Checkliste für einen typischen JGA
- **Bewusst weggelassen:** eigener Chat (dafür gibt es WhatsApp) und eine Ansicht für die Braut

## 2. Architektur
- **Frontend:** React 19, TypeScript, Vite, TanStack Query, Tailwind und shadcn/ui, vite-plugin-pwa, date-fns (de), zod
- **Routing:** HashRouter, das funktioniert ohne Tricks auf GitHub Pages
- **Login:** 6-stelliger E-Mail-Code statt Magic Link. Magic Links öffnen sich auf dem Handy oft im falschen Browser (WhatsApp-In-App-Browser oder statt der installierten PWA). Die Session bleibt dauerhaft bestehen.
- **E-Mail-Versand:** eigenes SMTP (z. B. Brevo, EU), weil der eingebaute Mailer von Supabase stark limitiert ist
- **Deployment:** GitHub Action (Build und Deploy auf Pages). `VITE_SUPABASE_URL` und `VITE_SUPABASE_ANON_KEY` liegen als Repo-Secrets.
- **Schlüssel:** Der Anon-Key darf im Frontend stehen, die Daten schützt RLS. Der service_role-Key kommt **nie** ins Frontend.

### Überraschung schützen
- Die Braut bekommt keine Einladung. Für Nichtmitglieder ist durch RLS nichts lesbar.
- Neutrale Link-Vorschau in WhatsApp: kein Name der Braut im Titel oder in der URL
- Einladungslinks laufen ab und lassen sich widerrufen. Optional müssen Orga-Leute neue Beitritte bestätigen.

## 3. Datenmodell (Supabase/Postgres)
`profiles`, `events`, `memberships` (Rolle, Status, RSVP), `invites` (Token, Ablaufdatum, maximale Nutzungen, Widerruf), `ideas`, `idea_reactions`, `polls`, `poll_options`, `poll_votes`, `calendar_events`, `tasks` (list_type: todo, packing, shopping), `expenses`, `expense_shares`, `settlements`, `announcements`, `comments`, `files`, dazu die View `balances`.

- Beträge werden als ganze Zahlen in Cent gespeichert.
- RLS ist auf allen Tabellen aktiv. Die Hilfsfunktionen `is_member(event_id)` und `is_organizer(event_id)` sind `security definer`.
- **Lesen:** alle Mitglieder
- **Anlegen:** alle Mitglieder, als `created_by = auth.uid()`
- **Ändern und Löschen:** die Person, die den Eintrag angelegt hat, oder Orga-Leute
- **Beitritt:** ausschließlich über die RPC `accept_invite(token)`
- **Storage:** privater Bucket `event-files/{event_id}/…` mit Policy über die Mitgliedschaft, Zugriff über signierte URLs

## 4. Datenschutz und Limits
- Supabase-Region EU (Frankfurt). Den AVV/DPA von Supabase akzeptieren.
- Keine Tracker, Schriften selbst gehostet. Kurze Datenschutzseite.
- Allergien sind Gesundheitsdaten, deshalb nur freiwillig angeben und nur für Mitglieder sichtbar.
- Daten lassen sich löschen: das ganze Event oder das eigene Konto
- **Free Tier:** 500 MB Datenbank und 1 GB Storage, für 15 Personen locker genug. **Das Projekt pausiert nach ca. 7 Tagen Inaktivität.** Dagegen hilft ein Keep-alive-Workflow per GitHub Action alle 3 Tage.

## 5. Meilensteine
1. **M0 Setup:** Projektgerüst, lokales Supabase, Deploy-Workflow
2. **M1 Grundlagen:** Login, Event anlegen, Einladungslink, Mitglieder, RLS samt Tests
3. **M2 Ideen und Umfragen:** inkl. Terminumfrage, Realtime
4. **M3 Ablauf und Aufgaben:** Ablaufplan, Aufgaben, Startseite mit Countdown
5. **M4 Kosten:** Ausgaben, Aufteilung inkl. Braut-Umlage, Salden
6. **M5 Feinschliff:** PWA, Teilen in WhatsApp, Datenschutzseite
7. **Danach:** Phase 2 und 3

## 6. Manuelle Schritte (Nutzer)
1. **Hosting-Entscheidung:** GitHub Pro oder Cloudflare Pages oder öffentliches Repo
2. **Repo anlegen:** `jga-planung` auf GitHub, privat
3. **Supabase-Projekt:** in Frankfurt anlegen, URL und Anon-Key notieren
4. **Supabase Auth:** E-Mail-OTP aktivieren, deutsche Mailvorlage mit `{{ .Token }}`, eigenes SMTP, Redirect-URLs eintragen
5. **GitHub:** Secrets `VITE_SUPABASE_URL` und `VITE_SUPABASE_ANON_KEY` setzen, unter Pages die Quelle „GitHub Actions“ wählen
6. **Test:** Mit einem zweiten Account prüfen, dass ohne Einladung nichts sichtbar ist. Danach den Link in die WhatsApp-Gruppe posten.
