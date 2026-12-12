import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useEvent } from '../lib/event'
import { useUserId } from '../lib/session'
import { useRows } from '../lib/useRows'
import { euro, parseEuro } from '../lib/format'
import { CATEGORY_LABEL, STATUS_LABEL, type Idea, type IdeaCategory, type IdeaReaction, type IdeaStatus } from '../lib/types'
import { Button, Card, Chip, Empty, ErrorText, Input, PageHeader, Select, Sheet, Textarea } from '../ui'

export default function IdeasPage() {
  const { event, isOrganizer, name } = useEvent()
  const userId = useUserId()
  const navigate = useNavigate()
  const { rows: ideas, reload } = useRows<Idea>('ideas', event.id, { column: 'created_at', ascending: false })
  const { rows: reactions, reload: reloadReactions } = useRows<IdeaReaction>('idea_reactions', event.id)
  const [filter, setFilter] = useState<IdeaCategory | 'all'>('all')
  const [showRejected, setShowRejected] = useState(false)
  const [editing, setEditing] = useState<Idea | 'new' | null>(null)
  const [selected, setSelected] = useState<string[]>([])

  const score = (id: string) => reactions.filter((r) => r.idea_id === id).reduce((s, r) => s + r.value, 0)
  const list = ideas
    .filter((i) => filter === 'all' || i.category === filter)
    .filter((i) => showRejected || i.status !== 'rejected')
    .sort((a, b) => statusRank(a.status) - statusRank(b.status) || score(b.id) - score(a.id))

  async function react(idea: Idea, value: 1 | -1) {
    const mine = reactions.find((r) => r.idea_id === idea.id && r.user_id === userId)
    if (mine?.value === value) {
      await supabase.from('idea_reactions').delete().eq('idea_id', idea.id).eq('user_id', userId)
    } else {
      await supabase.from('idea_reactions').upsert({ idea_id: idea.id, event_id: event.id, user_id: userId, value })
    }
    reloadReactions()
  }

  async function setStatus(idea: Idea, status: IdeaStatus) {
    await supabase.from('ideas').update({ status }).eq('id', idea.id)
    reload()
  }

  async function makePoll() {
    const chosen = ideas.filter((i) => selected.includes(i.id))
    const { data: poll, error } = await supabase.from('polls')
      .insert({ event_id: event.id, title: 'Welche Idee nehmen wir?', kind: 'multi' }).select().single()
    if (error || !poll) { alert(error?.message); return }
    await supabase.from('poll_options').insert(chosen.map((i, n) => ({ poll_id: poll.id, event_id: event.id, label: i.title, sort: n })))
    navigate('../umfragen')
  }

  return (
    <div>
      <PageHeader title="Ideen" action={<Button onClick={() => setEditing('new')}>+ Idee</Button>} />
      <div className="-mx-4 mb-4 flex gap-2 overflow-x-auto px-4 pb-1">
        <Chip active={filter === 'all'} onClick={() => setFilter('all')}>Alle</Chip>
        {(Object.keys(CATEGORY_LABEL) as IdeaCategory[]).map((c) => (
          <Chip key={c} active={filter === c} onClick={() => setFilter(c)}>{CATEGORY_LABEL[c]}</Chip>
        ))}
      </div>

      {list.length === 0 ? <Empty>Noch keine Ideen. Sammelt alles – Aktivitäten, Locations, Mottos …</Empty> : (
        <div className="space-y-3">
          {list.map((idea) => {
            const mine = reactions.find((r) => r.idea_id === idea.id && r.user_id === userId)?.value
            const ups = reactions.filter((r) => r.idea_id === idea.id && r.value === 1).length
            const downs = reactions.filter((r) => r.idea_id === idea.id && r.value === -1).length
            const canEdit = idea.created_by === userId || isOrganizer
            return (
              <Card key={idea.id} className={idea.status === 'rejected' ? 'opacity-60' : idea.status === 'booked' ? 'ring-2 ring-green-400' : ''}>
                <div className="flex items-start gap-3">
                  <input type="checkbox" className="mt-1.5 h-4 w-4 accent-baby-400" aria-label="Für Umfrage auswählen"
                    checked={selected.includes(idea.id)}
                    onChange={(e) => setSelected((s) => e.target.checked ? [...s, idea.id] : s.filter((x) => x !== idea.id))} />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-x-2 text-xs text-gray-500">
                      <span>{CATEGORY_LABEL[idea.category]}</span>
                      <span>· von {name(idea.created_by)}</span>
                    </div>
                    <div className="text-lg font-semibold">{idea.title}</div>
                    {idea.description && <p className="whitespace-pre-wrap text-sm text-gray-700">{idea.description}</p>}
                    <div className="mt-1 flex flex-wrap gap-x-3 text-sm">
                      {idea.cost_cents != null && <span className="text-gray-700">💶 {euro(idea.cost_cents)} {idea.cost_type === 'per_person' ? 'p. P.' : 'gesamt'}</span>}
                      {idea.url && <a href={idea.url} target="_blank" rel="noreferrer" className="truncate text-baby-700 underline">Link öffnen</a>}
                    </div>
                    <div className="mt-3 flex flex-wrap items-center gap-2">
                      <button onClick={() => react(idea, 1)} className={`rounded-full px-3 py-1 text-sm ${mine === 1 ? 'bg-green-100 text-green-800 ring-1 ring-green-400' : 'bg-gray-100'}`}>👍 {ups}</button>
                      <button onClick={() => react(idea, -1)} className={`rounded-full px-3 py-1 text-sm ${mine === -1 ? 'bg-red-100 text-red-800 ring-1 ring-red-300' : 'bg-gray-100'}`}>👎 {downs}</button>
                      <select value={idea.status} onChange={(e) => setStatus(idea, e.target.value as IdeaStatus)}
                        className="ml-auto rounded-full bg-baby-50 px-2 py-1 text-sm text-baby-800">
                        {(Object.keys(STATUS_LABEL) as IdeaStatus[]).map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}
                      </select>
                      {canEdit && <button onClick={() => setEditing(idea)} className="px-1 text-sm text-gray-500" aria-label="Bearbeiten">✏️</button>}
                    </div>
                  </div>
                </div>
              </Card>
            )
          })}
        </div>
      )}

      <label className="mt-4 flex items-center gap-2 text-sm text-gray-600">
        <input type="checkbox" checked={showRejected} onChange={(e) => setShowRejected(e.target.checked)} className="accent-baby-400" />
        Verworfene Ideen anzeigen
      </label>

      {selected.length >= 2 && (
        <div className="fixed inset-x-0 bottom-20 z-30 mx-auto max-w-lg px-4">
          <Button className="w-full shadow-lg" onClick={makePoll}>🗳️ Umfrage aus {selected.length} Ideen starten</Button>
        </div>
      )}

      {editing && <IdeaForm idea={editing === 'new' ? null : editing} onClose={() => setEditing(null)} onSaved={reload} />}
    </div>
  )
}

