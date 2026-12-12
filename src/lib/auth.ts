import { supabase } from './supabase'

// Supabase braucht intern eine E-Mail-Adresse. Aus dem Benutzernamen wird eine
// feste Schein-Adresse gebaut; es werden nie E-Mails verschickt.
const DOMAIN = 'nutzer.jga-planung.app'
// Supabase verlangt mind. 6 Zeichen – kurze PINs werden intern verlängert.
const PIN_SUFFIX = '#jga-planung'

export function normalizeUsername(name: string) {
  return name.trim().replace(/\s+/g, ' ')
}

export function usernameToEmail(name: string) {
  const n = normalizeUsername(name).toLowerCase()
  if (/^[a-z0-9._-]+$/.test(n) && !n.startsWith('.') && !n.endsWith('.') && !n.includes('..')) {
    return `${n}@${DOMAIN}`
  }
  const hex = Array.from(new TextEncoder().encode(n))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
  return `u${hex}@${DOMAIN}`
}

function toPassword(pin: string) {
  return pin + PIN_SUFFIX
}

function translate(message: string) {
  const m = message.toLowerCase()
  if (m.includes('invalid login')) return 'Benutzername oder Passwort falsch.'
  if (m.includes('already registered') || m.includes('already exists')) return 'Dieser Benutzername ist schon vergeben.'
  if (m.includes('rate limit') || m.includes('too many')) return 'Zu viele Versuche. Bitte kurz warten.'
  if (m.includes('signups not allowed')) return 'Registrierung ist in Supabase deaktiviert.'
  if (m.includes('email not confirmed')) return 'In Supabase ist „Confirm email“ noch eingeschaltet.'
  return message
}

export async function signIn(username: string, pin: string) {
  const { error } = await supabase.auth.signInWithPassword({
    email: usernameToEmail(username),
    password: toPassword(pin),
  })
  if (error) throw new Error(translate(error.message))
}

export async function signUp(username: string, pin: string) {
  const name = normalizeUsername(username)
  if (name.length < 2) throw new Error('Benutzername bitte mindestens 2 Zeichen.')
  if (name.length > 30) throw new Error('Benutzername bitte höchstens 30 Zeichen.')
  if (pin.length < 4) throw new Error('Passwort bitte mindestens 4 Zeichen.')
  const { data, error } = await supabase.auth.signUp({
    email: usernameToEmail(name),
    password: toPassword(pin),
    options: { data: { username: name } },
  })
  if (error) throw new Error(translate(error.message))
  if (!data.session) {
    // Supabase gibt bei bereits vorhandenem Konto teils keinen Fehler, aber auch keine Session
    throw new Error('Registrierung fehlgeschlagen: Benutzername vergeben oder „Confirm email“ ist in Supabase noch an.')
  }
}

export async function signOut() {
  await supabase.auth.signOut()
}
