-- =====================================================================
-- JGA Planung – Datenbank-Schema
-- Einmal komplett im Supabase SQL Editor ausführen (New query → Run).
-- Das Skript ist wiederholbar: es löscht und erstellt alles neu
-- (ACHTUNG: dabei gehen vorhandene Daten verloren).
-- =====================================================================

-- ---------- Aufräumen (für Wiederholung) ----------
drop table if exists settlements, expense_shares, expenses, tasks, agenda_items,
  poll_votes, poll_options, polls, idea_reactions, ideas, invites, memberships,
  events, profiles cascade;
drop function if exists handle_new_user() cascade;
drop function if exists is_member(uuid) cascade;
drop function if exists is_organizer(uuid) cascade;
drop function if exists shares_event(uuid) cascade;
drop function if exists create_event(text, date, date, text) cascade;
drop function if exists accept_invite(text) cascade;
drop function if exists set_member_role(uuid, uuid, text) cascade;
drop function if exists create_expense(uuid, text, integer, uuid, date, jsonb) cascade;

-- ---------- Tabellen ----------
create table profiles (
  id uuid primary key references auth.users on delete cascade,
  username text not null,
  created_at timestamptz not null default now()
);

create table events (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  start_date date,
  end_date date,
  location text,
  created_by uuid not null default auth.uid() references auth.users on delete set null,
  created_at timestamptz not null default now()
);

create table memberships (
  event_id uuid not null references events on delete cascade,
  user_id uuid not null references auth.users on delete cascade,
  role text not null default 'member' check (role in ('organizer', 'member')),
  rsvp text check (rsvp in ('yes', 'maybe', 'no')),
  dietary text,
  notes text,
  joined_at timestamptz not null default now(),
  primary key (event_id, user_id)
);

create table invites (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references events on delete cascade,
  token text not null unique default replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''),
  revoked boolean not null default false,
  created_by uuid not null default auth.uid() references auth.users on delete set null,
  created_at timestamptz not null default now()
);

create table ideas (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references events on delete cascade,
  category text not null default 'activity'
    check (category in ('activity', 'location', 'motto', 'food', 'stay', 'other')),
  title text not null,
  description text,
  url text,
  cost_cents integer,
  cost_type text not null default 'per_person' check (cost_type in ('per_person', 'total')),
  status text not null default 'open' check (status in ('open', 'shortlist', 'booked', 'rejected')),
  created_by uuid not null default auth.uid() references auth.users on delete cascade,
  created_at timestamptz not null default now()
);

create table idea_reactions (
  idea_id uuid not null references ideas on delete cascade,
  event_id uuid not null references events on delete cascade,
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  value smallint not null check (value in (-1, 1)),
  primary key (idea_id, user_id)
);

create table polls (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references events on delete cascade,
  title text not null,
  description text,
  kind text not null default 'single' check (kind in ('single', 'multi', 'date')),
  closes_at timestamptz,
  closed boolean not null default false,
  created_by uuid not null default auth.uid() references auth.users on delete cascade,
  created_at timestamptz not null default now()
);

create table poll_options (
  id uuid primary key default gen_random_uuid(),
  poll_id uuid not null references polls on delete cascade,
  event_id uuid not null references events on delete cascade,
  label text not null,
  sort integer not null default 0
);

create table poll_votes (
  option_id uuid not null references poll_options on delete cascade,
  poll_id uuid not null references polls on delete cascade,
  event_id uuid not null references events on delete cascade,
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  answer text not null default 'yes' check (answer in ('yes', 'maybe', 'no')),
  primary key (option_id, user_id)
);

create table agenda_items (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references events on delete cascade,
  title text not null,
  starts_at timestamptz not null,
  ends_at timestamptz,
  location text,
  notes text,
  responsible uuid references auth.users on delete set null,
  created_by uuid not null default auth.uid() references auth.users on delete cascade,
  created_at timestamptz not null default now()
);

create table tasks (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references events on delete cascade,
  title text not null,
  assignee uuid references auth.users on delete set null,
  due_date date,
  done boolean not null default false,
  list_type text not null default 'todo' check (list_type in ('todo', 'packing', 'shopping')),
  created_by uuid not null default auth.uid() references auth.users on delete cascade,
  created_at timestamptz not null default now()
);

create table expenses (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references events on delete cascade,
  title text not null,
  amount_cents integer not null check (amount_cents > 0),
  paid_by uuid not null references auth.users on delete cascade,
  spent_on date not null default current_date,
  created_by uuid not null default auth.uid() references auth.users on delete cascade,
  created_at timestamptz not null default now()
);

