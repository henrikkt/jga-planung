-- =====================================================================
-- JGA Planung – Korrekturen aus dem zweiten Review
-- Voraussetzung: schema.sql, 002, 003, 004, 005, 007 und 006 sind gelaufen.
-- Im Supabase SQL Editor ausführen (New query → Run).
-- Vorhandene Daten bleiben erhalten. Mehrfaches Ausführen ist unschädlich.
-- =====================================================================

-- ---------- Einladungslinks: jede Orga darf Links zurückziehen ----------
-- Bisher galt "created_by = auth.uid()" auch beim Ändern. Dadurch konnte eine
-- zweite Orga (oder niemand mehr, wenn die Erstellerin ihr Konto gelöscht hat)
-- einen Link nicht zurückziehen.
drop policy if exists "einladungen orga" on invites;
drop policy if exists "einladungen lesen" on invites;
drop policy if exists "einladungen anlegen" on invites;
drop policy if exists "einladungen ändern" on invites;
drop policy if exists "einladungen löschen" on invites;
create policy "einladungen lesen" on invites for select to authenticated
  using (is_organizer(event_id));
create policy "einladungen anlegen" on invites for insert to authenticated
  with check (is_organizer(event_id) and created_by = auth.uid());
create policy "einladungen ändern" on invites for update to authenticated
  using (is_organizer(event_id)) with check (is_organizer(event_id));
create policy "einladungen löschen" on invites for delete to authenticated
  using (is_organizer(event_id));

-- ---------- Anonyme Umfragen wirklich anonym halten ----------
-- Live-Updates schicken beim LÖSCHEN einer Zeile deren Primärschlüssel an alle,
-- die zuhören – ohne Zugriffsprüfung. Der Schlüssel war (option_id, user_id),
-- also "wer hat welche Antwort zurückgenommen/geändert". Jetzt bekommt jede
-- Stimme eine eigene, nichtssagende ID als Primärschlüssel.
alter table poll_votes add column if not exists id uuid not null default gen_random_uuid();
do $$
declare pk_name text;
begin
  if not exists (select 1 from pg_constraint
                 where conrelid = 'public.poll_votes'::regclass and conname = 'poll_votes_option_user_key') then
    alter table poll_votes add constraint poll_votes_option_user_key unique (option_id, user_id);
  end if;
  select c.conname into pk_name from pg_constraint c
   where c.conrelid = 'public.poll_votes'::regclass and c.contype = 'p'
     and exists (select 1 from pg_attribute a
                 where a.attrelid = c.conrelid and a.attnum = any (c.conkey) and a.attname = 'user_id');
  if pk_name is not null then
    execute format('alter table poll_votes drop constraint %I', pk_name);
    alter table poll_votes add constraint poll_votes_pkey primary key (id);
  end if;
end $$;

-- ---------- Ausgabe bearbeiten nur als (noch) Mitglied ----------
create or replace function update_expense(p_id uuid, p_title text, p_amount integer, p_paid_by uuid,
                                          p_spent_on date, p_shares jsonb)
returns void language plpgsql security definer set search_path = public as $$
declare x expenses; total integer;
begin
  select * into x from expenses where id = p_id;
  if x.id is null or not is_member(x.event_id) then raise exception 'Ausgabe nicht gefunden'; end if;
  if not (x.created_by = auth.uid() or is_organizer(x.event_id)) then
    raise exception 'Bearbeiten darf nur, wer die Ausgabe angelegt hat, oder die Orga';
  end if;
  if p_title is null or length(trim(p_title)) = 0 then raise exception 'Bitte eintragen, wofür'; end if;
  if p_amount is null or p_amount <= 0 then raise exception 'Bitte einen gültigen Betrag eingeben'; end if;
  if not exists (select 1 from memberships where event_id = x.event_id and user_id = p_paid_by) then
    raise exception 'Wer bezahlt hat, muss Mitglied sein';
  end if;
  if exists (select 1 from jsonb_array_elements(p_shares) s
             where not exists (select 1 from memberships m
                               where m.event_id = x.event_id and m.user_id = (s ->> 'user_id')::uuid)) then
    raise exception 'Aufteilen geht nur auf Mitglieder';
  end if;
  select coalesce(sum((s ->> 'share_cents')::integer), 0) into total from jsonb_array_elements(p_shares) s;
  if total <> p_amount then raise exception 'Summe der Anteile passt nicht zum Betrag'; end if;
  if exists (select 1 from jsonb_array_elements(p_shares) s where (s ->> 'share_cents')::integer < 0) then
    raise exception 'Anteile dürfen nicht negativ sein';
  end if;

  update expenses set title = p_title, amount_cents = p_amount, paid_by = p_paid_by,
                      spent_on = coalesce(p_spent_on, spent_on)
   where id = p_id;
  delete from expense_shares where expense_id = p_id;
  insert into expense_shares (expense_id, event_id, user_id, share_cents)
  select p_id, x.event_id, (s ->> 'user_id')::uuid, (s ->> 'share_cents')::integer
  from jsonb_array_elements(p_shares) s;
end $$;
revoke execute on function update_expense(uuid, text, integer, uuid, date, jsonb) from anon, public;
grant execute on function update_expense(uuid, text, integer, uuid, date, jsonb) to authenticated;

-- ---------- Rechte der später angelegten Tabellen aufräumen ----------
-- (Supabase vergibt für neue Tabellen automatisch alle Rechte, auch TRUNCATE,
-- das die Zugriffsregeln umgeht. 003 hat das nur für die damaligen Tabellen entzogen.)
revoke truncate, references, trigger on all tables in schema public from anon, authenticated;
revoke all on comments, announcements, bride_profiles, files from anon;

-- Supabase-API über die Änderungen informieren
notify pgrst, 'reload schema';
