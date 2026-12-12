import { useState, type FormEvent } from 'react'
import { supabase } from './lib/supabase'
import { useEvent } from './lib/event'
import { useRows } from './lib/useRows'
import { deleteError } from './lib/db'
import { fmtDate } from './lib/format'
import type { Announcement } from './lib/types'
import { Button, Card, ErrorText, Input, Sheet, Textarea } from './ui'
import { Linkify } from './Linkify'

/** Infoboard: verbindliche Hinweise der Orga, angepinnte zuerst */
export function Announcements() {
  const { event, isOrganizer, name } = useEvent()
  const { rows, reload } = useRows<Announcement>('announcements', event.id, { column: 'created_at', ascending: false })
  const [editing, setEditing] = useState<Announcement | 'new' | null>(null)
  const [showAll, setShowAll] = useState(false)

  const sorted = [...rows].sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.created_at.localeCompare(a.created_at))
  const visible = showAll ? sorted : sorted.slice(0, 3)
  if (!rows.length && !isOrganizer) return null

  function share(a: Announcement) {
    const text = encodeURIComponent(`📌 ${a.title}${a.body ? '\n' + a.body : ''}\n\n${location.origin}${location.pathname}#/e/${event.id}`)
    window.open(`https://wa.me/?text=${text}`, '_blank')
  }

  return (
    <section>
      <div className="mb-2 flex items-center justify-between">
        <h2 className="font-semibold">📌 Infoboard</h2>
        {isOrganizer && <button onClick={() => setEditing('new')} className="text-sm font-medium text-baby-700">+ Hinweis</button>}
      </div>
      {rows.length === 0 ? (
        <Card className="border-2 border-dashed border-baby-200 !shadow-none text-sm text-gray-600">
          Hier stehen wichtige Infos für alle – z. B. „Anzahlung 50 € bis 1.5.“, Dresscode oder Treffpunkt. Nur die Orga kann Hinweise anlegen.
        </Card>
      ) : (
        <div className="space-y-2">
          {visible.map((a) => (
            <Card key={a.id} className={a.pinned ? 'bg-baby-50 ring-2 ring-baby-300' : ''}>
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="font-semibold">{a.pinned && '📌 '}{a.title}</div>
                  {a.body && <p className="mt-1 whitespace-pre-wrap text-sm text-gray-700"><Linkify text={a.body} /></p>}
                  <div className="mt-1 text-xs text-gray-500">{name(a.created_by)} · {fmtDate(a.updated_at, { day: '2-digit', month: '2-digit' })}</div>
                </div>
                {isOrganizer && <button onClick={() => setEditing(a)} className="shrink-0 px-1 text-gray-500" aria-label="Hinweis bearbeiten">✏️</button>}
              </div>
              <button onClick={() => share(a)} className="mt-2 text-sm text-green-700 underline">In WhatsApp teilen</button>
            </Card>
          ))}
          {sorted.length > 3 && (
            <button onClick={() => setShowAll((v) => !v)} className="w-full text-center text-sm text-baby-700">
              {showAll ? 'Weniger anzeigen' : `Alle ${sorted.length} Hinweise anzeigen`}
            </button>
          )}
        </div>
      )}
      {editing && <AnnouncementForm item={editing === 'new' ? null : editing} onClose={() => setEditing(null)} onSaved={reload} />}
    </section>
  )
}

function AnnouncementForm({ item, onClose, onSaved }: { item: Announcement | null; onClose: () => void; onSaved: () => void }) {
  const { event } = useEvent()
  const [title, setTitle] = useState(item?.title ?? '')
  const [body, setBody] = useState(item?.body ?? '')
  const [pinned, setPinned] = useState(item?.pinned ?? true)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function save(e: FormEvent) {
    e.preventDefault()
    if (!title.trim()) { setError('Bitte einen Titel eingeben.'); return }
    setBusy(true)
    const row = { title: title.trim(), body: body.trim() || null, pinned, updated_at: new Date().toISOString() }
    const { error } = item
      ? await supabase.from('announcements').update(row).eq('id', item.id)
      : await supabase.from('announcements').insert({ ...row, event_id: event.id })
    setBusy(false)
    if (error) { setError(error.message); return }
    onSaved(); onClose()
  }
  async function del() {
    if (!item || !confirm('Hinweis löschen?')) return
    const err = deleteError(await supabase.from('announcements').delete().eq('id', item.id).select('id'))
    if (err) { setError(err); return }
    onSaved(); onClose()
  }

  return (
    <Sheet open onClose={onClose} title={item ? 'Hinweis bearbeiten' : 'Neuer Hinweis'}>
      <form onSubmit={save} className="space-y-3">
        <Input label="Titel" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={200} required placeholder="z. B. Anzahlung bis 1. Mai" />
        <Textarea label="Text (optional)" value={body} onChange={(e) => setBody(e.target.value)} maxLength={4000} rows={5}
          placeholder="z. B. Bitte 50 € an Lisa überweisen (PayPal oder IBAN unter Kosten)." />
        <label className="flex items-center gap-3 rounded-xl bg-baby-50 p-3">
          <input type="checkbox" checked={pinned} onChange={(e) => setPinned(e.target.checked)} className="h-5 w-5 accent-baby-600" />
          <span>📌 Oben anpinnen</span>
        </label>
        <ErrorText>{error}</ErrorText>
        <Button type="submit" className="w-full" disabled={busy}>Speichern</Button>
        {item && <Button type="button" variant="danger" className="w-full" onClick={del}>Löschen</Button>}
      </form>
    </Sheet>
  )
}
