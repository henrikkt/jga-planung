import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useEvent } from '../lib/event'
import { useUserId } from '../lib/session'
import { useRows } from '../lib/useRows'
import { daysUntil, fmtDate, fmtTime, fmtWeekday, todayLocal } from '../lib/format'
import type { AgendaItem, Expense, Idea, Invite, Poll, PollVote, Rsvp, Task } from '../lib/types'
import { Announcements } from '../Announcements'
import { BrideProfile } from '../BrideProfile'
import { CostOutlook, MissingHelper, TodayCard } from '../StartWidgets'
import { ChangePinForm } from '../PinGate'
import { randomPin } from '../lib/auth'
import { Button, Card, ErrorText, Input, Select, Sheet } from '../ui'
import { downloadIcs, eventToIcs } from '../lib/ics'
import { deleteError } from '../lib/db'

const RSVP_LABEL: Record<string, string> = { yes: '✅ Dabei', maybe: '🤔 Vielleicht', no: '❌ Nicht dabei' }

export default function OverviewPage() {
  const { event, members, me, isOrganizer, name, reloadEvent, reloadMembers } = useEvent()
  const userId = useUserId()
  const navigate = useNavigate()
  const { rows: polls } = useRows<Poll>('polls', event.id)
  const { rows: votes } = useRows<PollVote>('poll_votes', event.id)
  const { rows: tasks } = useRows<Task>('tasks', event.id)
  const { rows: agenda } = useRows<AgendaItem>('agenda_items', event.id, { column: 'starts_at' })
  const { rows: ideas } = useRows<Idea>('ideas', event.id)
  const { rows: expenses } = useRows<Expense>('expenses', event.id)
  const [editOpen, setEditOpen] = useState(false)
  const [profileOpen, setProfileOpen] = useState(false)

  const days = event.start_date ? daysUntil(event.start_date) : null
  const today = todayLocal()
  const isTheDay = !!event.start_date && event.start_date <= today && today <= (event.end_date ?? event.start_date)
  const openPolls = polls.filter((p) => !p.closed && !(p.closes_at && new Date(p.closes_at) < new Date()))
  const unvoted = openPolls.filter((p) => !votes.some((v) => v.poll_id === p.id && v.user_id === userId))
  const myTasks = tasks.filter((t) => !t.done && t.assignee === userId)
  const nextItem = agenda.find((a) => new Date(a.ends_at ?? a.starts_at) >= new Date())

  async function leave() {
    // Ohne Orga könnte niemand mehr einladen, Rollen vergeben oder die Planung löschen
    const otherOrga = members.some((m) => m.role === 'organizer' && m.user_id !== userId)
    if (isOrganizer && !otherOrga && members.length > 1) {
      alert('Du bist die einzige Orga. Mach bitte zuerst jemand anderen zur Orga (bei „Mitglieder“ → „Verwalten“) und tritt dann aus.')
      return
    }
    if (members.length === 1 && isOrganizer) {
      // Allein: nach dem Austreten könnte niemand mehr die Planung sehen oder löschen – also gleich löschen
      if (!confirm('Du bist allein in dieser Planung. Beim Austreten wird sie mit allen Inhalten gelöscht. Fortfahren?')) return
      const del = await supabase.from('events').delete().eq('id', event.id).select('id')
      const delErr = deleteError(del, 'Löschen hat nicht geklappt. Bitte nochmal versuchen.')
      if (delErr) { alert(delErr); return }
      navigate('/')
      return
    }
    if (!confirm('Wirklich aus dieser Planung austreten?')) return
    const res = await supabase.from('memberships').delete().eq('event_id', event.id).eq('user_id', userId).select('user_id')
    const err = deleteError(res, 'Austreten hat nicht geklappt. Bitte nochmal versuchen.')
    if (err) { alert(err); return }
    navigate('/')
  }

  return (
    <div className="space-y-4">
      <div className="flex items-start justify-between gap-2">
        <div>
          <a href="#/" className="text-sm text-baby-700">← Alle Planungen</a>
          <h1 className="text-2xl font-bold">{event.name}</h1>
          <p className="text-gray-600">
            {event.start_date ? fmtDate(event.start_date) : 'Datum noch offen'}
            {event.end_date && event.end_date !== event.start_date ? ` – ${fmtDate(event.end_date)}` : ''}
            {event.location ? ` · ${event.location}` : ''}
          </p>
        </div>
        {isOrganizer && <Button variant="secondary" onClick={() => setEditOpen(true)}>Bearbeiten</Button>}
      </div>

      {isOrganizer && (!event.start_date || !event.location) && (
        <Card className="border-2 border-dashed border-baby-200 !shadow-none">
          <p className="text-sm text-gray-700">
            {!event.start_date && !event.location ? 'Datum und Ort stehen noch nicht fest.' : !event.start_date ? 'Das Datum steht noch nicht fest.' : 'Der Ort steht noch nicht fest.'}
            {' '}Findet es gemeinsam über <a href="#" onClick={(e) => { e.preventDefault(); navigate('umfragen') }} className="text-baby-700 underline">Abstimmen</a> und trag es dann hier ein.
          </p>
          <Button variant="secondary" className="mt-2 w-full" onClick={() => setEditOpen(true)}>{!event.start_date ? '📅 Datum & Ort festlegen' : '📍 Ort festlegen'}</Button>
        </Card>
      )}

      {isTheDay && <TodayCard agenda={agenda} />}

      {!isTheDay && days !== null && days >= 0 && (
        <Card className="bg-gradient-to-br from-baby-200 to-baby-400 text-center text-baby-900 ring-0">
          <div className="text-5xl font-bold">{days === 0 ? '🎉' : days}</div>
          <div>{days === 0 ? 'Heute ist es so weit!' : days === 1 ? 'Tag bis zum großen Tag' : 'Tage bis zum großen Tag'}</div>
          <button onClick={() => { const ics = eventToIcs(event); if (ics) downloadIcs(ics, "Termin") }}
            className="mt-3 rounded-full bg-white/70 px-4 py-1.5 text-sm font-medium text-baby-900">📅 In meinen Kalender</button>
        </Card>
      )}

      <div className="grid grid-cols-2 gap-3">
        <Link to="umfragen"><Card className="h-full">
          <div className="text-2xl font-bold text-baby-700">{unvoted.length}</div>
          <div className="text-sm text-gray-600">{unvoted.length === 1 ? 'Umfrage wartet' : 'Umfragen warten'} auf deine Stimme</div>
        </Card></Link>
        <Link to="aufgaben"><Card className="h-full">
          <div className="text-2xl font-bold text-baby-700">{myTasks.length}</div>
          <div className="text-sm text-gray-600">offene Aufgaben für dich</div>
        </Card></Link>
      </div>

      <Announcements />

      <MissingHelper openPolls={openPolls} votes={votes} />

      {nextItem && !isTheDay && (
        <Link to="ablauf" className="block"><Card>
          <div className="text-xs font-medium uppercase text-baby-700">Als Nächstes</div>
          <div className="font-semibold">{nextItem.title}</div>
          <div className="text-sm text-gray-600">{fmtWeekday(nextItem.starts_at)}, {fmtTime(nextItem.starts_at)} Uhr{nextItem.location ? ` · ${nextItem.location}` : ''}</div>
        </Card></Link>
      )}

      <CostOutlook ideas={ideas} expenses={expenses} />

      <BrideProfile />

      <InviteCard />

      <Card>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="font-semibold">Mitglieder ({members.length})</h2>
          <Button variant="secondary" className="!py-1.5 text-sm" onClick={() => setProfileOpen(true)}>Meine Angaben</Button>
        </div>
        <ul className="divide-y divide-baby-50">
          {members.map((m) => (
            <li key={m.user_id} className="flex items-center justify-between gap-2 py-2">
              <div className="min-w-0">
                <div className="font-medium">
                  {name(m.user_id)}{m.user_id === userId && ' (du)'}
                  {m.role === 'organizer' && <span className="ml-2 rounded-full bg-baby-100 px-2 py-0.5 text-xs text-baby-700">Orga</span>}
                </div>
                {m.dietary && <div className="truncate text-xs text-gray-500">🍽️ {m.dietary}</div>}
              </div>
              <div className="flex shrink-0 items-center gap-1">
                <span className="text-sm text-gray-600">{m.rsvp ? RSVP_LABEL[m.rsvp] : '–'}</span>
                {isOrganizer && m.user_id !== userId && <MemberMenu userId={m.user_id} role={m.role} onChange={reloadMembers} />}
              </div>
            </li>
          ))}
        </ul>
      </Card>

      <div className="flex justify-center gap-4 pt-2 text-sm">
        <button onClick={leave} className="text-gray-500 underline">Austreten</button>
        {isOrganizer && <DeleteEvent />}
      </div>

      {/* Nur beim Öffnen einhängen, damit die Felder immer den aktuellen Stand zeigen */}
      {editOpen && <EditEvent open onClose={() => setEditOpen(false)} onSaved={reloadEvent} />}
      {me && profileOpen && <MyProfile open onClose={() => setProfileOpen(false)} rsvp={me.rsvp} dietary={me.dietary ?? ''} onSaved={reloadMembers} />}
    </div>
  )
}

