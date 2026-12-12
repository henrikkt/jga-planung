import { useState, type FormEvent } from 'react'
import { useLocation } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useEvent } from '../lib/event'
import { useUserId } from '../lib/session'
import { useRows } from '../lib/useRows'
import { fmtDate, todayLocal } from '../lib/format'
import { deleteError } from '../lib/db'
import type { Task } from '../lib/types'
import { TEMPLATES } from '../lib/templates'
import { ChallengeGrid } from '../Challenges'
import { Button, Card, Chip, Empty, ErrorText, Input, PageHeader, Select, Sheet } from '../ui'

const LISTS: { key: Task['list_type']; label: string }[] = [
  { key: 'todo', label: '✅ To-dos' },
  { key: 'packing', label: '🎒 Packliste' },
  { key: 'shopping', label: '🛒 Einkaufen' },
  { key: 'challenge', label: '🎯 Challenges' },
]

export default function TasksPage() {
  const { event, name } = useEvent()
  const userId = useUserId()
  const { rows: tasks, reload } = useRows<Task>('tasks', event.id, { column: 'created_at' })
  const location = useLocation()
  const [list, setList] = useState<Task['list_type']>((location.state as { list?: Task['list_type'] } | null)?.list ?? 'todo')
  const [onlyMine, setOnlyMine] = useState(false)
  const [editing, setEditing] = useState<Task | 'new' | null>(null)
  const [quick, setQuick] = useState('')

  const visible = tasks
    .filter((t) => t.list_type === list && (list === 'challenge' || !onlyMine || t.assignee === userId))
    .sort((a, b) => Number(a.done) - Number(b.done) || (a.due_date ?? '9999').localeCompare(b.due_date ?? '9999'))

  // Sofort anzeigen und Doppeltippen abfangen (sonst springt das Häkchen erst nach der
  // Antwort vom Server um, und ein zweiter Tipp macht es wieder rückgängig)
  const [pending, setPending] = useState<Record<string, boolean>>({})
  const unpend = (key: string) => setPending((p) => { const n = { ...p }; delete n[key]; return n })
  async function toggle(t: Task) {
    if (t.id in pending) return
    const done = !t.done
    setPending((p) => ({ ...p, [t.id]: done }))
    const { error } = await supabase.from('tasks').update({ done }).eq('id', t.id)
    if (error) alert(error.message)
    await reload()
    unpend(t.id)
  }
  async function addQuick(e: FormEvent) {
    e.preventDefault()
    const title = quick.trim()
    if (!title) return
    setQuick('')
    const { error } = await supabase.from('tasks').insert({ event_id: event.id, title, list_type: list, assignee: onlyMine && list !== 'challenge' ? userId : null })
    if (error) { setQuick(title); alert(error.message) }
    reload()
  }
  async function claim(t: Task) {
    const key = 'claim:' + t.id
    if (key in pending) return
    setPending((p) => ({ ...p, [key]: true }))
    const { error } = await supabase.from('tasks').update({ assignee: t.assignee === userId ? null : userId }).eq('id', t.id)
    if (error) alert(error.message)
    await reload()
    unpend(key)
  }

  const [templBusy, setTemplBusy] = useState(false)
  const existingTitles = new Set(tasks.filter((t) => t.list_type === list).map((t) => t.title.toLowerCase()))
  const missingTemplates = TEMPLATES[list].filter((t) => !existingTitles.has(t.toLowerCase()))
  async function insertTemplate() {
    const rows = missingTemplates.map((title) => ({ event_id: event.id, title, list_type: list }))
    if (!rows.length) { alert('Alle Vorschläge sind schon in der Liste.'); return }
    if (templBusy) return
    setTemplBusy(true)
    const { error } = await supabase.from('tasks').insert(rows)
    if (error) alert(error.message)
    await reload() // erst danach wieder freigeben, sonst landen die Vorschläge bei schnellem Tippen doppelt in der Liste
    setTemplBusy(false)
  }
  // Ausblenden, wenn schon alle Vorschläge in der Liste stehen
  const templateButton = missingTemplates.length === 0 ? null : (
    <button onClick={insertTemplate} disabled={templBusy} className="mt-3 w-full rounded-xl bg-white px-4 py-2.5 text-sm font-medium text-baby-800 ring-1 ring-baby-200 disabled:opacity-50">
      ✨ {missingTemplates.length} typische {list === 'todo' ? 'JGA-Aufgaben' : list === 'packing' ? 'Pack-Ideen' : list === 'shopping' ? 'Einkäufe' : 'Challenges'} einfügen
    </button>
  )

  const today = todayLocal()
  return (
    <div>
      <PageHeader title="Aufgaben" action={<Button onClick={() => setEditing('new')}>+ Neu</Button>} />
      <div className="-mx-4 mb-3 flex gap-2 overflow-x-auto px-4">
        {LISTS.map((l) => <Chip key={l.key} active={list === l.key} onClick={() => setList(l.key)}>{l.label}</Chip>)}
      </div>
      {list !== 'challenge' && (
      <label className="mb-3 flex items-center gap-2 text-sm text-gray-700">
        <input type="checkbox" checked={onlyMine} onChange={(e) => setOnlyMine(e.target.checked)} className="h-4 w-4 accent-baby-400" />
        Nur meine anzeigen
      </label>
      )}

      <form onSubmit={addQuick} className="mb-4 flex gap-2">
        <div className="min-w-0 flex-1">
          <Input value={quick} onChange={(e) => setQuick(e.target.value)} aria-label="Neuer Eintrag" placeholder={list === 'todo' ? 'Schnell hinzufügen …' : list === 'challenge' ? 'Neue Challenge …' : 'z. B. Sekt, Schärpe, Konfetti …'} />
        </div>
        <Button type="submit" className="shrink-0" aria-label="Hinzufügen">+</Button>
      </form>

      {list === 'challenge' ? (
        <>
          <ChallengeGrid tasks={visible} onChange={reload} />
          {templateButton}
        </>
      ) : visible.length === 0 ? <><Empty>Hier ist noch nichts.</Empty>{templateButton}</> : (
        <Card className="!p-0">
          <ul className="divide-y divide-baby-50">
            {visible.map((t) => (
              <li key={t.id} className="flex items-center gap-3 px-4 py-3">
                <input type="checkbox" checked={pending[t.id] ?? t.done} onChange={() => toggle(t)} className="h-6 w-6 shrink-0 accent-baby-400" aria-label={`${t.title} erledigt`} />
                <button className="min-w-0 flex-1 text-left" onClick={() => setEditing(t)}>
                  <div className={t.done ? 'text-gray-400 line-through' : 'font-medium'}>{t.title}</div>
                  <div className="text-xs text-gray-500">
                    {t.due_date && <span className={!t.done && t.due_date < today ? 'font-semibold text-red-600' : ''}>bis {fmtDate(t.due_date)} · </span>}
                    {t.assignee ? `👤 ${name(t.assignee)}` : 'noch niemand'}
                  </div>
                </button>
                {!t.done && (
                  <button onClick={() => claim(t)} className={`shrink-0 rounded-full px-2.5 py-1 text-xs ${t.assignee === userId ? 'bg-baby-100 text-baby-800' : 'bg-gray-100 text-gray-700'}`}>
                    {t.assignee === userId ? 'Abgeben' : list === 'todo' ? 'Übernehmen' : 'Bring ich'}
                  </button>
                )}
              </li>
            ))}
          </ul>
        </Card>
      )}
      {list !== 'challenge' && visible.length > 0 && visible.length < 4 && templateButton}
      {editing && <TaskForm task={editing === 'new' ? null : editing} listType={list} onClose={() => setEditing(null)} onSaved={reload} />}
    </div>
  )
}

