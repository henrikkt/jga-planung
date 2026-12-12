import { createClient } from '@supabase/supabase-js'

// Öffentliche Werte: der Publishable Key ist für das Frontend gedacht.
// Die Daten schützen die Row-Level-Security-Regeln in der Datenbank.
// Für Tests lassen sich beide per VITE_SUPABASE_URL / VITE_SUPABASE_KEY überschreiben.
export const SUPABASE_URL: string = import.meta.env.VITE_SUPABASE_URL || 'https://tdmfgleftijxudwsvmkm.supabase.co'
export const SUPABASE_KEY: string = import.meta.env.VITE_SUPABASE_KEY || 'sb_publishable_jPA5NO_7oY4i_ufSRcO5hw_TlkpQTqj'

export const supabase = createClient(SUPABASE_URL, SUPABASE_KEY, {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false },
})
