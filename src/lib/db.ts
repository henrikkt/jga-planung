/**
 * Supabase meldet bei fehlender Berechtigung (Row Level Security) beim Löschen
 * keinen Fehler, sondern löscht einfach 0 Zeilen. Daher mit .select() die
 * gelöschten Zeilen zurückholen und hier prüfen.
 */
export function deleteError(
  res: { data: unknown[] | null; error: { message: string } | null },
  noRows = 'Das konnte nicht gelöscht werden – das darf nur, wer es angelegt hat, oder die Orga.',
): string | null {
  if (res.error) return res.error.message
  if (!res.data || res.data.length === 0) return noRows
  return null
}