function TaskForm({ task, listType, onClose, onSaved }: { task: Task | null; listType: Task['list_type']; onClose: () => void; onSaved: () => void }) {
  const { event, members, name } = useEvent()
  const [title, setTitle] = useState(task?.title ?? '')
  const [assignee, setAssignee] = useState(task?.assignee ?? '')
  const [due, setDue] = useState(task?.due_date ?? '')
  const [lt, setLt] = useState(task?.list_type ?? listType)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  async function save(e: FormEvent) {
    e.preventDefault()
    setError('')
    if (busy) return // Doppeltippen würde sonst zwei Einträge anlegen
    if (!title.trim()) { setError('Bitte eintragen, was zu tun ist.'); return }
    const row = { title: title.trim(), assignee: assignee || null, due_date: due || null, list_type: lt }
    setBusy(true)
    const { error } = task
      ? await supabase.from('tasks').update(row).eq('id', task.id)
      : await supabase.from('tasks').insert({ ...row, event_id: event.id })
    setBusy(false)
    if (error) { setError(error.message); return }
    onSaved(); onClose()
  }
  async function del() {
    if (!task || !confirm('Eintrag löschen?')) return
    const err = deleteError(await supabase.from('tasks').delete().eq('id', task.id).select('id'))
    if (err) { setError(err); return }
    onSaved(); onClose()
  }
  return (
    <Sheet open onClose={onClose} title={task ? 'Bearbeiten' : 'Neuer Eintrag'}>
      <form onSubmit={save} className="space-y-3">
        <Input label="Was?" value={title} onChange={(e) => setTitle(e.target.value)} required />
        <Select label="Liste" value={lt} onChange={(e) => setLt(e.target.value as Task['list_type'])}>
          {LISTS.map((l) => <option key={l.key} value={l.key}>{l.label}</option>)}
        </Select>
        <Select label="Wer?" value={assignee} onChange={(e) => setAssignee(e.target.value)}>
          <option value="">Noch niemand</option>
          {members.map((m) => <option key={m.user_id} value={m.user_id}>{name(m.user_id)}</option>)}
        </Select>
        <Input label="Bis wann? (optional)" type="date" value={due} onChange={(e) => setDue(e.target.value)} />
        <ErrorText>{error}</ErrorText>
        <Button type="submit" className="w-full" disabled={busy}>Speichern</Button>
        {task && <Button type="button" variant="danger" className="w-full" onClick={del}>Löschen</Button>}
      </form>
    </Sheet>
  )
}