function InviteCard() {
  const { event, isOrganizer } = useEvent()
  const { rows: invites, reload } = useRows<Invite>('invites', isOrganizer ? event.id : undefined, { column: 'created_at', ascending: false })
  const [copied, setCopied] = useState(false)
  const active = invites.find((i) => !i.revoked)

  if (!isOrganizer) return null
  const link = active ? `${location.origin}${location.pathname}#/einladung/${active.token}` : ''

  async function createInvite() {
    const { error } = await supabase.from('invites').insert({ event_id: event.id })
    if (error) alert(error.message)
    reload()
  }
  async function revoke() {
    if (!active || !confirm('Link ungültig machen? Wer schon Mitglied ist, bleibt Mitglied.')) return
    const { error } = await supabase.from('invites').update({ revoked: true }).eq('id', active.id)
    if (error) alert(error.message)
    reload()
  }
  async function copy() {
    try {
      await navigator.clipboard.writeText(link)
    } catch {
      // z. B. ältere iPhones / fehlende Berechtigung: Link zum manuellen Kopieren anzeigen
      prompt('Link kopieren:', link)
      return
    }
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }
  const waText = encodeURIComponent(`Hier planen wir alles gemeinsam 🥂 Einfach Link öffnen, Konto anlegen und los geht's:\n${link}`)

  return (
    <Card>
      <h2 className="mb-1 font-semibold">Einladen</h2>
      <p className="mb-3 text-sm text-gray-600">Teile den Link in eurer WhatsApp-Gruppe. Wer ihn öffnet und sich anmeldet, ist dabei. <b>Nicht an die Braut schicken 😉</b></p>
      {active ? (
        <div className="space-y-2">
          <div className="break-all rounded-xl bg-baby-50 p-2 text-xs text-gray-700">{link}</div>
          <div className="grid grid-cols-2 gap-2">
            <a href={`https://wa.me/?text=${waText}`} target="_blank" rel="noreferrer"
              className="rounded-xl bg-green-600 px-4 py-2.5 text-center font-medium text-white">WhatsApp</a>
            <Button variant="secondary" onClick={copy}>{copied ? 'Kopiert ✓' : 'Kopieren'}</Button>
          </div>
          <button onClick={revoke} className="text-xs text-gray-500 underline">Link zurückziehen</button>
        </div>
      ) : <Button onClick={createInvite} className="w-full">Einladungslink erstellen</Button>}
    </Card>
  )
}

