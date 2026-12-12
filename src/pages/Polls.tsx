import { useState, type FormEvent } from 'react'
import { supabase } from '../lib/supabase'
import { useEvent } from '../lib/event'
import { useUserId } from '../lib/session'
import { useRows } from '../lib/useRows'
import { fmtDate, fmtWeekday, fromLocalInput } from '../lib/format'
import type { Poll, PollOption, PollVote } from '../lib/types'
import { Button, Card, Empty, ErrorText, Input, PageHeader, Select, Sheet, Textarea } from '../ui'

type Answer = PollVote['answer']

export default function PollsPage() {
  const { event } = useEvent()
  const { rows: polls, reload: reloadPolls } = useRows<Poll>('polls', event.id, { column: 'created_at', ascending: false })
  const { rows: options, reload: reloadOptions } = useRows<PollOption>('poll_options', event.id, { column: 'sort' })
  const { rows: votes, reload: reloadVotes } = useRows<PollVote>('poll_votes', event.id)
  const [creating, setCreating] = useState(false)

  const isOpen = (p: Poll) => !p.closed && !(p.closes_at && new Date(p.closes_at) < new Date())
  const open = polls.filter(isOpen)
  const closed = polls.filter((p) => !isOpen(p))
  const reloadAll = () => { reloadPolls(); reloadOptions(); reloadVotes() }

  return (
    <div>
      <PageHeader title="Abstimmen" action={<Button onClick={() => setCreating(true)}>+ Umfrage</Button>} />
      {polls.length === 0 && <Empty>Noch keine Umfragen. Tipp: Starte mit einer <b>Terminumfrage</b>, um das Datum zu finden.</Empty>}
      <div className="space-y-4">
        {open.map((p) => <PollCard key={p.id} poll={p} open options={options.filter((o) => o.poll_id === p.id)} votes={votes.filter((v) => v.poll_id === p.id)} onChange={reloadAll} />)}
      </div>
      {closed.length > 0 && (
        <>
          <h2 className="mb-2 mt-8 font-semibold text-gray-500">Abgeschlossen</h2>
          <div className="space-y-4">
            {closed.map((p) => <PollCard key={p.id} poll={p} open={false} options={options.filter((o) => o.poll_id === p.id)} votes={votes.filter((v) => v.poll_id === p.id)} onChange={reloadAll} />)}
          </div>
        </>
      )}
      {creating && <PollForm onClose={() => setCreating(false)} onSaved={reloadAll} />}
    </div>
  )
}

