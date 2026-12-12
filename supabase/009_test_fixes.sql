-- =====================================================================
-- JGA Planung – Korrekturen aus dem End-to-End-Test
-- Voraussetzung: schema.sql, 002–007 und 008 sind gelaufen.
-- Im Supabase SQL Editor ausführen (New query → Run).
-- Vorhandene Daten bleiben erhalten. Mehrfaches Ausführen ist unschädlich.
-- =====================================================================

-- ---------- Die letzte Orga kann nicht austreten / sich herabstufen ----------
-- Die App verhindert das schon, über die Schnittstelle ging es aber trotzdem –
-- dann bliebe eine Planung ohne Orga zurück (niemand kann mehr einladen,
-- Rollen vergeben oder die Planung löschen).
create or replace function guard_last_organizer() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if old.role <> 'organizer' then return coalesce(new, old); end if;
  if tg_op = 'UPDATE' and new.role = 'organizer' then return new; end if;
  -- Planung oder Konto werden gerade gelöscht: nichts zu prüfen
  if not exists (select 1 from events where id = old.event_id) then return coalesce(new, old); end if;
  if not exists (select 1 from auth.users where id = old.user_id) then return coalesce(new, old); end if;
  -- noch eine andere Orga da, oder sonst niemand mehr in der Planung
  if exists (select 1 from memberships where event_id = old.event_id and user_id <> old.user_id and role = 'organizer')
     or not exists (select 1 from memberships where event_id = old.event_id and user_id <> old.user_id) then
    return coalesce(new, old);
  end if;
  raise exception 'Die letzte Orga kann nicht austreten oder die Orga-Rolle abgeben. Bitte zuerst jemand anderen zur Orga machen.';
end $$;
revoke execute on function guard_last_organizer() from anon, public;

drop trigger if exists guard_last_organizer on memberships;
create trigger guard_last_organizer before update of role or delete on memberships
  for each row execute function guard_last_organizer();

-- ---------- Einfachauswahl: nur eine Stimme pro Person ----------
-- Die App löscht vor dem Abstimmen die alte Stimme; über die Schnittstelle
-- konnte man aber bei einer Einfachauswahl mehrere Antworten wählen.
create or replace function guard_single_choice() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if exists (select 1 from polls where id = new.poll_id and kind = 'single')
     and exists (select 1 from poll_votes
                 where poll_id = new.poll_id and user_id = new.user_id and option_id <> new.option_id) then
    raise exception 'Bei dieser Umfrage ist nur eine Antwort möglich';
  end if;
  return new;
end $$;
revoke execute on function guard_single_choice() from anon, public;

drop trigger if exists guard_single_choice on poll_votes;
create trigger guard_single_choice before insert or update on poll_votes
  for each row execute function guard_single_choice();

-- ---------- Fotos/Dateien, die nirgends mehr verwendet werden, darf jedes Mitglied löschen ----------
-- Beispiel: Sophie nimmt bei einer Challenge „Doch nicht geschafft“, das Beweisfoto
-- hat aber Marie hochgeladen. Bisher durfte nur die Hochladende (oder die Orga) es
-- löschen – das Foto blieb dann unsichtbar, aber für immer im Speicher liegen.
create or replace function public.is_unused_event_file(object_name text)
returns boolean language sql stable security definer set search_path = public as $$
  select not exists (select 1 from ideas where image_path = object_name)
     and not exists (select 1 from tasks where image_path = object_name)
     and not exists (select 1 from files where storage_path = object_name);
$$;
revoke execute on function public.is_unused_event_file(text) from anon, public;
grant execute on function public.is_unused_event_file(text) to authenticated;

drop policy if exists "jga ungenutzte dateien löschen" on storage.objects;
create policy "jga ungenutzte dateien löschen" on storage.objects for delete to authenticated
  using (bucket_id = 'event-files' and public.is_member_path(name) and public.is_unused_event_file(name));

-- Supabase-API über die Änderungen informieren
notify pgrst, 'reload schema';