function MemberMenu({ userId, role, onChange }: { userId: string; role: string; onChange: () => void }) {
  const { event, name } = useEvent()
  const [open, setOpen] = useState(false)
  const [error, setError] = useState('')
  async function setRole(r: 'organizer' | 'member') {
    const { error } = await supabase.rpc('set_member_role', { p_event: event.id, p_user: userId, p_role: r })
    if (error) { setError(error.message); return }
    onChange(); setOpen(false)
  }
  const [newPin, setNewPin] = useState('')
  async function resetPin() {
    if (!confirm(`PIN von ${name(userId)} zurücksetzen? Sie bekommt eine vorläufige PIN und muss danach eine eigene wählen.`)) return
    const pin = randomPin()
    const { error } = await supabase.rpc('reset_member_pin', { p_event: event.id, p_user: userId, p_pin: pin })
    if (error) { setError(error.message); return }
    setNewPin(pin)
  }
  async function remove() {
    if (!confirm(`${name(userId)} wirklich aus der Planung entfernen? Sie sieht danach nichts mehr.`)) return
    const err = deleteError(await supabase.from('memberships').delete().eq('event_id', event.id).eq('user_id', userId).select('user_id'),
      'Entfernen hat nicht geklappt – das darf nur die Orga.')
    if (err) { setError(err); return }
    onChange(); setOpen(false)
  }
  return (
    <>
      <button onClick={() => setOpen(true)} className="rounded-lg bg-baby-50 px-2 py-1 text-sm text-baby-800 ring-1 ring-baby-200" aria-label="Verwalten">Verwalten</button>
      <Sheet open={open} onClose={() => { setOpen(false); setNewPin('') }} title={name(userId)}>
        {newPin ? (
          <div className="space-y-3">
            <p className="text-sm text-gray-700">Vorläufige PIN für <b>{name(userId)}</b>:</p>
            <div className="rounded-xl bg-baby-50 py-4 text-center font-mono text-3xl tracking-[0.3em] text-baby-900">{newPin}</div>
            <p className="text-sm text-gray-600">Schick sie ihr <b>privat</b> (nicht in die Gruppe). Beim nächsten Anmelden wählt sie eine eigene PIN.</p>
            <a href={`https://wa.me/?text=${encodeURIComponent(`Deine vorläufige PIN für unsere Planung: ${newPin}\nBenutzername: ${name(userId)}\nNach dem Anmelden wählst du eine neue.\n${location.origin}${location.pathname}`)}`}
              target="_blank" rel="noreferrer" className="block rounded-xl bg-green-600 px-4 py-2.5 text-center font-medium text-white">Per WhatsApp schicken</a>
          </div>
        ) : (
        <div className="space-y-2">
          {role === 'member'
            ? <Button variant="secondary" className="w-full" onClick={() => setRole('organizer')}>⭐ Zur Orga machen</Button>
            : <Button variant="secondary" className="w-full" onClick={() => setRole('member')}>Orga-Rechte entziehen</Button>}
          <Button variant="secondary" className="w-full" onClick={resetPin}>🔑 PIN zurücksetzen</Button>
          <Button variant="danger" className="w-full ring-1 ring-red-200" onClick={remove}>🚫 Aus der Planung entfernen</Button>
          <p className="pt-1 text-xs text-gray-500">Tipp: Wer entfernt wurde, könnte über einen noch gültigen Einladungslink wieder beitreten. Dann im Bereich „Einladen“ den Link zurückziehen und einen neuen erstellen.</p>
          <ErrorText>{error}</ErrorText>
        </div>
        )}
      </Sheet>
    </>
  )
}

