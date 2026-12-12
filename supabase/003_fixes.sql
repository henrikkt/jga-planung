-- =====================================================================
-- JGA Planung – Erweiterung 3: Sicherheits- und Fehlerkorrekturen
-- Im Supabase SQL Editor ausführen (New query → Run), NACH schema.sql und 002.
-- Vorhandene Daten bleiben erhalten. Mehrfaches Ausführen ist unschädlich.
-- =====================================================================

-- ---------- Konten löschen darf nicht an "created_by not null" scheitern ----------
-- (events/invites.created_by haben "on delete set null", waren aber "not null")
alter table events alter column created_by drop not null;
alter table invites alter column created_by drop not null;

-- ---------- Unnötige Tabellenrechte entziehen ----------
-- TRUNCATE/TRIGGER/REFERENCES umgehen bzw. brauchen keine Zugriffsregeln
revoke truncate, references, trigger on all tables in schema public from anon, authenticated;
revoke all on comments from anon;
-- Ausgaben, Anteile und Rückzahlungen werden nie bearbeitet, nur angelegt/gelöscht.
-- Sonst könnte jemand z. B. den Betrag ändern, ohne dass die Anteile mitziehen.
revoke update on expenses, expense_shares, settlements from authenticated;

-- ---------- Ersteller und Event eines Eintrags sind unveränderlich ----------
-- Sonst könnte ein Mitglied sich per "created_by" zur Erstellerin machen (und dann
-- löschen) oder Einträge in ein anderes Event verschieben.
create or replace function guard_row_update() returns trigger
language plpgsql set search_path = public as $$
begin
  if new.event_id is distinct from old.event_id then
    raise exception 'Ein Eintrag kann nicht in eine andere Planung verschoben werden';
  end if;
  if new.created_by is distinct from old.created_by then
    raise exception 'Die Erstellerin eines Eintrags kann nicht geändert werden';
  end if;
  if tg_table_name = 'polls' then
    if old.anonymous and not new.anonymous then
      raise exception 'Eine anonyme Umfrage kann nicht nachträglich öffentlich gemacht werden';
    end if;
  end if;
  return new;
end $$;
revoke execute on function guard_row_update() from anon, public;

do $$
declare t text;
begin
  foreach t in array array['ideas', 'polls', 'agenda_items', 'tasks', 'expenses', 'settlements', 'comments'] loop
    execute format('drop trigger if exists guard_row_update on %I', t);
    execute format('create trigger guard_row_update before update on %I for each row execute function guard_row_update()', t);
  end loop;
end $$;

-- ---------- Umfragen: nur Erstellerin oder Orga darf ändern (z. B. abschließen) ----------
drop policy if exists "ändern" on polls;
create policy "ändern" on polls for update to authenticated
  using (created_by = auth.uid() or is_organizer(event_id))
  with check (is_member(event_id));

-- ---------- Antwortoptionen: nur Erstellerin der Umfrage oder Orga ----------
drop policy if exists "anlegen" on poll_options;
create policy "anlegen" on poll_options for insert to authenticated with check (
  is_member(event_id)
  and exists (select 1 from polls p where p.id = poll_id and p.event_id = poll_options.event_id
              and (p.created_by = auth.uid() or is_organizer(p.event_id))));
drop policy if exists "löschen" on poll_options;
create policy "löschen" on poll_options for delete to authenticated using (
  is_organizer(event_id)
  or exists (select 1 from polls p where p.id = poll_id and p.created_by = auth.uid()));

-- ---------- Stimmen: nur in offenen Umfragen, auch beim Ändern/Zurücknehmen ----------
create or replace function poll_is_open(p_poll uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from polls p where p.id = p_poll and is_member(p.event_id)
                 and not p.closed and (p.closes_at is null or p.closes_at > now()));
$$;
revoke execute on function poll_is_open(uuid) from anon, public;
grant execute on function poll_is_open(uuid) to authenticated;

drop policy if exists "abstimmen" on poll_votes;
create policy "abstimmen" on poll_votes for insert to authenticated with check (
  user_id = auth.uid() and is_member(event_id) and poll_is_open(poll_id)
  and exists (select 1 from poll_options o join polls p on p.id = o.poll_id
              where o.id = option_id and p.id = poll_votes.poll_id
                and p.event_id = poll_votes.event_id));
drop policy if exists "stimme ändern" on poll_votes;
create policy "stimme ändern" on poll_votes for update to authenticated
  using (user_id = auth.uid() and poll_is_open(poll_id))
  with check (
    user_id = auth.uid() and is_member(event_id) and poll_is_open(poll_id)
    and exists (select 1 from poll_options o join polls p on p.id = o.poll_id
                where o.id = option_id and p.id = poll_votes.poll_id
                  and p.event_id = poll_votes.event_id));
drop policy if exists "stimme löschen" on poll_votes;
create policy "stimme löschen" on poll_votes for delete to authenticated
  using (user_id = auth.uid() and poll_is_open(poll_id));

-- ---------- Reaktionen: Ändern mit denselben Prüfungen wie Anlegen ----------
drop policy if exists "reaktion ändern" on idea_reactions;
create policy "reaktion ändern" on idea_reactions for update to authenticated
  using (user_id = auth.uid())
  with check (
    user_id = auth.uid() and is_member(event_id)
    and exists (select 1 from ideas i where i.id = idea_id and i.event_id = idea_reactions.event_id));

-- ---------- Ausgaben: nur Mitglieder als Zahlende / Beteiligte ----------
drop policy if exists "anlegen" on expenses;
create policy "anlegen" on expenses for insert to authenticated with check (
  is_member(event_id) and created_by = auth.uid()
  and exists (select 1 from memberships m where m.event_id = expenses.event_id and m.user_id = paid_by));

-- Anteile darf nur hinzufügen, wer die Ausgabe angelegt hat (sonst könnte jede
-- an fremde Ausgaben weitere Anteile hängen und die Abrechnung verfälschen)
drop policy if exists "anlegen" on expense_shares;
create policy "anlegen" on expense_shares for insert to authenticated with check (
  is_member(event_id)
  and exists (select 1 from expenses x where x.id = expense_id
              and x.event_id = expense_shares.event_id and x.created_by = auth.uid())
  and exists (select 1 from memberships m where m.event_id = expense_shares.event_id
              and m.user_id = expense_shares.user_id));

drop policy if exists "anlegen" on settlements;
create policy "anlegen" on settlements for insert to authenticated with check (
  is_member(event_id) and created_by = auth.uid() and from_user <> to_user);