function PollCard({ poll, open, options, votes, onChange }: { poll: Poll; open: boolean; options: PollOption[]; votes: PollVote[]; onChange: () => void }) {
  const { event, members, isOrganizer, name } = useEvent()
  const userId = useUserId()
  const [showWho, setShowWho] = useState(poll.kind === 'date')
  const mine = (optId: string) => votes.find((v) => v.option_id === optId && v.user_id === userId)
  const voters = new Set(votes.map((v) => v.user_id))
  const score = (optId: string) => votes.filter((v) => v.option_id === optId)
    .reduce((s, v) => s + (v.answer === 'yes' ? 1 : v.answer === 'maybe' ? 0.5 : 0), 0)
  const best = Math.max(0, ...options.map((o) => score(o.id)))
  const canManage = poll.created_by === userId || isOrganizer

  async function vote(opt: PollOption, answer: Answer) {
    const current = mine(opt.id)
    if (poll.kind === 'single') {
      await supabase.from('poll_votes').delete().eq('poll_id', poll.id).eq('user_id', userId)
      if (!current) await supabase.from('poll_votes').insert({ option_id: opt.id, poll_id: poll.id, event_id: event.id, answer: 'yes' })
    } else if (current && current.answer === answer) {
      await supabase.from('poll_votes').delete().eq('option_id', opt.id).eq('user_id', userId)
    } else {
      await supabase.from('poll_votes').upsert({ option_id: opt.id, poll_id: poll.id, event_id: event.id, user_id: userId, answer })
    }
    onChange()
  }

  async function toggleClosed() {
    await supabase.from('polls').update({ closed: !poll.closed, closes_at: poll.closed ? null : poll.closes_at }).eq('id', poll.id)
    onChange()
  }
  async function del() {
    if (!confirm('Umfrage löschen?')) return
    await supabase.from('polls').delete().eq('id', poll.id)
    onChange()
  }
  function share() {
    const text = encodeURIComponent(`🗳️ Neue Umfrage: „${poll.title}“ – bitte abstimmen!\n${location.href}`)
    window.open(`https://wa.me/?text=${text}`, '_blank')
  }

  return (
    <Card>
      <div className="mb-1 flex items-start justify-between gap-2">
        <div>
          <div className="text-xs text-gray-500">
            {poll.kind === 'date' ? '📅 Terminumfrage' : poll.kind === 'multi' ? 'Mehrfachauswahl' : 'Einfachauswahl'} · von {name(poll.created_by)}
            {poll.closes_at && open && ` · bis ${fmtDate(poll.closes_at, { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}`}
          </div>
          <h3 className="text-lg font-semibold">{poll.title}</h3>
        </div>
        <span className="shrink-0 rounded-full bg-baby-50 px-2 py-0.5 text-xs text-gray-600">{voters.size}/{members.length} 🙋</span>
      </div>
      {poll.description && <p className="mb-2 whitespace-pre-wrap text-sm text-gray-700">{poll.description}</p>}

      <div className="mt-2 space-y-2">
        {options.map((o) => {
          const s = score(o.id)
          const my = mine(o.id)?.answer
          const yes = votes.filter((v) => v.option_id === o.id && v.answer === 'yes')
          const maybe = votes.filter((v) => v.option_id === o.id && v.answer === 'maybe')
          const no = votes.filter((v) => v.option_id === o.id && v.answer === 'no')
          const pct = members.length ? (s / members.length) * 100 : 0
          return (
            <div key={o.id} className={`rounded-xl border p-2.5 ${s > 0 && s === best ? 'border-baby-400 bg-baby-50' : 'border-baby-100'}`}>
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0 font-medium">{poll.kind === 'date' ? fmtWeekday(o.label) : o.label}{s > 0 && s === best && !open && ' 🏆'}</div>
                {poll.kind === 'date' ? (
                  <div className="flex shrink-0 gap-1">
                    {(['yes', 'maybe', 'no'] as Answer[]).map((a) => (
                      <button key={a} disabled={!open} onClick={() => vote(o, a)}
                        className={`h-9 w-9 rounded-lg text-lg ${my === a ? { yes: 'bg-green-200 ring-2 ring-green-500', maybe: 'bg-yellow-100 ring-2 ring-yellow-400', no: 'bg-red-100 ring-2 ring-red-400' }[a] : 'bg-gray-100'} disabled:opacity-50`}
                        aria-label={a}>{a === 'yes' ? '✅' : a === 'maybe' ? '🤔' : '❌'}</button>
                    ))}
                  </div>
                ) : (
                  <button disabled={!open} onClick={() => vote(o, 'yes')}
                    className={`h-9 shrink-0 rounded-lg px-3 text-sm font-medium ${my ? 'bg-baby-400 text-baby-900' : 'bg-gray-100'} disabled:opacity-50`}>
                    {my ? '✓ Gewählt' : 'Wählen'}
                  </button>
                )}
              </div>
              <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-baby-100"><div className="h-full bg-baby-500" style={{ width: `${pct}%` }} /></div>
              <div className="mt-1 text-xs text-gray-600">
                {poll.kind === 'date' ? `${yes.length} ✅ · ${maybe.length} 🤔 · ${no.length} ❌` : `${yes.length} ${yes.length === 1 ? 'Stimme' : 'Stimmen'}`}
                {showWho && (yes.length > 0 || maybe.length > 0) && (
                  <span className="text-gray-500"> – {[...yes.map((v) => name(v.user_id)), ...maybe.map((v) => name(v.user_id) + ' (?)')].join(', ')}</span>
                )}
              </div>
            </div>
          )
        })}
      </div>

      <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-sm">
        <button onClick={() => setShowWho((v) => !v)} className="text-baby-700 underline">{showWho ? 'Namen ausblenden' : 'Wer hat was gewählt?'}</button>
        {open && <button onClick={share} className="text-green-700 underline">In WhatsApp teilen</button>}
        {canManage && <button onClick={toggleClosed} className="text-gray-600 underline">{poll.closed ? 'Wieder öffnen' : 'Abschließen'}</button>}
        {canManage && <button onClick={del} className="text-red-600 underline">Löschen</button>}
      </div>
    </Card>
  )
}

