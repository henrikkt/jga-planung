import { supabase } from './supabase'

// Supabase braucht intern eine E-Mail-Adresse. Aus dem Benutzernamen wird eine
// feste Schein-Adresse gebaut; es werden nie E-Mails verschickt.
const DOMAIN = 'nutzer.jga-planung.app'
// Die PIN wird intern um einen festen Zusatz verlängert (Supabase-Passwortregeln).
const PIN_SUFFIX = '#jga-planung'
export const PIN_LENGTH = 6
export const isValidPin = (pin: string) => new RegExp(`^\\d{${PIN_LENGTH}}$`).test(pin)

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
  if (m.includes('invalid login')) return 'Benutzername oder PIN falsch.'
  if (m.includes('already registered') || m.includes('already exists')) return 'Dieser Benutzername ist schon vergeben.'
  if (m.includes('rate limit') || m.includes('too many')) return 'Zu viele Versuche. Bitte kurz warten.'
  if (m.includes('signups not allowed')) return 'Registrierung ist in Supabase deaktiviert.'
  if (m.includes('email not confirmed')) return 'In Supabase ist „Confirm email“ noch eingeschaltet.'
  return message
}

export async function signIn(username: string, pin: string) {
  if (!isValidPin(pin)) throw new Error(`Die PIN hat ${PIN_LENGTH} Ziffern.`)
  await clearOfflineCache() // keine Offline-Daten einer anderen Person auf diesem Gerät zeigen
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
  if (!isValidPin(pin)) throw new Error(`Die PIN muss aus genau ${PIN_LENGTH} Ziffern bestehen.`)
  await clearOfflineCache()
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

/** Offline-Zwischenspeicher leeren, damit nach dem Abmelden nichts auf dem Gerät bleibt */
export async function clearOfflineCache() {
  try {
    if ('caches' in window) for (const k of await caches.keys()) if (k.startsWith('jga-data')) await caches.delete(k)
  } catch { /* egal */ }
}

export async function signOut() {
  await clearOfflineCache()
  // Ohne Netz scheitert das Abmelden auf dem Server – dann zumindest auf diesem Gerät abmelden
  const { error } = await supabase.auth.signOut()
  if (error) await supabase.auth.signOut({ scope: 'local' })
}

/** Konto löschen: persönliche Daten weg, gemeinsame Inhalte bleiben als „Ehemaliges Mitglied“ */
export async function deleteAccount(): Promise<'ok' | 'login_bleibt'> {
  const { data, error } = await supabase.rpc('delete_my_account')
  if (error) throw new Error(dbError(error.message))
  await clearOfflineCache()
  await supabase.auth.signOut({ scope: 'local' })
  return data === 'login_bleibt' ? 'login_bleibt' : 'ok'
}

/** Verständliche Meldung, wenn ein Datenbank-Update (SQL-Skript) noch fehlt */
export function dbError(message: string) {
  if (/schema cache|could not find the function|does not exist/i.test(message)) {
    return 'In der Datenbank fehlt noch ein Update. Bitte das neueste SQL-Skript aus dem Ordner „supabase“ im Supabase SQL Editor ausführen. (' + message + ')'
  }
  return message
}

/** Eigene PIN ändern (man ist eingeloggt) */
export async function changePin(pin: string) {
  if (!isValidPin(pin)) throw new Error(`Die PIN muss aus genau ${PIN_LENGTH} Ziffern bestehen.`)
  const { data, error } = await supabase.auth.updateUser({ password: toPassword(pin) })
  if (error) {
    const m = error.message.toLowerCase()
    if (m.includes('same') || m.includes('different')) throw new Error('Das ist schon deine aktuelle PIN.')
    if (m.includes('reauth') || m.includes('nonce') || m.includes('current password')) {
      throw new Error('Supabase verlangt eine erneute Bestätigung. In Supabase unter Authentication → Email „Secure password change“ ausschalten.')
    }
    throw new Error(translate(error.message))
  }
  if (data.user) await supabase.from('profiles').update({ must_change_pin: false }).eq('id', data.user.id)
}

/** Zufällige 6-stellige Einmal-PIN für den Reset durch die Orga */
export function randomPin() {
  const n = crypto.getRandomValues(new Uint32Array(1))[0] % 10 ** PIN_LENGTH
  return String(n).padStart(PIN_LENGTH, '0')
}
