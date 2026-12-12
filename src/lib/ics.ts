import type { AgendaItem, EventRow } from './types'

const esc = (s: string) => s.replace(/\\/g, '\\\\').replace(/\r?\n/g, '\\n').replace(/([,;])/g, '\\$1')
const utc = (iso: string) => new Date(iso).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '')
const day = (d: string) => d.replace(/-/g, '')

const enc = new TextEncoder()

/** Zeilen > 75 Bytes umbrechen (iCalendar-Standard), ohne Umlaute/Emojis zu zerschneiden */
function fold(line: string) {
  const out: string[] = []
  let cur = ''
  let bytes = 0
  for (const ch of line) {
    const n = enc.encode(ch).length
    if (bytes + n > 75) { out.push(cur); cur = ' '; bytes = 1 }
    cur += ch
    bytes += n
  }
  out.push(cur)
  return out.join('\r\n')
}

function addDays(d: string, n: number) {
  const x = new Date(d + 'T12:00:00Z')
  x.setUTCDate(x.getUTCDate() + n)
  return x.toISOString().slice(0, 10)
}

function vevent(lines: string[]) {
  return ['BEGIN:VEVENT', ...lines, 'END:VEVENT']
}

function itemLines(it: AgendaItem, eventName: string, who?: string) {
  const end = it.ends_at ?? new Date(new Date(it.starts_at).getTime() + 60 * 60 * 1000).toISOString()
  // Bewusst ohne Name der Planung: Kalender sind oft auf dem Sperrbildschirm sichtbar oder geteilt
  void eventName
  const desc = [it.notes, who ? `Zuständig: ${who}` : null].filter(Boolean).join('\n')
  return vevent([
    `UID:${it.id}@jga-planung`,
    `DTSTAMP:${utc(new Date().toISOString())}`,
    `DTSTART:${utc(it.starts_at)}`,
    `DTEND:${utc(end)}`,
    `SUMMARY:${esc(it.title)}`,
    ...(it.location ? [`LOCATION:${esc(it.location)}`] : []),
    ...(desc ? [`DESCRIPTION:${esc(desc)}`] : []),
  ])
}

function calendar(events: string[][]) {
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//JGA Planung//DE', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', ...events.flat(), 'END:VCALENDAR']
  return lines.map(fold).join('\r\n') + '\r\n'
}

export function agendaToIcs(items: AgendaItem[], eventName: string, nameOf: (id: string | null) => string | undefined) {
  return calendar(items.map((it) => itemLines(it, eventName, it.responsible ? nameOf(it.responsible) : undefined)))
}

/** Das ganze Event als ganztägiger Termin */
export function eventToIcs(ev: EventRow) {
  if (!ev.start_date) return null
  return calendar([vevent([
    `UID:${ev.id}@jga-planung`,
    `DTSTAMP:${utc(new Date().toISOString())}`,
    `DTSTART;VALUE=DATE:${day(ev.start_date)}`,
    `DTEND;VALUE=DATE:${day(addDays(ev.end_date ?? ev.start_date, 1))}`,
    // Neutraler Titel, damit die Braut nichts im Kalender oder auf dem Sperrbildschirm sieht
    `SUMMARY:${ev.start_date === ev.end_date || !ev.end_date ? 'Mädelstag 🥂' : 'Mädelswochenende 🥂'}`,
    ...(ev.location ? [`LOCATION:${esc(ev.location)}`] : []),
  ])])
}

/** .ics-Datei öffnen – iPhone und Android bieten dann „Zum Kalender hinzufügen“ an */
export function downloadIcs(content: string, filename: string) {
  const blob = new Blob([content], { type: 'text/calendar;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = (filename.replace(/[^\wäöüÄÖÜß -]/g, '').trim().replace(/\s+/g, '-') || 'Termin') + '.ics'
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 10000)
}
