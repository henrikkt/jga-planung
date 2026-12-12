import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useEvent } from '../lib/event'
import { useUserId } from '../lib/session'
import { useRows } from '../lib/useRows'
import { euro, parseEuro } from '../lib/format'
import { CATEGORY_LABEL, STATUS_LABEL, type Comment, type Idea, type IdeaCategory, type IdeaReaction, type IdeaStatus } from '../lib/types'
import { deleteImage, uploadImage, useImageUrl } from '../lib/images'
import { Comments } from '../Comments'
import { deleteError } from '../lib/db'
import { Button, Card, Chip, Empty, ErrorText, Input, PageHeader, Select, Sheet, Textarea } from '../ui'
import { Linkify } from '../Linkify'

export default function IdeasPage() {
  const { event, isOrganizer, name } = useEvent()
  const userId = useUserId()
  const navigate = useNavigate()
  const { rows: ideas, reload } = useRows<Idea>('ideas', event.id, { column: 'created_at', ascending: false })
  const { rows: reactions, reload: reloadReactions } = useRows<IdeaReaction>('idea_reactions', event.id)
  const { rows: comments, reload: reloadComments } = useRows<Comment>('comments', event.id)
  const [photo, setPhoto] = useState<string | null>(null)
  const [filter, setFilter] = useState<IdeaCategory | 'all'>('all')
  const [showRejected, setShowRejected] = useState(false)
  const [editing, setEditing] = useState<Idea | 'new' | null>(null)
  const [selected, setSelected] = useState<string[]>([])
  const [busy, setBusy] = useState(false)

  const score = (id: string) => reactions.filter((r) => r.idea_id === id).reduce((s, r) => s + r.value, 0)
  const list = ideas
    .filter((i) => filter === 'all' || i.category === filter)
    .filter((i) => showRejected || i.status !== 'rejected')
    .sort((a, b) => statusRank(a.status) - statusRank(b.status) || score(b.id) - score(a.id))

  async function react(idea: Idea, value: 1 | -1) {
    const mine = reactions.find((r) => r.idea_id === idea.id && r.user_id === userId)
    const { error } = mine?.value === value
      ? await supabase.from('idea_reactions').delete().eq('idea_id', idea.id).eq('user_id', userId)
      : await supabase.from('idea_reactions').upsert({ idea_id: idea.id, event_id: event.id, user_id: userId, value })
    if (error) alert(error.message)
    reloadReactions()
  }

  const [booked, setBooked] = useState<Idea | null>(null)
  async function setStatus(idea: Idea, status: IdeaStatus) {
    const { error } = await supabase.from('ideas').update({ status }).eq('id', idea.id)
    if (error) { alert(error.message); return }
    reload()
    if (status === 'booked' && idea.status !== 'booked') setBooked(idea)
  }

  async function makePoll() {
    if (busy) return
    const chosen = ideas.filter((i) => selected.includes(i.id))
    if (chosen.length < 2) return
    setBusy(true)
    const { data: poll, error } = await supabase.from('polls')
      .insert({ event_id: event.id, title: 'Welche Idee nehmen wir?', kind: 'multi' }).select().single()
    if (error || !poll) { setBusy(false); alert(error?.message ?? 'Umfrage konnte nicht angelegt werden.'); return }
    const { error: e2 } = await supabase.from('poll_options').insert(chosen.map((i, n) => ({ poll_id: poll.id, event_id: event.id, label: i.title, sort: n })))
    if (e2) {
      // keine leere Umfrage ohne Antworten zurücklassen
      await supabase.from('polls').delete().eq('id', poll.id)
      setBusy(false); alert(e2.message); return
    }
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
                {idea.image_path && <IdeaImage path={idea.image_path} onOpen={setPhoto} />}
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
                    {idea.description && <p className="whitespace-pre-wrap text-sm text-gray-700"><Linkify text={idea.description} /></p>}
                    <div className="mt-1 flex flex-wrap gap-x-3 text-sm">
                      {idea.cost_cents != null && <span className="text-gray-700">💶 {euro(idea.cost_cents)} {idea.cost_type === 'per_person' ? 'p. P.' : 'gesamt'}</span>}
                      {idea.url && /^https?:\/\//i.test(idea.url) && <a href={idea.url} target="_blank" rel="noreferrer" className="truncate text-baby-700 underline">Link öffnen</a>}
                    </div>
                    <div className="mt-3 flex flex-wrap items-center gap-2">
                      <button onClick={() => react(idea, 1)} aria-label={`Dafür (${ups})`} aria-pressed={mine === 1} className={`rounded-full px-3 py-1 text-sm ${mine === 1 ? 'bg-green-100 text-green-800 ring-1 ring-green-400' : 'bg-gray-100'}`}>👍 {ups}</button>
                      <button onClick={() => react(idea, -1)} aria-label={`Dagegen (${downs})`} aria-pressed={mine === -1} className={`rounded-full px-3 py-1 text-sm ${mine === -1 ? 'bg-red-100 text-red-800 ring-1 ring-red-300' : 'bg-gray-100'}`}>👎 {downs}</button>
                      <select value={idea.status} onChange={(e) => setStatus(idea, e.target.value as IdeaStatus)}
                        aria-label="Status" className="ml-auto rounded-full bg-baby-50 px-2 py-1 text-base text-baby-800">
                        {(Object.keys(STATUS_LABEL) as IdeaStatus[]).map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}
                      </select>
                      {canEdit && <button onClick={() => setEditing(idea)} className="px-1 text-sm text-gray-500" aria-label="Bearbeiten">✏️</button>}
                    </div>
                    <Comments targetType="idea" targetId={idea.id} comments={comments} onChange={reloadComments} />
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

      {/* Platz lassen, damit der schwebende Knopf nichts verdeckt */}
      {selected.length >= 2 && <div className="h-16" aria-hidden />}
      {selected.length >= 2 && (
        <div className="fixed inset-x-0 bottom-[calc(5rem+env(safe-area-inset-bottom))] z-30 mx-auto max-w-lg px-4">
          <Button className="w-full shadow-lg" onClick={makePoll} disabled={busy}>🗳️ Umfrage aus {selected.length} Ideen starten</Button>
        </div>
      )}

      {photo && (
        <div role="dialog" aria-modal="true" aria-label="Foto – tippen zum Schließen" className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 p-2" onClick={() => setPhoto(null)}>
          <img src={photo} alt="" className="max-h-full max-w-full rounded-lg" />
        </div>
      )}

      {booked && <BookedSheet idea={booked} onClose={() => setBooked(null)} />}

      {editing && <IdeaForm idea={editing === 'new' ? null : editing} onClose={() => setEditing(null)} onSaved={reload} />}
    </div>
  )
}

function IdeaImage({ path, onOpen }: { path: string; onOpen: (url: string) => void }) {
  const url = useImageUrl(path)
  if (!url) return <div className="-mx-4 -mt-4 mb-3 h-44 animate-pulse rounded-t-2xl bg-baby-100" />
  return (
    <button type="button" onClick={() => onOpen(url)} aria-label="Foto groß anzeigen" className="-mx-4 -mt-4 mb-3 block w-[calc(100%+2rem)]">
      <img src={url} alt="" loading="lazy" className="h-44 w-full rounded-t-2xl object-cover" />
    </button>
  )
}

/** Nach „Gebucht“: direkt in Ablauf und Kosten übernehmen, ohne doppelt zu tippen */
function BookedSheet({ idea, onClose }: { idea: Idea; onClose: () => void }) {
  const { members } = useEvent()
  const navigate = useNavigate()
  const people = members.filter((m) => m.rsvp === 'yes').length || members.filter((m) => m.rsvp !== 'no').length || 1
  const total = idea.cost_cents == null ? null : idea.cost_type === 'per_person' ? idea.cost_cents * people : idea.cost_cents
  const notes = [idea.description, idea.url].filter(Boolean).join('\n')
  return (
    <Sheet open onClose={onClose} title="Gebucht! 🎉">
      <p className="mb-4 text-gray-700">„{idea.title}“ ist gebucht. Gleich weiter eintragen?</p>
      <div className="space-y-2">
        <Button className="w-full" onClick={() => navigate('../ablauf', { state: { prefill: { title: idea.title, notes } } })}>📅 In den Ablauf übernehmen</Button>
        <Button variant="secondary" className="w-full" onClick={() => navigate('../kosten', { state: { prefill: { title: idea.title, amount_cents: total } } })}>
          💶 Als Ausgabe eintragen{total != null ? ` (${euro(total)})` : ''}
        </Button>
        {idea.cost_type === 'per_person' && total != null && <p className="text-xs text-gray-500">{euro(idea.cost_cents!)} × {people} Personen – kannst du im nächsten Schritt noch anpassen.</p>}
        <Button variant="ghost" className="w-full" onClick={onClose}>Später</Button>
      </div>
    </Sheet>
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
  const [file, setFile] = useState<File | null>(null)
  const [removeImage, setRemoveImage] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const currentUrl = useImageUrl(removeImage ? null : idea?.image_path)
  const fileUrl = useMemo(() => (file ? URL.createObjectURL(file) : null), [file])
  useEffect(() => () => { if (fileUrl) URL.revokeObjectURL(fileUrl) }, [fileUrl])
  const previewUrl = fileUrl ?? currentUrl

  async function save(e: FormEvent) {
    e.preventDefault()
    setError('')
    if (!title.trim()) { setError('Bitte einen Titel eingeben.'); return }
    const cost_cents = cost.trim() ? parseEuro(cost) : null
    if (cost.trim() && cost_cents === null) { setError('Bitte einen gültigen Betrag eingeben.'); return }
    let link = url.trim()
    if (link && !/^https?:\/\//i.test(link)) link = 'https://' + link
    setBusy(true)
    let image_path = removeImage ? null : idea?.image_path ?? null
    let uploaded: string | null = null
    try {
      if (file) image_path = uploaded = await uploadImage(event.id, file)
    } catch (err) {
      setError('Foto-Upload fehlgeschlagen: ' + (err as Error).message); setBusy(false); return
    }
    const row = { title: title.trim(), category, description: description.trim() || null, url: link || null, cost_cents, cost_type: costType, image_path }
    const { data, error } = idea
      ? await supabase.from('ideas').update(row).eq('id', idea.id).select('id')
      : await supabase.from('ideas').insert({ ...row, event_id: event.id }).select('id')
    setBusy(false)
    if (error || !data?.length) {
      if (uploaded) await deleteImage(uploaded) // hochgeladenes Foto nicht verwaist liegen lassen
      setError(error?.message ?? 'Speichern hat nicht geklappt. Bitte nochmal versuchen.')
      return
    }
    if (idea?.image_path && idea.image_path !== image_path) await deleteImage(idea.image_path)
    onSaved(); onClose()
  }

  async function del() {
    if (!idea || !confirm('Idee löschen?')) return
    const err = deleteError(await supabase.from('ideas').delete().eq('id', idea.id).select('id'))
    if (err) { setError(err); return }
    if (idea.image_path) await deleteImage(idea.image_path)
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
        <div>
          <span className="mb-1 block text-sm font-medium text-gray-700">Foto (optional)</span>
          {previewUrl ? (
            <div className="relative">
              <img src={previewUrl} alt="" className="h-40 w-full rounded-xl object-cover" />
              <button type="button" onClick={() => { setFile(null); setRemoveImage(true) }}
                className="absolute right-2 top-2 rounded-full bg-black/60 px-2.5 py-1 text-sm text-white">Entfernen</button>
            </div>
          ) : (
            <label className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border-2 border-dashed border-baby-200 py-5 text-baby-700">
              📷 Foto hinzufügen
              <input type="file" accept="image/*" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) { setFile(f); setRemoveImage(false) } }} />
            </label>
          )}
        </div>
        <Input label="Link" type="text" inputMode="url" autoCapitalize="none" autoCorrect="off" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://…" />
        <div className="grid grid-cols-2 gap-3">
          <Input label="Kosten (€)" inputMode="decimal" value={cost} onChange={(e) => setCost(e.target.value)} placeholder="z. B. 35" />
          <Select label="Pro" value={costType} onChange={(e) => setCostType(e.target.value as 'per_person' | 'total')}>
            <option value="per_person">pro Person</option>
            <option value="total">gesamt</option>
          </Select>
        </div>
        <ErrorText>{error}</ErrorText>
        <Button type="submit" className="w-full" disabled={busy}>{busy ? 'Speichert …' : 'Speichern'}</Button>
        {idea && <Button type="button" variant="danger" className="w-full" onClick={del}>Löschen</Button>}
      </form>
    </Sheet>
  )
}
