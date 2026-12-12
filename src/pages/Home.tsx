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
  const [start, setStart] = useState('')
  const [end, setEnd] = useState('')
  const [location, setLocation] = useState('')
  const [error, setError] = useState('')

  useEffect(() => {
    supabase.from('events').select('*').order('start_date', { ascending: true, nullsFirst: false })
      .then(({ data }) => setEvents((data ?? []) as EventRow[]))
  }, [])

  async function create(e: FormEvent) {
    e.preventDefault()
    setError('')
    const { data, error } = await supabase.rpc('create_event', {
      p_name: name.trim(), p_start: start || null, p_end: end || start || null, p_location: location.trim() || null,
    })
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

      {events === null ? <p className="text-gray-500">Lädt …</p> : events.length === 0 ? (
        <Empty>
          Noch keine Planung. Leg eine neue an – oder öffne den Einladungslink aus der WhatsApp-Gruppe.
        </Empty>
      ) : (
        <div className="space-y-3">
          {events.map((ev) => (
            <Link key={ev.id} to={`/e/${ev.id}`}>
              <Card className="mb-3 hover:ring-pink-300">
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
          <div className="grid grid-cols-2 gap-3">
            <Input label="Von (optional)" type="date" value={start} onChange={(e) => setStart(e.target.value)} />
            <Input label="Bis (optional)" type="date" value={end} onChange={(e) => setEnd(e.target.value)} />
          </div>
          <Input label="Ort (optional)" placeholder="z. B. Hamburg" value={location} onChange={(e) => setLocation(e.target.value)} />
          <p className="text-xs text-gray-500">Datum noch unklar? Einfach leer lassen und eine Terminumfrage starten.</p>
          <ErrorText>{error}</ErrorText>
          <Button type="submit" className="w-full">Anlegen</Button>
        </form>
      </Sheet>
    </div>
  )
}
