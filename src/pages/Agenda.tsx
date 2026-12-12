import { useState, type FormEvent } from 'react'
import { supabase } from '../lib/supabase'
import { useEvent } from '../lib/event'
import { useRows } from '../lib/useRows'
import { fmtTime, fmtWeekday, fromLocalInput, toLocalInput } from '../lib/format'
import type { AgendaItem } from '../lib/types'
import { Button, Card, Empty, ErrorText, Input, PageHeader, Select, Sheet, Textarea } from '../ui'

export default function AgendaPage() {
  const { event, name } = useEvent()
  const { rows: items, reload } = useRows<AgendaItem>('agenda_items', event.id, { column: 'starts_at' })
  const [editing, setEditing] = useState<AgendaItem | 'new' | null>(null)

  const days = new Map<string, AgendaItem[]>()
  for (const it of items) {
    const key = toLocalInput(it.starts_at).slice(0, 10)
    days.set(key, [...(days.get(key) ?? []), it])
  }
  const now = new Date()

  return (
    <div>
      <PageHeader title="Ablauf" action={<Button onClick={() => setEditing('new')}>+ Programmpunkt</Button>} />
      {items.length === 0 && <Empty>Noch kein Programm. Trag ein, was wann passiert – Treffpunkt, Aktivitäten, Essen, Party.</Empty>}
      <div className="space-y-6">
        {[...days.entries()].map(([day, list]) => (
          <section key={day}>
            <h2 className="mb-2 font-semibold capitalize text-pink-700">{fmtWeekday(day)}</h2>
            <ol className="relative space-y-3 border-l-2 border-rose-200 pl-4">
              {list.map((it) => {
                const running = new Date(it.starts_at) <= now && now <= new Date(it.ends_at ?? it.starts_at)
                return (
                  <li key={it.id} className="relative">
                    <span className={`absolute -left-[1.4rem] top-4 h-3 w-3 rounded-full ${running ? 'bg-green-500 ring-4 ring-green-100' : 'bg-pink-400'}`} />
                    <button className="block w-full text-left" onClick={() => setEditing(it)}>
                      <Card className={running ? 'ring-2 ring-green-400' : ''}>
                        <div className="text-sm font-medium text-pink-700">
                          {fmtTime(it.starts_at)}{it.ends_at ? ` – ${fmtTime(it.ends_at)}` : ''} Uhr {running && <span className="text-green-600">· läuft gerade</span>}
                        </div>
                        <div className="font-semibold">{it.title}</div>
                        {it.location && (
                          <a href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(it.location)}`} target="_blank" rel="noreferrer"
                            onClick={(e) => e.stopPropagation()} className="text-sm text-pink-700 underline">📍 {it.location}</a>
                        )}
                        {it.notes && <p className="mt-1 whitespace-pre-wrap text-sm text-gray-700">{it.notes}</p>}
                        {it.responsible && <p className="mt-1 text-xs text-gray-500">Zuständig: {name(it.responsible)}</p>}
                      </Card>
                    </button>
                  </li>
                )
              })}
            </ol>
          </section>
        ))}
      </div>
      {editing && <AgendaForm item={editing === 'new' ? null : editing} onClose={() => setEditing(null)} onSaved={reload} />}
    </div>
  )
}

function AgendaForm({ item, onClose, onSaved }: { item: AgendaItem | null; onClose: () => void; onSaved: () => void }) {
  const { event, members, name } = useEvent()
  const defaultStart = event.start_date ? `${event.start_date}T14:00` : ''
  const [title, setTitle] = useState(item?.title ?? '')
  const [start, setStart] = useState(item ? toLocalInput(item.starts_at) : defaultStart)
  const [end, setEnd] = useState(item?.ends_at ? toLocalInput(item.ends_at) : '')
  const [loc, setLoc] = useState(item?.location ?? '')
  const [notes, setNotes] = useState(item?.notes ?? '')
  const [resp, setResp] = useState(item?.responsible ?? '')
  const [error, setError] = useState('')

  async function save(e: FormEvent) {
    e.preventDefault()
    if (end && end < start) { setError('Das Ende liegt vor dem Beginn.'); return }
    const row = {
      title: title.trim(), starts_at: fromLocalInput(start), ends_at: end ? fromLocalInput(end) : null,
      location: loc.trim() || null, notes: notes.trim() || null, responsible: resp || null,
    }
    const { error } = item
      ? await supabase.from('agenda_items').update(row).eq('id', item.id)
      : await supabase.from('agenda_items').insert({ ...row, event_id: event.id })
    if (error) { setError(error.message); return }
    onSaved(); onClose()
  }
  async function del() {
    if (!item || !confirm('Programmpunkt löschen?')) return
    const { error } = await supabase.from('agenda_items').delete().eq('id', item.id)
    if (error) { setError(error.message); return }
    onSaved(); onClose()
  }

  return (
    <Sheet open onClose={onClose} title={item ? 'Programmpunkt' : 'Neuer Programmpunkt'}>
      <form onSubmit={save} className="space-y-3">
        <Input label="Was?" value={title} onChange={(e) => setTitle(e.target.value)} required placeholder="z. B. Treffpunkt Hauptbahnhof" />
        <Input label="Beginn" type="datetime-local" value={start} onChange={(e) => setStart(e.target.value)} required />
        <Input label="Ende (optional)" type="datetime-local" value={end} onChange={(e) => setEnd(e.target.value)} />
        <Input label="Ort / Adresse" value={loc} onChange={(e) => setLoc(e.target.value)} />
        <Textarea label="Notizen" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="z. B. Dresscode, was mitbringen" />
        <Select label="Zuständig" value={resp} onChange={(e) => setResp(e.target.value)}>
          <option value="">Niemand bestimmt</option>
          {members.map((m) => <option key={m.user_id} value={m.user_id}>{name(m.user_id)}</option>)}
        </Select>
        <ErrorText>{error}</ErrorText>
        <Button type="submit" className="w-full">Speichern</Button>
        {item && <Button type="button" variant="danger" className="w-full" onClick={del}>Löschen</Button>}
      </form>
    </Sheet>
  )
}
