import { useState, type FormEvent } from 'react'
import { supabase } from '../lib/supabase'
import { useEvent } from '../lib/event'
import { useUserId } from '../lib/session'
import { useRows } from '../lib/useRows'
import { fmtDate, todayLocal } from '../lib/format'
import { deleteError } from '../lib/db'
import type { Task } from '../lib/types'
import { Button, Card, Chip, Empty, ErrorText, Input, PageHeader, Select, Sheet } from '../ui'

const LISTS: { key: Task['list_type']; label: string }[] = [
  { key: 'todo', label: '✅ To-dos' },
  { key: 'packing', label: '🎒 Packliste' },
  { key: 'shopping', label: '🛒 Einkaufen' },
]

export default function TasksPage() {
  const { event, name } = useEvent()
  const userId = useUserId()
  const { rows: tasks, reload } = useRows<Task>('tasks', event.id, { column: 'created_at' })
  const [list, setList] = useState<Task['list_type']>('todo')
  const [onlyMine, setOnlyMine] = useState(false)
  const [editing, setEditing] = useState<Task | 'new' | null>(null)
  const [quick, setQuick] = useState('')

  const visible = tasks
    .filter((t) => t.list_type === list && (!onlyMine || t.assignee === userId))
    .sort((a, b) => Number(a.done) - Number(b.done) || (a.due_date ?? '9999').localeCompare(b.due_date ?? '9999'))

  async function toggle(t: Task) {
    const { error } = await supabase.from('tasks').update({ done: !t.done }).eq('id', t.id)
    if (error) alert(error.message)
    reload()
  }
  async function addQuick(e: FormEvent) {
    e.preventDefault()
    const title = quick.trim()
    if (!title) return
    setQuick('')
    const { error } = await supabase.from('tasks').insert({ event_id: event.id, title, list_type: list, assignee: onlyMine ? userId : null })
    if (error) { setQuick(title); alert(error.message) }
    reload()
  }
  async function claim(t: Task) {
    const { error } = await supabase.from('tasks').update({ assignee: t.assignee === userId ? null : userId }).eq('id', t.id)
    if (error) alert(error.message)
    reload()
  }

  const today = todayLocal()
  return (
    <div>
      <PageHeader title="Aufgaben" action={<Button onClick={() => setEditing('new')}>+ Neu</Button>} />
      <div className="-mx-4 mb-3 flex gap-2 overflow-x-auto px-4">
        {LISTS.map((l) => <Chip key={l.key} active={list === l.key} onClick={() => setList(l.key)}>{l.label}</Chip>)}
      </div>
      <label className="mb-3 flex items-center gap-2 text-sm text-gray-700">
        <input type="checkbox" checked={onlyMine} onChange={(e) => setOnlyMine(e.target.checked)} className="h-4 w-4 accent-baby-400" />
        Nur meine anzeigen
      </label>

      <form onSubmit={addQuick} className="mb-4 flex gap-2">
        <Input value={quick} onChange={(e) => setQuick(e.target.value)} placeholder={list === 'todo' ? 'Schnell hinzufügen …' : 'z. B. Sekt, Schärpe, Konfetti …'} />
        <Button type="submit" className="shrink-0" aria-label="Hinzufügen">+</Button>
      </form>

      {visible.length === 0 ? <Empty>Hier ist noch nichts.</Empty> : (
        <Card className="!p-0">
          <ul className="divide-y divide-baby-50">
            {visible.map((t) => (
              <li key={t.id} className="flex items-center gap-3 px-4 py-3">
                <input type="checkbox" checked={t.done} onChange={() => toggle(t)} className="h-6 w-6 shrink-0 accent-baby-400" aria-label={`${t.title} erledigt`} />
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
  async function save(e: FormEvent) {
    e.preventDefault()
    setError('')
    if (!title.trim()) { setError('Bitte eintragen, was zu tun ist.'); return }
    const row = { title: title.trim(), assignee: assignee || null, due_date: due || null, list_type: lt }
    const { error } = task
      ? await supabase.from('tasks').update(row).eq('id', task.id)
      : await supabase.from('tasks').insert({ ...row, event_id: event.id })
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
        <Button type="submit" className="w-full">Speichern</Button>
        {task && <Button type="button" variant="danger" className="w-full" onClick={del}>Löschen</Button>}
      </form>
    </Sheet>
  )
}