create table expense_shares (
  expense_id uuid not null references expenses on delete cascade,
  event_id uuid not null references events on delete cascade,
  user_id uuid not null references auth.users on delete cascade,
  share_cents integer not null check (share_cents >= 0),
  primary key (expense_id, user_id)
);

create table settlements (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references events on delete cascade,
  from_user uuid not null references auth.users on delete cascade,
  to_user uuid not null references auth.users on delete cascade,
  amount_cents integer not null check (amount_cents > 0),
  created_by uuid not null default auth.uid() references auth.users on delete cascade,
  created_at timestamptz not null default now()
);

create index on memberships (user_id);
create index on ideas (event_id);
create index on polls (event_id);
create index on poll_options (poll_id);
create index on poll_votes (poll_id);
create index on agenda_items (event_id);
create index on tasks (event_id);
create index on expenses (event_id);
create index on expense_shares (event_id);
create index on settlements (event_id);

-- ---------- Profil automatisch bei Registrierung anlegen ----------
create function handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into profiles (id, username)
  values (new.id, coalesce(new.raw_user_meta_data ->> 'username', 'Unbekannt'));
  return new;
end $$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function handle_new_user();

-- ---------- Hilfsfunktionen für Zugriffsregeln ----------
create function is_member(eid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from memberships where event_id = eid and user_id = auth.uid());
$$;

create function is_organizer(eid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from memberships
                 where event_id = eid and user_id = auth.uid() and role = 'organizer');
$$;

create function shares_event(other uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from memberships a join memberships b on a.event_id = b.event_id
                 where a.user_id = auth.uid() and b.user_id = other);
$$;

-- ---------- RPCs ----------
create function create_event(p_name text, p_start date, p_end date, p_location text)
returns uuid language plpgsql security definer set search_path = public as $$
declare eid uuid;
begin
  if auth.uid() is null then raise exception 'Nicht angemeldet'; end if;
  insert into events (name, start_date, end_date, location, created_by)
  values (p_name, p_start, p_end, p_location, auth.uid()) returning id into eid;
  insert into memberships (event_id, user_id, role) values (eid, auth.uid(), 'organizer');
  return eid;
end $$;

create function accept_invite(p_token text)
returns uuid language plpgsql security definer set search_path = public as $$
declare eid uuid;
begin
  if auth.uid() is null then raise exception 'Nicht angemeldet'; end if;
  select event_id into eid from invites where token = p_token and not revoked;
  if eid is null then raise exception 'Einladung ungültig oder abgelaufen'; end if;
  insert into memberships (event_id, user_id) values (eid, auth.uid())
  on conflict do nothing;
  return eid;
end $$;

