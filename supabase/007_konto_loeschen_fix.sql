-- =====================================================================
-- JGA Planung – Fix: Konto löschen
-- Bringt die Funktion delete_my_account() (neu) in die Datenbank – auch wenn
-- Skript 006 nicht oder nicht vollständig gelaufen ist – und macht sie robust:
-- Falls Supabase das Ändern der Login-Daten nicht erlaubt, werden die
-- persönlichen Daten trotzdem entfernt.
-- Voraussetzung: schema.sql und 002–005. Mehrfaches Ausführen ist unschädlich.
-- =====================================================================

drop function if exists delete_my_account();

create function delete_my_account()
returns text language plpgsql security definer set search_path = public, extensions as $$
declare
  me uuid := auth.uid();
  ev record;
  heir uuid;
  login_removed boolean := true;
begin
  if me is null then raise exception 'Nicht angemeldet'; end if;

  for ev in select event_id from memberships where user_id = me loop
    if not exists (select 1 from memberships where event_id = ev.event_id and user_id <> me) then
      delete from events where id = ev.event_id;            -- allein: Planung löschen
    elsif not exists (select 1 from memberships
                      where event_id = ev.event_id and user_id <> me and role = 'organizer') then
      select user_id into heir from memberships              -- einzige Orga: Nachfolge
       where event_id = ev.event_id and user_id <> me order by joined_at limit 1;
      update memberships set role = 'organizer' where event_id = ev.event_id and user_id = heir;
    end if;
  end loop;

  delete from poll_votes where user_id = me;
  delete from idea_reactions where user_id = me;
  begin
    delete from comments where created_by = me;
  exception when undefined_table then null;
  end;
  delete from memberships where user_id = me;
  update profiles set username = 'Ehemaliges Mitglied' where id = me;
  begin
    update profiles set paypal_me = null, must_change_pin = false where id = me;
  exception when undefined_column then null;
  end;

  -- Login unbrauchbar machen und Benutzernamen freigeben
  begin
    update auth.users
       set email = 'geloescht-' || me::text || '@nutzer.jga-planung.app',
           encrypted_password = extensions.crypt(gen_random_uuid()::text, extensions.gen_salt('bf')),
           raw_user_meta_data = '{}'::jsonb,
           updated_at = now()
     where id = me;
  exception when others then
    login_removed := false;
  end;
  begin
    execute 'update auth.identities set identity_data = jsonb_build_object(''sub'', $1::text, ''email'', $2) where user_id = $1'
      using me, 'geloescht-' || me::text || '@nutzer.jga-planung.app';
  exception when others then null;
  end;
  begin
    execute 'delete from auth.sessions where user_id = $1' using me;
  exception when others then null;
  end;

  return case when login_removed then 'ok' else 'login_bleibt' end;
end $$;

revoke execute on function delete_my_account() from anon, public;
grant execute on function delete_my_account() to authenticated;

-- Supabase-API sofort über die neue Funktion informieren
notify pgrst, 'reload schema';
