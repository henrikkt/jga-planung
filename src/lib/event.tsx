import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { supabase } from './supabase'
import { useRows } from './useRows'
import { useUserId } from './session'
import type { EventRow, Membership, Profile } from './types'

interface EventCtx {
  event: EventRow
  members: Membership[]
  profiles: Record<string, Profile>
  me: Membership | undefined
  isOrganizer: boolean
  name: (userId: string | null | undefined) => string
  reloadEvent: () => Promise<void>
  reloadMembers: () => Promise<void>
  reloadProfiles: () => void
}

const Ctx = createContext<EventCtx | null>(null)

export function EventProvider({ eventId, children, fallback }: { eventId: string; children: ReactNode; fallback: (state: 'loading' | 'missing') => ReactNode }) {
  const userId = useUserId()
  const [event, setEvent] = useState<EventRow | null>(null)
  const [state, setState] = useState<'loading' | 'ok' | 'missing'>('loading')
  const { rows: members, reload: reloadMembers } = useRows<Membership>('memberships', eventId, { column: 'joined_at' })
  const [profiles, setProfiles] = useState<Record<string, Profile>>({})
  const [profilesLoaded, setProfilesLoaded] = useState(false)

  const reloadEvent = useCallback(async () => {
    const { data, error } = await supabase.from('events').select('*').eq('id', eventId).maybeSingle()
    // Netzfehler (z. B. kurz kein Empfang): bereits geladene Planung behalten statt „gibt es nicht“
    if (error) { setState((s) => (s === 'ok' ? s : 'missing')); return }
    setEvent(data as EventRow | null)
    setState(data ? 'ok' : 'missing')
  }, [eventId])

  useEffect(() => {
    reloadEvent()
    // Planungsdaten (Name, Datum, Ort) haben kein Live-Update: beim Zurückkehren in die App neu laden
    const onVisible = () => { if (document.visibilityState === 'visible') reloadEvent() }
    document.addEventListener('visibilitychange', onVisible)
    return () => document.removeEventListener('visibilitychange', onVisible)
  }, [reloadEvent])

  const memberIds = members.map((m) => m.user_id).sort().join(',')
  const [profilesTick, setProfilesTick] = useState(0)
  const reloadProfiles = useCallback(() => setProfilesTick((t) => t + 1), [])
  useEffect(() => {
    if (!memberIds) return
    let cancelled = false
    supabase.from('profiles').select('id, username, paypal_me').in('id', memberIds.split(',')).then(({ data }) => {
      if (cancelled) return
      const map: Record<string, Profile> = {}
      for (const p of (data ?? []) as Profile[]) map[p.id] = p
      setProfiles(map)
      setProfilesLoaded(true)
    })
    return () => { cancelled = true }
  }, [memberIds, profilesTick])

  const value = useMemo<EventCtx | null>(() => {
    if (!event) return null
    const me = members.find((m) => m.user_id === userId)
    return {
      event, members, profiles, me,
      isOrganizer: me?.role === 'organizer',
      // Nicht (mehr) sichtbare Profile gehören Leuten, die ausgetreten sind oder ihr Konto gelöscht haben
      name: (id) => (id ? profiles[id]?.username ?? (profilesLoaded ? 'Ehemaliges Mitglied' : '…') : '–'),
      reloadEvent, reloadMembers, reloadProfiles,
    }
  }, [event, members, profiles, profilesLoaded, userId, reloadEvent, reloadMembers, reloadProfiles])

  if (state !== 'ok' || !value) return <>{fallback(state === 'missing' ? 'missing' : 'loading')}</>
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

export function useEvent() {
  const v = useContext(Ctx)
  if (!v) throw new Error('useEvent außerhalb von EventProvider')
  return v
}
