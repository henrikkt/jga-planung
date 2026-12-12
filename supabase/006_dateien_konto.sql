-- =====================================================================
-- JGA Planung – Erweiterung 6: Dateien & Tickets, Konto löschen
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
-- Persönliche Daten werden entfernt (Name, PayPal, Allergien, Stimmen, Reaktionen,
-- Kommentare, Mitgliedschaften, Login). Gemeinsame Inhalte wie Ideen, Ausgaben oder
-- Programmpunkte bleiben für die anderen erhalten und erscheinen als
-- „Ehemaliges Mitglied“, damit z. B. die Kostenabrechnung stimmt.
create or replace function delete_my_account()
returns void language plpgsql security definer set search_path = public, extensions as $$
declare
  me uuid := auth.uid();
  ev record;
  heir uuid;
begin
  if me is null then raise exception 'Nicht angemeldet'; end if;

  for ev in select event_id from memberships where user_id = me loop
    if not exists (select 1 from memberships where event_id = ev.event_id and user_id <> me) then
      -- Ich bin allein: Planung komplett löschen
      delete from events where id = ev.event_id;
    elsif not exists (select 1 from memberships
                      where event_id = ev.event_id and user_id <> me and role = 'organizer') then
      -- Ich bin die einzige Orga: das am längsten dabei seiende Mitglied übernimmt
      select user_id into heir from memberships
       where event_id = ev.event_id and user_id <> me order by joined_at limit 1;
      update memberships set role = 'organizer' where event_id = ev.event_id and user_id = heir;
    end if;
  end loop;

  delete from poll_votes where user_id = me;
  delete from idea_reactions where user_id = me;
  delete from comments where created_by = me;
  delete from memberships where user_id = me;
  update profiles set username = 'Ehemaliges Mitglied', paypal_me = null, must_change_pin = false where id = me;

  -- Login unbrauchbar machen und Benutzernamen freigeben
  update auth.users
     set email = 'geloescht-' || me::text || '@nutzer.jga-planung.app',
         encrypted_password = extensions.crypt(gen_random_uuid()::text, extensions.gen_salt('bf')),
         raw_user_meta_data = '{}'::jsonb,
         updated_at = now()
   where id = me;
  begin
    execute 'update auth.identities set identity_data = jsonb_build_object(''sub'', $1::text, ''email'', $2) where user_id = $1'
      using me, 'geloescht-' || me::text || '@nutzer.jga-planung.app';
  exception when others then null;
  end;
  begin
    execute 'delete from auth.sessions where user_id = $1' using me;
  exception when others then null;
  end;
end $$;
revoke execute on function delete_my_account() from anon, public;
grant execute on function delete_my_account() to authenticated;
