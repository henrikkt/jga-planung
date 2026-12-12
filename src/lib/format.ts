export const euro = (cents: number) =>
  (cents / 100).toLocaleString('de-DE', { style: 'currency', currency: 'EUR' })

export function parseEuro(input: string): number | null {
  const s = input.trim().replace(/\s|€/g, '').replace(/\.(?=\d{3}(\D|$))/g, '').replace(',', '.')
  if (!s) return null
  const v = Number(s)
  if (!Number.isFinite(v) || v < 0) return null
  return Math.round(v * 100)
}

export const fmtDate = (d: string | Date, opts: Intl.DateTimeFormatOptions = { day: '2-digit', month: '2-digit', year: 'numeric' }) =>
  new Date(typeof d === 'string' && d.length === 10 ? d + 'T12:00:00' : d).toLocaleDateString('de-DE', opts)

export const fmtTime = (d: string) =>
  new Date(d).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })

export const fmtWeekday = (d: string) =>
  fmtDate(d, { weekday: 'long', day: '2-digit', month: 'long' })

export function daysUntil(date: string) {
  const target = new Date(date + 'T00:00:00')
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  return Math.round((target.getTime() - today.getTime()) / 86400000)
}

// Datum/Zeit für <input type="datetime-local"> <-> ISO
export function toLocalInput(iso: string) {
  const d = new Date(iso)
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`
}
/** Heutiges Datum (JJJJ-MM-TT) in der Zeitzone des Geräts – nicht UTC */
export function todayLocal() {
  return toLocalInput(new Date().toISOString()).slice(0, 10)
}
export const fromLocalInput = (v: string) => new Date(v).toISOString()
