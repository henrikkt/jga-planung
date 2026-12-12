import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import type { Session } from '@supabase/supabase-js'
import { supabase } from './supabase'
import { clearOfflineCache } from './auth'

const Ctx = createContext<{ session: Session | null; ready: boolean }>({ session: null, ready: false })

export function SessionProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  const [ready, setReady] = useState(false)
  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => { setSession(data.session); setReady(true) })
    const { data } = supabase.auth.onAuthStateChange((e, s) => {
      setSession(s)
      // Auch wenn die Sitzung von selbst endet: Offline-Daten nicht für die nächste Person liegen lassen
      if (e === 'SIGNED_OUT') clearOfflineCache()
    })
    return () => data.subscription.unsubscribe()
  }, [])
  return <Ctx.Provider value={{ session, ready }}>{children}</Ctx.Provider>
}

export const useSession = () => useContext(Ctx)
export const useUserId = () => useContext(Ctx).session?.user.id ?? ''
export const useUsername = () => (useContext(Ctx).session?.user.user_metadata?.username as string | undefined) ?? ''
