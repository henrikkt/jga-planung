import { Link } from 'react-router-dom'
import { useEvent } from './lib/event'
import { euro } from './lib/format'
import type { Expense, Idea, Poll, PollVote } from './lib/types'
import { Card } from './ui'

const appLink = (eventId: string) => `${location.origin}${location.pathname}#/e/${eventId}`

/** Orga sieht, wer noch nicht zugesagt / abgestimmt hat, und kann per WhatsApp erinnern */
export function MissingHelper({ openPolls, votes }: { openPolls: Poll[]; votes: PollVote[] }) {
  const { event, members, name, isOrganizer } = useEvent()
  if (!isOrganizer) return null

  const noRsvp = members.filter((m) => !m.rsvp).map((m) => name(m.user_id))
  // Bei anonymen Umfragen bewusst keine Namen (die Stimmen sind ohnehin nicht sichtbar)
  const pollGaps = openPolls.filter((p) => !p.anonymous).map((p) => ({
    poll: p,
    missing: members.filter((m) => !votes.some((v) => v.poll_id === p.id && v.user_id === m.user_id)).map((m) => name(m.user_id)),
  })).filter((g) => g.missing.length > 0)

  if (noRsvp.length === 0 && pollGaps.length === 0) return null

  const lines = ['Kurze Erinnerung 🙂']
  if (noRsvp.length) lines.push(`Bitte noch zu- oder absagen: ${noRsvp.join(', ')}`)
  for (const g of pollGaps) lines.push(`Bitte noch abstimmen bei „${g.poll.title}“: ${g.missing.join(', ')}`)
  lines.push('', appLink(event.id))
  const wa = `https://wa.me/?text=${encodeURIComponent(lines.join('\n'))}`

  return (
    <Card className="ring-amber-200">
      <h2 className="mb-2 font-semibold">⏳ Es fehlen noch</h2>
      <ul className="space-y-1.5 text-sm">
        {noRsvp.length > 0 && <li><span className="text-gray-500">Zusage:</span> {noRsvp.join(', ')}</li>}
        {pollGaps.map((g) => (
          <li key={g.poll.id}><span className="text-gray-500">„{g.poll.title}“:</span> {g.missing.join(', ')}</li>
        ))}
      </ul>
      <a href={wa} target="_blank" rel="noreferrer" className="mt-3 block rounded-xl bg-green-600 px-4 py-2.5 text-center font-medium text-white">
        In WhatsApp erinnern
      </a>
      <p className="mt-1 text-xs text-gray-500">Nur für die Orga sichtbar.</p>
    </Card>
  )
}

/** Grobe Kostenvorschau pro Person aus Ideen (gebucht / engere Wahl) und bisherigen Ausgaben */
export function CostOutlook({ ideas, expenses }: { ideas: Idea[]; expenses: Expense[] }) {
  const { members } = useEvent()
  const yes = members.filter((m) => m.rsvp === 'yes').length
  const people = yes || members.filter((m) => m.rsvp !== 'no').length || 1
  const perPerson = (list: Idea[]) => list.reduce((sum, i) => {
    if (i.cost_cents == null) return sum
    return sum + (i.cost_type === 'per_person' ? i.cost_cents : Math.round(i.cost_cents / people))
  }, 0)
  const booked = ideas.filter((i) => i.status === 'booked')
  const shortlist = ideas.filter((i) => i.status === 'shortlist')
  const bookedPP = perPerson(booked)
  const plannedPP = bookedPP + perPerson(shortlist)
  const spent = expenses.reduce((s, x) => s + x.amount_cents, 0)
  if (!bookedPP && !plannedPP && !spent) return null

  return (
    <Link to="kosten" className="block">
      <Card>
        <h2 className="mb-2 font-semibold">💶 Kosten pro Person (ca.)</h2>
        <div className="grid grid-cols-3 gap-2 text-center">
          <div><div className="text-lg font-bold text-baby-800">{euro(bookedPP)}</div><div className="text-xs text-gray-500">gebucht</div></div>
          <div><div className="text-lg font-bold text-baby-800">{euro(plannedPP)}</div><div className="text-xs text-gray-500">inkl. engere Wahl</div></div>
          <div><div className="text-lg font-bold text-baby-800">{euro(Math.round(spent / people))}</div><div className="text-xs text-gray-500">schon ausgegeben</div></div>
        </div>
        <p className="mt-2 text-xs text-gray-500">Gerechnet mit {people} {people === 1 ? 'Person' : 'Personen'} ({yes ? 'Zusagen' : 'alle, die nicht abgesagt haben'}). Gesamtkosten werden aufgeteilt, der Anteil der Braut ist schon eingerechnet.</p>
      </Card>
    </Link>
  )
}