create function set_member_role(p_event uuid, p_user uuid, p_role text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not is_organizer(p_event) then raise exception 'Nur Orga darf Rollen ändern'; end if;
  if p_role not in ('organizer', 'member') then raise exception 'Ungültige Rolle'; end if;
  update memberships set role = p_role where event_id = p_event and user_id = p_user;
end $$;

-- Ausgabe inkl. Aufteilung in einem Schritt anlegen (läuft mit den Rechten der Nutzerin)
create function create_expense(p_event uuid, p_title text, p_amount integer, p_paid_by uuid,
                               p_spent_on date, p_shares jsonb)
returns uuid language plpgsql security invoker set search_path = public as $$
declare xid uuid; total integer;
begin
  select coalesce(sum((s ->> 'share_cents')::integer), 0) into total
  from jsonb_array_elements(p_shares) s;
  if total <> p_amount then raise exception 'Summe der Anteile passt nicht zum Betrag'; end if;
  insert into expenses (event_id, title, amount_cents, paid_by, spent_on)
  values (p_event, p_title, p_amount, p_paid_by, coalesce(p_spent_on, current_date))
  returning id into xid;
  insert into expense_shares (expense_id, event_id, user_id, share_cents)
  select xid, p_event, (s ->> 'user_id')::uuid, (s ->> 'share_cents')::integer
  from jsonb_array_elements(p_shares) s;
  return xid;
end $$;

-- ---------- Rechte ----------
revoke all on all tables in schema public from anon;
grant usage on schema public to authenticated;
grant select, insert, update, delete on all tables in schema public to authenticated;
-- Mitgliedschaften: nur eigene Angaben änderbar, Rolle nur per set_member_role
revoke insert, update on memberships from authenticated;
grant update (rsvp, dietary, notes) on memberships to authenticated;
revoke insert, update, delete on profiles from authenticated;
grant update (username) on profiles to authenticated;
revoke execute on all functions in schema public from anon, public;
grant execute on function is_member(uuid), is_organizer(uuid), shares_event(uuid),
  create_event(text, date, date, text), accept_invite(text),
  set_member_role(uuid, uuid, text), create_expense(uuid, text, integer, uuid, date, jsonb)
  to authenticated;

-- ---------- Row Level Security ----------
alter table profiles enable row level security;
alter table events enable row level security;
alter table memberships enable row level security;
alter table invites enable row level security;
alter table ideas enable row level security;
alter table idea_reactions enable row level security;
alter table polls enable row level security;
alter table poll_options enable row level security;
alter table poll_votes enable row level security;
alter table agenda_items enable row level security;
alter table tasks enable row level security;
alter table expenses enable row level security;
alter table expense_shares enable row level security;
alter table settlements enable row level security;

create policy "profil lesen" on profiles for select to authenticated
  using (id = auth.uid() or shares_event(id));
create policy "profil ändern" on profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

create policy "event lesen" on events for select to authenticated using (is_member(id));
create policy "event ändern" on events for update to authenticated using (is_organizer(id));
create policy "event löschen" on events for delete to authenticated using (is_organizer(id));

create policy "mitglieder lesen" on memberships for select to authenticated
  using (is_member(event_id));
create policy "eigene angaben" on memberships for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "austreten / entfernen" on memberships for delete to authenticated
  using (user_id = auth.uid() or is_organizer(event_id));

create policy "einladungen orga" on invites for all to authenticated
  using (is_organizer(event_id)) with check (is_organizer(event_id) and created_by = auth.uid());

-- Inhalte: alle Mitglieder lesen, anlegen und bearbeiten; löschen darf Erstellerin oder Orga
do $$
declare t text;
begin
  foreach t in array array['ideas', 'polls', 'agenda_items', 'tasks', 'expenses', 'settlements'] loop
    execute format('create policy "lesen" on %I for select to authenticated using (is_member(event_id))', t);
    execute format('create policy "anlegen" on %I for insert to authenticated with check (is_member(event_id) and created_by = auth.uid())', t);
    execute format('create policy "ändern" on %I for update to authenticated using (is_member(event_id)) with check (is_member(event_id))', t);
    execute format('create policy "löschen" on %I for delete to authenticated using (created_by = auth.uid() or is_organizer(event_id))', t);
  end loop;
end $$;

create policy "lesen" on poll_options for select to authenticated using (is_member(event_id));
create policy "anlegen" on poll_options for insert to authenticated with check (
  is_member(event_id)
  and exists (select 1 from polls p where p.id = poll_id and p.event_id = poll_options.event_id));
create policy "löschen" on poll_options for delete to authenticated using (is_member(event_id));

create policy "lesen" on poll_votes for select to authenticated using (is_member(event_id));
create policy "abstimmen" on poll_votes for insert to authenticated with check (
  user_id = auth.uid() and is_member(event_id)
  and exists (select 1 from poll_options o join polls p on p.id = o.poll_id
              where o.id = option_id and p.id = poll_votes.poll_id
                and p.event_id = poll_votes.event_id and not p.closed));
create policy "stimme ändern" on poll_votes for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "stimme löschen" on poll_votes for delete to authenticated
  using (user_id = auth.uid());

create policy "lesen" on idea_reactions for select to authenticated using (is_member(event_id));
create policy "reagieren" on idea_reactions for insert to authenticated with check (
  user_id = auth.uid() and is_member(event_id)
  and exists (select 1 from ideas i where i.id = idea_id and i.event_id = idea_reactions.event_id));
create policy "reaktion ändern" on idea_reactions for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "reaktion löschen" on idea_reactions for delete to authenticated
  using (user_id = auth.uid());

create policy "lesen" on expense_shares for select to authenticated using (is_member(event_id));
create policy "anlegen" on expense_shares for insert to authenticated with check (
  is_member(event_id)
  and exists (select 1 from expenses x where x.id = expense_id and x.event_id = expense_shares.event_id));

-- ---------- Live-Updates ----------
alter publication supabase_realtime add table memberships, ideas, idea_reactions, polls,
  poll_options, poll_votes, agenda_items, tasks, expenses, expense_shares, settlements;
