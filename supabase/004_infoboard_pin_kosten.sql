-- =====================================================================
-- JGA Planung – Erweiterung 4: Infoboard, Braut-Steckbrief, PIN-Reset,
-- PayPal, Ausgaben bearbeiten
-- Voraussetzung: schema.sql, 002 und 003 sind gelaufen.
-- Im Supabase SQL Editor ausführen (New query → Run).
-- Vorhandene Daten bleiben erhalten. Mehrfaches Ausführen ist unschädlich.
-- =====================================================================

-- ---------- Infoboard ----------
create table if not exists announcements (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references events on delete cascade,
  title text not null check (length(title) between 1 and 200),
  body text check (length(body) <= 4000),
  pinned boolean not null default false,
  created_by uuid not null default auth.uid() references auth.users on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists announcements_event_idx on announcements (event_id);
alter table announcements enable row level security;
revoke all on announcements from anon;
grant select, insert, update, delete on announcements to authenticated;

drop policy if exists "lesen" on announcements;
drop policy if exists "anlegen" on announcements;
drop policy if exists "ändern" on announcements;
drop policy if exists "löschen" on announcements;
create policy "lesen" on announcements for select to authenticated using (is_member(event_id));
create policy "anlegen" on announcements for insert to authenticated
  with check (is_organizer(event_id) and created_by = auth.uid());
create policy "ändern" on announcements for update to authenticated
  using (is_organizer(event_id)) with check (is_organizer(event_id));
create policy "löschen" on announcements for delete to authenticated using (is_organizer(event_id));

-- created_by / event_id dürfen nicht verändert werden (Trigger aus 003)
drop trigger if exists guard_row_update on announcements;
create trigger guard_row_update before update on announcements
  for each row execute function guard_row_update();

-- ---------- Braut-Steckbrief (ein Eintrag pro Event, alle Mitglieder pflegen ihn) ----------
create table if not exists bride_profiles (
  event_id uuid primary key references events on delete cascade,
  data jsonb not null default '{}'::jsonb check (length(data::text) <= 8000),
  updated_by uuid references auth.users on delete set null,
  updated_at timestamptz not null default now()
);
alter table bride_profiles enable row level security;
revoke all on bride_profiles from anon;
grant select, insert, update on bride_profiles to authenticated;

drop policy if exists "lesen" on bride_profiles;
drop policy if exists "anlegen" on bride_profiles;
drop policy if exists "ändern" on bride_profiles;
create policy "lesen" on bride_profiles for select to authenticated using (is_member(event_id));
create policy "anlegen" on bride_profiles for insert to authenticated with check (is_member(event_id));
create policy "ändern" on bride_profiles for update to authenticated
  using (is_member(event_id)) with check (is_member(event_id));

do $$ begin
  alter publication supabase_realtime add table announcements;
exception when duplicate_object then null; end $$;
do $$ begin
  alter publication supabase_realtime add table bride_profiles;
exception when duplicate_object then null; end $$;

-- ---------- PayPal & PIN-Hinweis im Profil ----------
alter table profiles add column if not exists paypal_me text;
alter table profiles add column if not exists must_change_pin boolean not null default false;
alter table profiles drop constraint if exists profiles_paypal_me_check;
alter table profiles add constraint profiles_paypal_me_check
  check (paypal_me is null or paypal_me ~ '^[A-Za-z0-9]{1,30}$');
grant update (username, paypal_me, must_change_pin) on profiles to authenticated;

-- ---------- PIN durch die Orga zurücksetzen ----------
-- Setzt für ein Mitglied eine neue (vorläufige) PIN. Die App erzeugt sie zufällig
-- und zeigt sie der Orga an, die sie privat weitergibt. Danach muss die Person
-- eine eigene PIN wählen. Der Zusatz muss zu src/lib/auth.ts (PIN_SUFFIX) passen.
create or replace function reset_member_pin(p_event uuid, p_user uuid, p_pin text)
returns void language plpgsql security definer set search_path = public, extensions as $$
begin
  if not is_organizer(p_event) then raise exception 'Nur die Orga darf PINs zurücksetzen'; end if;
  if p_user = auth.uid() then raise exception 'Die eigene PIN bitte unter „Meine Angaben“ ändern'; end if;
  if not exists (select 1 from memberships where event_id = p_event and user_id = p_user) then
    raise exception 'Diese Person ist kein Mitglied dieser Planung';
  end if;
  if p_pin !~ '^[0-9]{6}$' then raise exception 'Die PIN muss aus 6 Ziffern bestehen'; end if;
  update auth.users
     set encrypted_password = extensions.crypt(p_pin || '#jga-planung', extensions.gen_salt('bf')),
         updated_at = now()
   where id = p_user;
  update profiles set must_change_pin = true where id = p_user;
end $$;
revoke execute on function reset_member_pin(uuid, uuid, text) from anon, public;
grant execute on function reset_member_pin(uuid, uuid, text) to authenticated;

-- ---------- Ausgabe bearbeiten (inkl. Aufteilung) ----------
create or replace function update_expense(p_id uuid, p_title text, p_amount integer, p_paid_by uuid,
                                          p_spent_on date, p_shares jsonb)
returns void language plpgsql security definer set search_path = public as $$
declare x expenses; total integer;
begin
  select * into x from expenses where id = p_id;
  if x.id is null then raise exception 'Ausgabe nicht gefunden'; end if;
  if not (x.created_by = auth.uid() or is_organizer(x.event_id)) then
    raise exception 'Bearbeiten darf nur, wer die Ausgabe angelegt hat, oder die Orga';
  end if;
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
