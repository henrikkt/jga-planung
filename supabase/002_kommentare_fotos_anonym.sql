-- =====================================================================
-- JGA Planung – Erweiterung 2: Kommentare, anonyme Umfragen, Fotos
-- Im Supabase SQL Editor ausführen (New query → Run).
-- Vorhandene Daten bleiben erhalten. Mehrfaches Ausführen ist unschädlich.
-- =====================================================================

-- ---------- Kommentare ----------
create table if not exists comments (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references events on delete cascade,
  target_type text not null check (target_type in ('idea', 'poll', 'agenda')),
  target_id uuid not null,
  body text not null check (length(body) between 1 and 2000),
  created_by uuid not null default auth.uid() references auth.users on delete cascade,
  created_at timestamptz not null default now()
);
create index if not exists comments_event_idx on comments (event_id);

alter table comments enable row level security;
grant select, insert, delete on comments to authenticated;

drop policy if exists "lesen" on comments;
drop policy if exists "anlegen" on comments;
drop policy if exists "löschen" on comments;
create policy "lesen" on comments for select to authenticated using (is_member(event_id));
create policy "anlegen" on comments for insert to authenticated
  with check (is_member(event_id) and created_by = auth.uid());
create policy "löschen" on comments for delete to authenticated
  using (created_by = auth.uid() or is_organizer(event_id));

do $$ begin
  alter publication supabase_realtime add table comments;
exception when duplicate_object then null; end $$;

-- ---------- Anonyme Umfragen ----------
alter table polls add column if not exists anonymous boolean not null default false;

-- Bei anonymen Umfragen sieht jede nur ihre eigenen Stimmen ...
drop policy if exists "lesen" on poll_votes;
create policy "lesen" on poll_votes for select to authenticated using (
  is_member(event_id)
  and (user_id = auth.uid()
       or not exists (select 1 from polls p where p.id = poll_id and p.anonymous)));

-- ... und die Ergebnisse nur als Summen
create or replace function anonymous_poll_results(p_event uuid)
returns table (poll_id uuid, option_id uuid, answer text, votes bigint, voters bigint)
language sql stable security definer set search_path = public as $$
  select v.poll_id, v.option_id, v.answer, count(*) as votes,
         (select count(distinct v2.user_id) from poll_votes v2 where v2.poll_id = v.poll_id) as voters
  from poll_votes v
  join polls p on p.id = v.poll_id
  where v.event_id = p_event and p.anonymous and is_member(p_event)
  group by v.poll_id, v.option_id, v.answer;
$$;
revoke execute on function anonymous_poll_results(uuid) from anon, public;
grant execute on function anonymous_poll_results(uuid) to authenticated;

-- ---------- Fotos bei Ideen ----------
alter table ideas add column if not exists image_path text;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('event-files', 'event-files', false, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

-- Pfad-Aufbau: {event_id}/{datei}. Zugriff nur für Mitglieder dieses Events.
create or replace function is_member_path(object_name text)
returns boolean language plpgsql stable security definer set search_path = public as $$
declare folder text := split_part(object_name, '/', 1);
begin
  if folder !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then return false; end if;
  return is_member(folder::uuid);
end $$;

create or replace function is_organizer_path(object_name text)
returns boolean language plpgsql stable security definer set search_path = public as $$
declare folder text := split_part(object_name, '/', 1);
begin
  if folder !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then return false; end if;
  return is_organizer(folder::uuid);
end $$;
revoke execute on function is_member_path(text), is_organizer_path(text) from anon, public;
grant execute on function is_member_path(text), is_organizer_path(text) to authenticated;

drop policy if exists "jga dateien lesen" on storage.objects;
drop policy if exists "jga dateien hochladen" on storage.objects;
drop policy if exists "jga dateien löschen" on storage.objects;
create policy "jga dateien lesen" on storage.objects for select to authenticated
  using (bucket_id = 'event-files' and public.is_member_path(name));
create policy "jga dateien hochladen" on storage.objects for insert to authenticated
  with check (bucket_id = 'event-files' and public.is_member_path(name));
create policy "jga dateien löschen" on storage.objects for delete to authenticated
  using (bucket_id = 'event-files'
         and (owner_id = auth.uid()::text or public.is_organizer_path(name)));