function DeleteEvent() {
  const { event } = useEvent()
  const navigate = useNavigate()
  async function del() {
    const typed = prompt(`Zum endgültigen Löschen bitte „${event.name}“ eintippen:`)
    if (typed === null) return
    if (typed.trim() !== event.name.trim()) { alert('Der Name stimmt nicht – nichts gelöscht.'); return }
    const res = await supabase.from('events').delete().eq('id', event.id).select('id')
    const err = deleteError(res, 'Löschen hat nicht geklappt – nur die Orga darf die Planung löschen.')
    if (err) { alert(err); return }
    navigate('/')
  }
  return <button onClick={del} className="text-red-600 underline">Planung löschen</button>
}

function EditEvent({ open, onClose, onSaved }: { open: boolean; onClose: () => void; onSaved: () => void }) {
  const { event } = useEvent()
  const [name, setName] = useState(event.name)
  const [start, setStart] = useState(event.start_date ?? '')
  const [end, setEnd] = useState(event.end_date ?? '')
  const [loc, setLoc] = useState(event.location ?? '')
  const [error, setError] = useState('')
  async function save(e: FormEvent) {
    e.preventDefault()
    setError('')
    if (!name.trim()) { setError('Bitte einen Namen eingeben.'); return }
    if (start && end && end < start) { setError('„Bis“ liegt vor „Von“.'); return }
    const { data, error } = await supabase.from('events').update({
      name: name.trim(), start_date: start || null, end_date: start ? end || start : null, location: loc.trim() || null,
    }).eq('id', event.id).select('id')
    if (error) { setError(error.message); return }
    if (!data?.length) { setError('Speichern hat nicht geklappt – nur die Orga darf die Planung bearbeiten.'); return }
    onSaved(); onClose()
  }
  return (
    <Sheet open={open} onClose={onClose} title="Planung bearbeiten">
      <form onSubmit={save} className="space-y-3">
        <Input label="Name" value={name} onChange={(e) => setName(e.target.value)} required />
        <div className="grid grid-cols-2 gap-3">
          <Input label="Von" type="date" value={start} onChange={(e) => setStart(e.target.value)} />
          <Input label="Bis" type="date" value={end} onChange={(e) => setEnd(e.target.value)} />
        </div>
        <Input label="Ort" value={loc} onChange={(e) => setLoc(e.target.value)} />
        <ErrorText>{error}</ErrorText>
        <Button type="submit" className="w-full">Speichern</Button>
      </form>
    </Sheet>
  )
}

