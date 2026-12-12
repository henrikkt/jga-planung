import { useEffect, useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { signOut } from '../lib/auth'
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
        <Button variant="ghost" onClick={() => signOut()}>Abmelden</Button>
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
    </div>
  )
}
