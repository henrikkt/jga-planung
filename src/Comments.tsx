import { useState, type FormEvent } from 'react'
import { supabase } from './lib/supabase'
import { useEvent } from './lib/event'
import { useUserId } from './lib/session'
import type { Comment } from './lib/types'
import { deleteError } from './lib/db'
import { Linkify } from './Linkify'

function ago(iso: string) {
  const min = Math.round((Date.now() - new Date(iso).getTime()) / 60000)
  if (min < 1) return 'gerade eben'
  if (min < 60) return `vor ${min} Min.`
  const h = Math.round(min / 60)
  if (h < 24) return `vor ${h} Std.`
  return new Date(iso).toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit' })
}

/** Aufklappbare Kommentare zu einer Idee, Umfrage oder einem Programmpunkt */
export function Comments({ targetType, targetId, comments, onChange }: {
  targetType: Comment['target_type']; targetId: string; comments: Comment[]; onChange: () => void
}) {
  const { event, isOrganizer, name } = useEvent()
  const userId = useUserId()
  const [open, setOpen] = useState(false)
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const list = comments.filter((c) => c.target_type === targetType && c.target_id === targetId)
    .sort((a, b) => a.created_at.localeCompare(b.created_at))

  async function send(e: FormEvent) {
    e.preventDefault()
    if (!text.trim()) return
    setBusy(true)
    const { error } = await supabase.from('comments').insert({ event_id: event.id, target_type: targetType, target_id: targetId, body: text.trim() })
    setBusy(false)
    if (error) { alert(error.message); return }
    setText('')
    onChange()
  }
  async function del(c: Comment) {
    if (!confirm('Kommentar löschen?')) return
    const err = deleteError(await supabase.from('comments').delete().eq('id', c.id).select('id'))
    if (err) alert(err)
    onChange()
  }

  return (
    <div className="mt-2" onClick={(e) => e.stopPropagation()}>
      <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} className="text-sm text-baby-700">
        💬 {list.length === 0 ? 'Kommentieren' : `${list.length} ${list.length === 1 ? 'Kommentar' : 'Kommentare'}`} {open ? '▴' : '▾'}
      </button>
      {open && (
        <div className="mt-2 space-y-2 rounded-xl bg-baby-50 p-2">
          {list.map((c) => (
            <div key={c.id} className="rounded-lg bg-white px-3 py-2 text-sm">
              <div className="flex items-baseline justify-between gap-2 text-xs text-gray-500">
                <span><b className="text-gray-700">{name(c.created_by)}</b> · {ago(c.created_at)}</span>
                {(c.created_by === userId || isOrganizer) && <button type="button" onClick={() => del(c)} className="px-1 text-gray-400" aria-label="Kommentar löschen">✕</button>}
              </div>
              <p className="whitespace-pre-wrap text-gray-800"><Linkify text={c.body} /></p>
            </div>
          ))}
          <form onSubmit={send} className="flex gap-2">
            <input value={text} onChange={(e) => setText(e.target.value)} placeholder="Schreib was …" maxLength={2000} aria-label="Kommentar"
              className="min-w-0 flex-1 rounded-xl border border-baby-200 bg-white px-3 py-2 text-base outline-none focus:border-baby-500" />
            <button type="submit" disabled={busy || !text.trim()} className="shrink-0 rounded-xl bg-baby-400 px-3 font-semibold text-baby-900 disabled:opacity-50">Senden</button>
          </form>
        </div>
      )}
    </div>
  )
}
