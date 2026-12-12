import { useCallback, useEffect, useRef, useState } from 'react'
import { supabase } from './supabase'

/**
 * Lädt alle Zeilen einer Tabelle für ein Event und hält sie per Realtime aktuell.
 */
export function useRows<T>(table: string, eventId: string | undefined, order?: { column: string; ascending?: boolean }) {
  const [rows, setRows] = useState<T[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const orderRef = useRef(order)
  const seq = useRef(0)

  const reload = useCallback(async () => {
    if (!eventId) return
    const mySeq = ++seq.current
    let q = supabase.from(table).select('*').eq('event_id', eventId)
    const o = orderRef.current
    if (o) q = q.order(o.column, { ascending: o.ascending ?? true })
    const { data, error } = await q
    // Eine ältere, langsamere Antwort darf eine neuere nicht überschreiben
    if (mySeq !== seq.current) return
    if (error) setError(error.message)
    else { setRows((data ?? []) as T[]); setError(null) }
    setLoading(false)
  }, [table, eventId])

  useEffect(() => {
    if (!eventId) return
    reload()
    const channel = supabase
      .channel(`${table}-${eventId}-${Math.random().toString(36).slice(2)}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table, filter: `event_id=eq.${eventId}` }, () => reload())
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table, filter: `event_id=eq.${eventId}` }, () => reload())
      // DELETE-Events lassen sich in Supabase nicht filtern
      .on('postgres_changes', { event: 'DELETE', schema: 'public', table }, () => reload())
      .subscribe()
    const onVisible = () => { if (document.visibilityState === 'visible') reload() }
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      supabase.removeChannel(channel)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [table, eventId, reload])

  return { rows, loading, error, reload }
}