function statusRank(s: IdeaStatus) {
  return { booked: 0, shortlist: 1, open: 2, rejected: 3 }[s]
}

function IdeaForm({ idea, onClose, onSaved }: { idea: Idea | null; onClose: () => void; onSaved: () => void }) {
  const { event } = useEvent()
  const [title, setTitle] = useState(idea?.title ?? '')
  const [category, setCategory] = useState<IdeaCategory>(idea?.category ?? 'activity')
  const [description, setDescription] = useState(idea?.description ?? '')
  const [url, setUrl] = useState(idea?.url ?? '')
  const [cost, setCost] = useState(idea?.cost_cents != null ? String(idea.cost_cents / 100).replace('.', ',') : '')
  const [costType, setCostType] = useState(idea?.cost_type ?? 'per_person')
  const [error, setError] = useState('')

  async function save(e: FormEvent) {
    e.preventDefault()
    const cost_cents = cost.trim() ? parseEuro(cost) : null
    if (cost.trim() && cost_cents === null) { setError('Bitte einen gültigen Betrag eingeben.'); return }
    let link = url.trim()
    if (link && !/^https?:\/\//i.test(link)) link = 'https://' + link
    const row = { title: title.trim(), category, description: description.trim() || null, url: link || null, cost_cents, cost_type: costType }
    const { error } = idea
      ? await supabase.from('ideas').update(row).eq('id', idea.id)
      : await supabase.from('ideas').insert({ ...row, event_id: event.id })
    if (error) { setError(error.message); return }
    onSaved(); onClose()
  }

  async function del() {
    if (!idea || !confirm('Idee löschen?')) return
    await supabase.from('ideas').delete().eq('id', idea.id)
    onSaved(); onClose()
  }

  return (
    <Sheet open onClose={onClose} title={idea ? 'Idee bearbeiten' : 'Neue Idee'}>
      <form onSubmit={save} className="space-y-3">
        <Input label="Titel" value={title} onChange={(e) => setTitle(e.target.value)} required placeholder="z. B. Cocktailkurs" />
        <Select label="Kategorie" value={category} onChange={(e) => setCategory(e.target.value as IdeaCategory)}>
          {(Object.keys(CATEGORY_LABEL) as IdeaCategory[]).map((c) => <option key={c} value={c}>{CATEGORY_LABEL[c]}</option>)}
        </Select>
        <Textarea label="Beschreibung" value={description} onChange={(e) => setDescription(e.target.value)} />
        <Input label="Link" type="url" inputMode="url" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://…" />
        <div className="grid grid-cols-2 gap-3">
          <Input label="Kosten (€)" inputMode="decimal" value={cost} onChange={(e) => setCost(e.target.value)} placeholder="z. B. 35" />
          <Select label="Pro" value={costType} onChange={(e) => setCostType(e.target.value as 'per_person' | 'total')}>
            <option value="per_person">pro Person</option>
            <option value="total">gesamt</option>
          </Select>
        </div>
        <ErrorText>{error}</ErrorText>
        <Button type="submit" className="w-full">Speichern</Button>
        {idea && <Button type="button" variant="danger" className="w-full" onClick={del}>Löschen</Button>}
      </form>
    </Sheet>
  )
}
