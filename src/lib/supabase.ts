import { createClient } from '@supabase/supabase-js'

// Öffentliche Werte: der Publishable Key ist für das Frontend gedacht.
// Die Daten schützen die Row-Level-Security-Regeln in der Datenbank.
// Für Tests lassen sich beide per VITE_SUPABASE_URL / VITE_SUPABASE_KEY überschreiben.
export const SUPABASE_URL: string = import.meta.env.VITE_SUPABASE_URL || 'https://tdmfgleftijxudwsvmkm.supabase.co'
export const SUPABASE_KEY: string = import.meta.env.VITE_SUPABASE_KEY || 'sb_publishable_jPA5NO_7oY4i_ufSRcO5hw_TlkpQTqj'

// Ohne Netz meldet der Browser nur „TypeError: Failed to fetch“. Die Fehlermeldungen
// der App lauten dann „Keine Internetverbindung: Bitte prüfe …“ statt Technik-Englisch.
class OfflineError extends Error {
  constructor() {
    super('Bitte prüfe dein Netz und versuch es gleich nochmal.')
    this.name = 'Keine Internetverbindung'
  }
}
const fetchWithGermanErrors: typeof fetch = async (input, init) => {
  try {
    return await fetch(input, init)
  } catch (e) {
    if (e instanceof TypeError) throw new OfflineError()
    throw e
  }
}

export const supabase = createClient(SUPABASE_URL, SUPABASE_KEY, {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false },
  global: { fetch: fetchWithGermanErrors },
})
