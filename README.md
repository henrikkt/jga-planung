# JGA Planung

Web-App, mit der ein Orga-Team einen Junggesellinnenabschied gemeinsam plant:
Ideen sammeln, abstimmen (inkl. Terminumfrage), Ablaufplan, Aufgaben & Packliste, Kosten teilen.

**Live:** https://henrikkt.github.io/jga-planung/

## Technik
- React + TypeScript + Vite + Tailwind, gehostet auf GitHub Pages (Deploy per GitHub Action bei Push auf `main`)
- Supabase (Frankfurt) für Daten, Login und Live-Updates
- Login mit Benutzername + 6-stelliger PIN. Intern wird daraus eine Schein-E-Mail gebaut – es werden keine Mails verschickt.
- Zugriff nur über Einladungslink. Row Level Security sorgt dafür, dass nur Mitglieder einer Planung deren Daten sehen.

## Einrichtung Supabase
1. Authentication → Sign In / Providers: Email an, **„Confirm email“ aus**, „Allow new users to sign up“ an.
2. SQL Editor → New query → Inhalt von [`supabase/schema.sql`](supabase/schema.sql) einfügen → Run.
   (Achtung: erneutes Ausführen löscht alle Daten.)
3. Danach genauso [`supabase/002_kommentare_fotos_anonym.sql`](supabase/002_kommentare_fotos_anonym.sql) ausführen
   (Kommentare, anonyme Umfragen, Fotos – lässt vorhandene Daten unverändert).
4. Danach genauso [`supabase/003_fixes.sql`](supabase/003_fixes.sql) ausführen
   (Sicherheitskorrekturen – lässt vorhandene Daten unverändert, mehrfaches Ausführen ist unschädlich).
5. Danach [`supabase/004_infoboard_pin_kosten.sql`](supabase/004_infoboard_pin_kosten.sql) ausführen
   (Infoboard, Braut-Steckbrief, PIN-Reset durch die Orga, PayPal, Ausgaben bearbeiten).
6. Danach [`supabase/005_challenges.sql`](supabase/005_challenges.sql) ausführen (Challenges / Bingo).
7. Danach [`supabase/006_dateien_konto.sql`](supabase/006_dateien_konto.sql) ausführen (Tickets & Dateien, Konto löschen).
8. Danach [`supabase/007_konto_loeschen_fix.sql`](supabase/007_konto_loeschen_fix.sql) ausführen (robusteres Konto-Löschen).

## Lokal entwickeln
```bash
npm install
npm run dev
```

Weitere Ideen und Ausbaustufen: siehe [PLAN.md](PLAN.md).