function PollForm({ onClose, onSaved }: { onClose: () => void; onSaved: () => void }) {
  const { event } = useEvent()
  const [kind, setKind] = useState<Poll['kind']>('date')
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [opts, setOpts] = useState<string[]>(['', ''])
  const [closesAt, setClosesAt] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function save(e: FormEvent) {
    e.preventDefault()
    const labels = opts.map((o) => o.trim()).filter(Boolean)
    if (labels.length < 2) { setError('Bitte mindestens 2 Optionen angeben.'); return }
    setBusy(true)
    const sorted = kind === 'date' ? [...new Set(labels)].sort() : labels
    const { data: poll, error } = await supabase.from('polls').insert({
      event_id: event.id, kind, title: title.trim() || (kind === 'date' ? 'Wann habt ihr Zeit?' : 'Umfrage'),
      description: description.trim() || null, closes_at: closesAt ? fromLocalInput(closesAt) : null,
    }).select().single()
    if (error || !poll) { setError(error?.message ?? 'Fehler'); setBusy(false); return }
    const { error: e2 } = await supabase.from('poll_options').insert(sorted.map((label, i) => ({ poll_id: poll.id, event_id: event.id, label, sort: i })))
    if (e2) { setError(e2.message); setBusy(false); return }
    onSaved(); onClose()
  }

  return (
    <Sheet open onClose={onClose} title="Neue Umfrage">
      <form onSubmit={save} className="space-y-3">
        <Select label="Art" value={kind} onChange={(e) => { setKind(e.target.value as Poll['kind']); setOpts(['', '']) }}>
          <option value="date">📅 Terminumfrage (ja / vielleicht / nein)</option>
          <option value="single">Eine Antwort wählen</option>
          <option value="multi">Mehrere Antworten möglich</option>
        </Select>
        <Input label="Frage" value={title} onChange={(e) => setTitle(e.target.value)} placeholder={kind === 'date' ? 'Wann habt ihr Zeit?' : 'z. B. Welches Motto?'} />
        <Textarea label="Beschreibung (optional)" value={description} onChange={(e) => setDescription(e.target.value)} />
        <div className="space-y-2">
          <span className="block text-sm font-medium text-gray-700">{kind === 'date' ? 'Mögliche Tage' : 'Antworten'}</span>
          {opts.map((o, i) => (
            <div key={i} className="flex gap-2">
              <Input type={kind === 'date' ? 'date' : 'text'} value={o} placeholder={`Option ${i + 1}`}
                onChange={(e) => setOpts((all) => all.map((x, j) => (j === i ? e.target.value : x)))} />
              {opts.length > 2 && <button type="button" onClick={() => setOpts((all) => all.filter((_, j) => j !== i))} className="px-2 text-xl text-gray-400">×</button>}
            </div>
          ))}
          <Button type="button" variant="secondary" className="w-full" onClick={() => setOpts((o) => [...o, ''])}>+ Weitere Option</Button>
        </div>
        <Input label="Abstimmen bis (optional)" type="datetime-local" value={closesAt} onChange={(e) => setClosesAt(e.target.value)} />
        <ErrorText>{error}</ErrorText>
        <Button type="submit" className="w-full" disabled={busy}>Umfrage starten</Button>
      </form>
    </Sheet>
  )
}
