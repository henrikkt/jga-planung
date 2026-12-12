-- =====================================================================
-- JGA Planung – Erweiterung 6: Dateien & Tickets
-- Voraussetzung: schema.sql und 002–005 sind gelaufen.
-- Im Supabase SQL Editor ausführen (New query → Run).
-- Vorhandene Daten bleiben erhalten. Mehrfaches Ausführen ist unschädlich.
-- =====================================================================

-- ---------- Dateien & Tickets ----------
create table if not exists files (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references events on delete cascade,
  agenda_id uuid references agenda_items on delete set null,
  storage_path text not null,
  name text not null check (length(name) between 1 and 200),
  mime text not null,
  size integer not null check (size > 0),
  created_by uuid not null default auth.uid() references auth.users on delete cascade,
  created_at timestamptz not null default now()
);
create index if not exists files_event_idx on files (event_id);
alter table files enable row level security;
revoke all on files from anon;
grant select, insert, update, delete on files to authenticated;

drop policy if exists "lesen" on files;
drop policy if exists "anlegen" on files;
drop policy if exists "ändern" on files;
drop policy if exists "löschen" on files;
create policy "lesen" on files for select to authenticated using (is_member(event_id));
create policy "anlegen" on files for insert to authenticated with check (
  is_member(event_id) and created_by = auth.uid()
  and split_part(storage_path, '/', 1) = event_id::text
  and (agenda_id is null or exists (select 1 from agenda_items a where a.id = agenda_id and a.event_id = files.event_id)));
create policy "ändern" on files for update to authenticated
  using (created_by = auth.uid() or is_organizer(event_id))
  with check (agenda_id is null or exists (select 1 from agenda_items a where a.id = agenda_id and a.event_id = files.event_id));
create policy "löschen" on files for delete to authenticated
  using (created_by = auth.uid() or is_organizer(event_id));

drop trigger if exists guard_row_update on files;
create trigger guard_row_update before update on files
  for each row execute function guard_row_update();

do $$ begin
  alter publication supabase_realtime add table files;
exception when duplicate_object then null; end $$;

-- Speicher: jetzt auch PDFs, bis 10 MB pro Datei
update storage.buckets
   set allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'application/pdf'],
       file_size_limit = 10485760
 where id = 'event-files';

-- ---------- Konto löschen ----------
-- Die Funktion delete_my_account() steht in 007_konto_loeschen_fix.sql
-- (robustere Version). Hier absichtlich nicht mehr enthalten.
