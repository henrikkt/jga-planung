import { createClient } from '@supabase/supabase-js'

// Öffentliche Werte: der Publishable Key ist für das Frontend gedacht.
// Die Daten schützen die Row-Level-Security-Regeln in der Datenbank.
export const SUPABASE_URL = 'https://tdmfgleftijxudwsvmkm.supabase.co'
export const SUPABASE_KEY = 'sb_publishable_jPA5NO_7oY4i_ufSRcO5hw_TlkpQTqj'

export const supabase = createClient(SUPABASE_URL, SUPABASE_KEY, {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false },
})
