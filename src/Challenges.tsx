import { useState } from 'react'
import { supabase } from './lib/supabase'
import { useEvent } from './lib/event'
import { useUserId } from './lib/session'
import { deleteError } from './lib/db'
import { deleteImage, uploadImage, useImageUrl } from './lib/images'
import type { Task } from './lib/types'
import { Button, Empty, ErrorText, Sheet } from './ui'

/** Bingo-Raster: Challenges für den großen Tag, mit „geschafft von“ und Beweisfoto */
export function ChallengeGrid({ tasks, onChange }: { tasks: Task[]; onChange: () => void }) {
  const [activeId, setActiveId] = useState<string | null>(null)
  const sorted = [...tasks].sort((a, b) => a.created_at.localeCompare(b.created_at))
  // Immer den aktuellen Stand zeigen (z. B. wenn jemand anderes die Challenge gerade abhakt)
  const active = sorted.find((t) => t.id === activeId) ?? null
  const done = sorted.filter((t) => t.done).length

  if (!sorted.length) return <Empty>Noch keine Challenges. Denkt euch lustige Aufgaben für den Tag aus – oder nehmt unten die Vorschläge.</Empty>

  return (
    <div>
      <div className="mb-3">
        <div className="mb-1 flex justify-between text-sm">
          <span className="font-medium">{done === sorted.length ? '🏆 Alle geschafft!' : 'Geschafft'}</span>
          <span className="text-gray-600">{done} / {sorted.length}</span>
        </div>
        <div className="h-2 overflow-hidden rounded-full bg-baby-100">
          <div className="h-full bg-baby-500 transition-all" style={{ width: `${(done / sorted.length) * 100}%` }} />
        </div>
      </div>
      <div className="grid grid-cols-2 gap-2">
        {sorted.map((t) => <ChallengeTile key={t.id} task={t} onOpen={() => setActiveId(t.id)} />)}
      </div>
      {active && <ChallengeSheet key={active.id} task={active} onClose={() => setActiveId(null)} onChange={onChange} />}
    </div>
  )
}

function ChallengeTile({ task, onOpen }: { task: Task; onOpen: () => void }) {
  const { name } = useEvent()
  const img = useImageUrl(task.image_path)
  return (
    <button onClick={onOpen} className={`relative flex min-h-28 flex-col justify-between overflow-hidden rounded-2xl p-3 text-left text-sm shadow-sm ring-1 ${task.done ? 'bg-green-50 ring-green-300' : 'bg-white ring-baby-100'}`}>
      {img && <img src={img} alt="" className="absolute inset-0 h-full w-full object-cover opacity-30" />}
      <span className={`relative font-medium ${task.done ? 'text-green-900' : 'text-gray-800'}`}>{task.title}</span>
      <span className="relative mt-2 text-xs text-gray-600">{task.done ? `✅ ${task.done_by ? name(task.done_by) : 'geschafft'}` : '⬜ offen'}{task.image_path ? ' · 📷' : ''}</span>
    </button>
  )
}

function ChallengeSheet({ task, onClose, onChange }: { task: Task; onClose: () => void; onChange: () => void }) {
  const { event, members, name, isOrganizer } = useEvent()
  const userId = useUserId()
  const img = useImageUrl(task.image_path)
  const [who, setWho] = useState(task.done_by ?? userId)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function update(row: Partial<Task>) {
    const { error } = await supabase.from('tasks').update(row).eq('id', task.id)
    if (error) throw new Error(error.message)
  }
  async function markDone(file?: File) {
    setBusy(true); setError('')
    try {
      let image_path = task.image_path
      if (file) image_path = await uploadImage(event.id, file)
      try {
        await update({ done: true, done_by: who, image_path })
      } catch (e) {
        if (file && image_path) await deleteImage(image_path) // neues Foto nicht verwaist liegen lassen
        throw e
      }
      // altes Foto erst löschen, wenn das neue sicher gespeichert ist
      if (file && task.image_path && task.image_path !== image_path) await deleteImage(task.image_path)
      onChange(); onClose()
    } catch (e) {
      setError((e as Error).message)
    } finally { setBusy(false) }
  }
  async function undo() {
    setBusy(true)
    try {
      await update({ done: false, done_by: null, image_path: null })
      if (task.image_path) await deleteImage(task.image_path)
      onChange(); onClose()
    } catch (e) { setError((e as Error).message) } finally { setBusy(false) }
  }
  async function del() {
    if (!confirm('Challenge löschen?')) return
    const err = deleteError(await supabase.from('tasks').delete().eq('id', task.id).select('id'))
    if (err) { setError(err); return }
    if (task.image_path) await deleteImage(task.image_path)
    onChange(); onClose()
  }

  return (
    <Sheet open onClose={onClose} title={task.title}>
      {img && <img src={img} alt="Beweisfoto" className="mb-3 max-h-80 w-full rounded-xl object-cover" />}
      <div className="space-y-3">
        {task.done && <p className="rounded-xl bg-green-50 p-3 text-green-900">✅ Geschafft{task.done_by ? ` von ${name(task.done_by)}` : ''}!</p>}
        <label className="block">
          <span className="mb-1 block text-sm font-medium text-gray-700">Wer hat's geschafft?</span>
          <select value={who} onChange={(e) => setWho(e.target.value)} className="w-full rounded-xl border border-baby-200 bg-white px-3 py-2.5 text-base">
            {members.map((m) => <option key={m.user_id} value={m.user_id}>{name(m.user_id)}</option>)}
          </select>
        </label>
        <label className={`flex cursor-pointer items-center justify-center gap-2 rounded-xl bg-baby-400 px-4 py-3 font-semibold text-baby-900 ${busy ? 'opacity-50' : ''}`}>
          📷 {task.image_path ? 'Neues Beweisfoto' : 'Geschafft – mit Beweisfoto'}
          <input type="file" accept="image/*" className="hidden" disabled={busy} onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) markDone(f) }} />
        </label>
        {!task.done && <Button variant="secondary" className="w-full" disabled={busy} onClick={() => markDone()}>✅ Geschafft (ohne Foto)</Button>}
        {task.done && <Button variant="ghost" className="w-full" disabled={busy} onClick={undo}>Doch nicht geschafft</Button>}
        {busy && <p className="text-center text-sm text-gray-500">Speichert …</p>}
        <ErrorText>{error}</ErrorText>
        {(task.created_by === userId || isOrganizer) && <Button variant="danger" className="w-full" onClick={del}>Challenge löschen</Button>}
      </div>
    </Sheet>
  )
}