function MyProfile({ open, onClose, rsvp, dietary, onSaved }: { open: boolean; onClose: () => void; rsvp: Rsvp; dietary: string; onSaved: () => void }) {
  const { event, profiles, reloadProfiles } = useEvent()
  const userId = useUserId()
  const [r, setR] = useState<string>(rsvp ?? '')
  const [d, setD] = useState(dietary)
  const [paypal, setPaypal] = useState(profiles[userId]?.paypal_me ?? '')
  const [pinOpen, setPinOpen] = useState(false)
  const [error, setError] = useState('')
  async function save(e: FormEvent) {
    e.preventDefault()
    setError('')
    const pp = paypal.trim().replace(/^(https?:\/\/)?(www\.)?paypal\.me\//i, '').replace(/\/.*$/, '')
    if (pp && !/^[A-Za-z0-9]{1,30}$/.test(pp)) { setError('Der PayPal.me-Name darf nur Buchstaben und Ziffern enthalten.'); return }
    const { error } = await supabase.from('memberships').update({ rsvp: r || null, dietary: d.trim() || null })
      .eq('event_id', event.id).eq('user_id', userId)
    if (error) { setError(error.message); return }
    if ((pp || null) !== (profiles[userId]?.paypal_me ?? null)) {
      const { error: e2 } = await supabase.from('profiles').update({ paypal_me: pp || null }).eq('id', userId)
      if (e2) { setError(e2.message); return }
      reloadProfiles()
    }
    onSaved(); onClose()
  }
  return (
    <Sheet open={open} onClose={onClose} title="Meine Angaben">
      <form onSubmit={save} className="space-y-3">
        <Select label="Bist du dabei?" value={r} onChange={(e) => setR(e.target.value)}>
          <option value="">Noch unklar</option>
          <option value="yes">✅ Dabei</option>
          <option value="maybe">🤔 Vielleicht</option>
          <option value="no">❌ Nicht dabei</option>
        </Select>
        <Input label="Essen / Allergien (freiwillig)" placeholder="z. B. vegetarisch, keine Nüsse" value={d} onChange={(e) => setD(e.target.value)} />
        <p className="text-xs text-gray-500">Nur für Mitglieder dieser Planung sichtbar.</p>
        <Input label="PayPal.me-Name (freiwillig)" placeholder="z. B. LisaMueller" value={paypal} onChange={(e) => setPaypal(e.target.value)}
          autoCapitalize="none" autoCorrect="off" spellCheck={false} />
        <p className="text-xs text-gray-500">Dann können dir andere bei „Kosten“ mit einem Tipp Geld schicken. Steht in deinem Link paypal.me/<b>Name</b>.</p>
        <ErrorText>{error}</ErrorText>
        <Button type="submit" className="w-full">Speichern</Button>
      </form>
      <div className="mt-6 border-t border-baby-100 pt-4">
        {pinOpen ? <ChangePinForm onDone={() => setPinOpen(false)} /> : (
          <Button variant="ghost" className="w-full" onClick={() => setPinOpen(true)}>🔑 PIN ändern</Button>
        )}
      </div>
    </Sheet>
  )
}
