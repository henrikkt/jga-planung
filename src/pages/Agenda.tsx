import { useState, type FormEvent } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useEvent } from '../lib/event'
import { useRows } from '../lib/useRows'
import { fmtTime, fmtWeekday, fromLocalInput, toLocalInput } from '../lib/format'
import type { AgendaItem, Comment, FileRow } from '../lib/types'
import { FileLink, FileSheet, FilesSection } from '../Files'
import { agendaToIcs, downloadIcs } from '../lib/ics'
import { Comments } from '../Comments'
import { deleteError } from '../lib/db'
import { Button, Card, Empty, ErrorText, Input, PageHeader, Select, Sheet, Textarea } from '../ui'
import { Linkify } from '../Linkify'

export default function AgendaPage() {
  const { event, name } = useEvent()
  const { rows: items, reload } = useRows<AgendaItem>('agenda_items', event.id, { column: 'starts_at' })
  const { rows: comments, reload: reloadComments } = useRows<Comment>('comments', event.id)
  const { rows: files, reload: reloadFiles } = useRows<FileRow>('files', event.id, { column: 'created_at' })
  const [fileEdit, setFileEdit] = useState<FileRow | null>(null)
  const location = useLocation()
  const navigate = useNavigate()
  const prefill = (location.state as { prefill?: { title: string; notes: string } } | null)?.prefill
  const [editing, setEditing] = useState<AgendaItem | 'new' | null>(prefill ? 'new' : null)
  const closeForm = () => { setEditing(null); if (prefill) navigate('.', { replace: true, state: null }) }
  const nameOf = (id: string | null) => (id ? name(id) : undefined)
  const exportAll = () => downloadIcs(agendaToIcs(items, event.name, nameOf), "Ablauf")
  const exportOne = (it: AgendaItem) => downloadIcs(agendaToIcs([it], event.name, nameOf), it.title)

  const days = new Map<string, AgendaItem[]>()
  for (const it of items) {
    const key = toLocalInput(it.starts_at).slice(0, 10)
    days.set(key, [...(days.get(key) ?? []), it])
  }
  const now = new Date()

  return (
    <div>
      <PageHeader title="Ablauf" action={<Button onClick={() => setEditing('new')}>+ Programmpunkt</Button>} />
      <FilesSection files={files} agenda={items} onChange={reloadFiles} />

      {items.length > 0 && (
        <button onClick={exportAll} className="mb-4 flex w-full items-center justify-center gap-2 rounded-xl bg-white px-4 py-2.5 font-medium text-baby-800 ring-1 ring-baby-200">
          📅 Ganzen Ablauf in meinen Kalender
        </button>
      )}
      {items.length === 0 && <Empty>Noch kein Programm. Trag ein, was wann passiert – Treffpunkt, Aktivitäten, Essen, Party.</Empty>}
      <div className="space-y-6">
        {[...days.entries()].map(([day, list]) => (
          <section key={day}>
            <h2 className="mb-2 font-semibold capitalize text-baby-700">{fmtWeekday(day)}</h2>
            <ol className="relative space-y-3 border-l-2 border-baby-200 pl-4">
              {list.map((it) => {
                // ohne Ende: wie auf der Startseite („Heute“) eine Stunde als „läuft gerade“ werten
                const running = new Date(it.starts_at) <= now && now < (it.ends_at ? new Date(it.ends_at) : new Date(new Date(it.starts_at).getTime() + 60 * 60 * 1000))
                return (
                  <li key={it.id} className="relative">
                    <span className={`absolute -left-[1.4rem] top-4 h-3 w-3 rounded-full ${running ? 'bg-green-500 ring-4 ring-green-100' : 'bg-baby-400'}`} />
                    <div role="button" tabIndex={0} aria-label={`${it.title} bearbeiten`} className="block w-full cursor-pointer text-left" onClick={() => setEditing(it)}
                      onKeyDown={(e) => { if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); setEditing(it) } }}>
                      <Card className={running ? 'ring-2 ring-green-400' : ''}>
                        <div className="text-sm font-medium text-baby-700">
                          {fmtTime(it.starts_at)}{it.ends_at ? ` – ${fmtTime(it.ends_at)}` : ''} Uhr {running && <span className="text-green-600">· läuft gerade</span>}
                        </div>
                        <div className="font-semibold">{it.title}</div>
                        {it.location && (
                          <a href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(it.location)}`} target="_blank" rel="noreferrer"
                            onClick={(e) => e.stopPropagation()} className="text-sm text-baby-700 underline">📍 {it.location}</a>
                        )}
                        {it.notes && <p className="mt-1 whitespace-pre-wrap text-sm text-gray-700"><Linkify text={it.notes} /></p>}
                        {it.responsible && <p className="mt-1 text-xs text-gray-500">Zuständig: {name(it.responsible)}</p>}
                        {files.some((f) => f.agenda_id === it.id) && (
                          <div className="mt-1 divide-y divide-baby-50 rounded-xl bg-baby-50 px-2">
                            {files.filter((f) => f.agenda_id === it.id).map((f) => <FileLink key={f.id} file={f} onEdit={() => setFileEdit(f)} />)}
                          </div>
                        )}
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0 flex-1"><Comments targetType="agenda" targetId={it.id} comments={comments} onChange={reloadComments} /></div>
                          <button onClick={(e) => { e.stopPropagation(); exportOne(it) }} className="mt-2 shrink-0 text-sm text-baby-700">📅 Kalender</button>
                        </div>
                      </Card>
                    </div>
                  </li>
                )
              })}
            </ol>
          </section>
        ))}
      </div>
      {fileEdit && <FileSheet file={fileEdit} agenda={items} onClose={() => setFileEdit(null)} onChange={reloadFiles} />}
      {editing && <AgendaForm item={editing === 'new' ? null : editing} prefill={editing === 'new' ? prefill : undefined} onClose={closeForm} onSaved={reload} />}
    </div>
  )
}

function AgendaForm({ item, prefill, onClose, onSaved }: { item: AgendaItem | null; prefill?: { title: string; notes: string }; onClose: () => void; onSaved: () => void }) {
  const { event, members, name } = useEvent()
  const defaultStart = event.start_date ? `${event.start_date}T14:00` : ''
  const [title, setTitle] = useState(item?.title ?? prefill?.title ?? '')
  const [start, setStart] = useState(item ? toLocalInput(item.starts_at) : defaultStart)
  const [end, setEnd] = useState(item?.ends_at ? toLocalInput(item.ends_at) : '')
  const [loc, setLoc] = useState(item?.location ?? '')
  const [notes, setNotes] = useState(item?.notes ?? prefill?.notes ?? '')
  const [resp, setResp] = useState(item?.responsible ?? '')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function save(e: FormEvent) {
    e.preventDefault()
    setError('')
    if (busy) return // Doppeltippen würde sonst den Programmpunkt doppelt anlegen
    if (!title.trim()) { setError('Bitte eintragen, was passiert.'); return }
    if (!start) { setError('Bitte einen Beginn angeben.'); return }
    if (end && end < start) { setError('Das Ende liegt vor dem Beginn.'); return }
    const row = {
      title: title.trim(), starts_at: fromLocalInput(start), ends_at: end ? fromLocalInput(end) : null,
      location: loc.trim() || null, notes: notes.trim() || null, responsible: resp || null,
    }
    setBusy(true)
    const { error } = item
      ? await supabase.from('agenda_items').update(row).eq('id', item.id)
      : await supabase.from('agenda_items').insert({ ...row, event_id: event.id })
    setBusy(false)
    if (error) { setError(error.message); return }
    onSaved(); onClose()
  }
  async function del() {
    if (!item || !confirm('Programmpunkt löschen?')) return
    const err = deleteError(await supabase.from('agenda_items').delete().eq('id', item.id).select('id'))
    if (err) { setError(err); return }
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
        <Button type="submit" className="w-full" disabled={busy}>Speichern</Button>
        {item && <Button type="button" variant="danger" className="w-full" onClick={del}>Löschen</Button>}
      </form>
    </Sheet>
  )
}
