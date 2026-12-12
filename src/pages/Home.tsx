import { useEffect, useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { deleteAccount, signOut } from '../lib/auth'
import { ChangePinForm } from '../PinGate'
import { useUsername } from '../lib/session'
import { fmtDate } from '../lib/format'
import type { EventRow } from '../lib/types'
import { Button, Card, Empty, ErrorText, Input, Sheet } from '../ui'

export default function HomePage() {
  const username = useUsername()
  const navigate = useNavigate()
  const [events, setEvents] = useState<EventRow[] | null>(null)
  const [open, setOpen] = useState(false)
  const [name, setName] = useState('')
  const [error, setError] = useState('')
  const [accountOpen, setAccountOpen] = useState(false)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    supabase.from('events').select('*').order('start_date', { ascending: true, nullsFirst: false })
      .then(({ data, error }) => {
        if (error) setError(error.message)
        setEvents((data ?? []) as EventRow[])
      })
  }, [])

  async function create(e: FormEvent) {
    e.preventDefault()
    setError('')
    if (!name.trim()) { setError('Bitte einen Namen eingeben.'); return }
    if (busy) return
    setBusy(true)
    const { data, error } = await supabase.rpc('create_event', {
      p_name: name.trim(), p_start: null, p_end: null, p_location: null,
    })
    setBusy(false)
    if (error) { setError(error.message); return }
    navigate(`/e/${data}`)
  }

  return (
    <div className="mx-auto max-w-lg p-4">
      <div className="mb-6 flex items-center justify-between">
        <div>
          <p className="text-sm text-gray-500">Hallo {username} 👋</p>
          <h1 className="text-2xl font-bold">Deine Planungen</h1>
        </div>
        <Button variant="ghost" onClick={() => setAccountOpen(true)}>👤 Konto</Button>
      </div>

      {!open && <ErrorText>{error}</ErrorText>}
      {events === null ? <p className="text-gray-500">Lädt …</p> : events.length === 0 ? (
        <Empty>
          Noch keine Planung. Leg eine neue an – oder öffne den Einladungslink aus der WhatsApp-Gruppe.
        </Empty>
      ) : (
        <div className="space-y-3">
          {events.map((ev) => (
            <Link key={ev.id} to={`/e/${ev.id}`}>
              <Card className="mb-3 hover:ring-baby-200">
                <div className="font-semibold">{ev.name}</div>
                <div className="text-sm text-gray-500">
                  {ev.start_date ? fmtDate(ev.start_date) : 'Datum offen'}
                  {ev.end_date && ev.end_date !== ev.start_date ? ` – ${fmtDate(ev.end_date)}` : ''}
                  {ev.location ? ` · ${ev.location}` : ''}
                </div>
              </Card>
            </Link>
          ))}
        </div>
      )}

      <Button className="mt-6 w-full" onClick={() => setOpen(true)}>+ Neue Planung anlegen</Button>

      <Sheet open={open} onClose={() => setOpen(false)} title="Neue Planung">
        <form onSubmit={create} className="space-y-3">
          <Input label="Name" placeholder="z. B. JGA Anna" value={name} onChange={(e) => setName(e.target.value)} required />
          <p className="text-sm text-gray-600">Datum und Ort findet ihr gemeinsam – per Terminumfrage und Ideensammlung. Sobald es feststeht, trägt die Orga es auf der Startseite ein.</p>
          <ErrorText>{error}</ErrorText>
          <Button type="submit" className="w-full" disabled={busy}>Anlegen</Button>
        </form>
      </Sheet>

      {accountOpen && <AccountSheet onClose={() => setAccountOpen(false)} />}
    </div>
  )
}

function AccountSheet({ onClose }: { onClose: () => void }) {
  const username = useUsername()
  const [pinOpen, setPinOpen] = useState(false)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function del() {
    const typed = prompt('Konto wirklich löschen? Dein Name, deine Stimmen, Kommentare und Angaben werden entfernt. Ideen, Ausgaben usw. bleiben für die anderen als „Ehemaliges Mitglied“ erhalten.\n\nZum Bestätigen LÖSCHEN eintippen:')
    if (typed === null) return
    if (typed.trim().toUpperCase() !== 'LÖSCHEN') { alert('Nicht bestätigt – nichts gelöscht.'); return }
    setBusy(true)
    try {
      const res = await deleteAccount()
      if (res === 'login_bleibt') alert('Deine persönlichen Daten wurden gelöscht. Der Benutzername bleibt aus technischen Gründen belegt.')
    } catch (e) {
      setError((e as Error).message)
      setBusy(false)
    }
  }

  return (
    <Sheet open onClose={onClose} title={`Konto: ${username}`}>
      <div className="space-y-3">
        {pinOpen ? <ChangePinForm onDone={() => setPinOpen(false)} /> : (
          <Button variant="secondary" className="w-full" onClick={() => setPinOpen(true)}>🔑 PIN ändern</Button>
        )}
        <Button variant="secondary" className="w-full" onClick={() => signOut()}>Abmelden</Button>
        <div className="border-t border-baby-100 pt-3">
          <Button variant="danger" className="w-full ring-1 ring-red-200" disabled={busy} onClick={del}>{busy ? 'Wird gelöscht …' : '🗑️ Konto löschen'}</Button>
          <p className="mt-2 text-xs text-gray-500">Planungen, in denen du allein bist, werden mitgelöscht. Bist du die einzige Orga, übernimmt das Mitglied, das am längsten dabei ist.</p>
        </div>
        <ErrorText>{error}</ErrorText>
      </div>
    </Sheet>
  )
}
