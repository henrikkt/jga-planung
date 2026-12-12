-- =====================================================================
-- JGA Planung – Erweiterung 5: Challenges / Bingo für den großen Tag
-- Voraussetzung: schema.sql, 002, 003 und 004 sind gelaufen.
-- Im Supabase SQL Editor ausführen (New query → Run).
-- Vorhandene Daten bleiben erhalten. Mehrfaches Ausführen ist unschädlich.
-- =====================================================================

-- Neue Liste "challenge" in den Aufgaben
alter table tasks drop constraint if exists tasks_list_type_check;
alter table tasks add constraint tasks_list_type_check
  check (list_type in ('todo', 'packing', 'shopping', 'challenge'));

-- Wer hat die Challenge geschafft, und optional ein Beweisfoto
alter table tasks add column if not exists done_by uuid references auth.users on delete set null;
alter table tasks add column if not exists image_path text;
