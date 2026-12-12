import { useState, type FormEvent } from 'react'
import { supabase } from './lib/supabase'
import { useEvent } from './lib/event'
import { useUserId } from './lib/session'
import { useRows } from './lib/useRows'
import { fmtDate } from './lib/format'
import type { BrideProfile as BrideRow } from './lib/types'
import { Button, Card, ErrorText, Sheet, Textarea } from './ui'
import { Linkify } from './Linkify'

const FIELDS: { key: string; label: string; placeholder: string }[] = [
  { key: 'nickname', label: '👰 Name / Spitzname', placeholder: 'z. B. Anni' },
  { key: 'drinks', label: '🍹 Lieblingsgetränke', placeholder: 'z. B. Aperol, Gin Tonic' },
  { key: 'food', label: '🍕 Lieblingsessen', placeholder: 'z. B. Sushi, Pasta' },
  { key: 'music', label: '🎶 Musik', placeholder: 'z. B. 2000er, Helene Fischer' },
  { key: 'hobbies', label: '🎨 Hobbys & Leidenschaften', placeholder: 'z. B. Yoga, Reisen' },
  { key: 'nogos', label: '🚫 No-Gos', placeholder: 'z. B. nichts Peinliches in der Öffentlichkeit' },
  { key: 'sizes', label: '👕 Größen (für Motto-Shirts etc.)', placeholder: 'z. B. T-Shirt M' },
  { key: 'accomplices', label: '🤝 Komplizen', placeholder: 'z. B. Partner Tom, erreichbar über Lisa' },
  { key: 'other', label: '✨ Sonstiges', placeholder: 'Insider, Geschichten, Ideen …' },
]

/** Gemeinsamer Steckbrief der Braut – alle Mitglieder können ihn ergänzen */
export function BrideProfile() {
  const { event, name } = useEvent()
  const { rows, reload } = useRows<BrideRow>('bride_profiles', event.id)
  const [open, setOpen] = useState(false)
  const [editing, setEditing] = useState(false)
  const row = rows[0]
  const data = row?.data ?? {}
  const filled = FIELDS.filter((f) => data[f.key]?.trim())

  return (
    <Card>
      <button className="flex w-full items-center justify-between text-left" onClick={() => setOpen((o) => !o)} aria-expanded={open}>
        <span className="font-semibold">👰 Braut-Steckbrief</span>
        <span className="text-sm text-baby-700">{filled.length ? `${filled.length}/${FIELDS.length} ausgefüllt` : 'noch leer'} {open ? '▴' : '▾'}</span>
      </button>
      {open && (
        <div className="mt-3">
          {filled.length === 0 ? (
            <p className="text-sm text-gray-600">Was mag sie, was gar nicht? Sammelt hier, was für die Planung hilft – alle können ergänzen.</p>
          ) : (
            <dl className="space-y-2">
              {filled.map((f) => (
                <div key={f.key}>
                  <dt className="text-xs font-medium text-gray-500">{f.label}</dt>
                  <dd className="whitespace-pre-wrap text-sm text-gray-800"><Linkify text={data[f.key]} /></dd>
                </div>
              ))}
            </dl>
          )}
          {row?.updated_by && <p className="mt-2 text-xs text-gray-400">Zuletzt geändert von {name(row.updated_by)} am {fmtDate(row.updated_at)}</p>}
          <Button variant="secondary" className="mt-3 w-full" onClick={() => setEditing(true)}>✏️ Ergänzen</Button>
        </div>
      )}
      {editing && <BrideForm initial={data} onClose={() => setEditing(false)} onSaved={reload} />}
    </Card>
  )
}

function BrideForm({ initial, onClose, onSaved }: { initial: Record<string, string>; onClose: () => void; onSaved: () => void }) {
  const { event } = useEvent()
  const userId = useUserId()
  const [values, setValues] = useState<Record<string, string>>(initial)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function save(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    const clean = Object.fromEntries(Object.entries(values).map(([k, v]) => [k, v.trim()]).filter(([, v]) => v))
    const { error } = await supabase.from('bride_profiles').upsert({
      event_id: event.id, data: clean, updated_by: userId, updated_at: new Date().toISOString(),
    })
    setBusy(false)
    if (error) { setError(error.message); return }
    onSaved(); onClose()
  }

  return (
    <Sheet open onClose={onClose} title="Braut-Steckbrief">
      <form onSubmit={save} className="space-y-3">
        {FIELDS.map((f) => (
          <Textarea key={f.key} label={f.label} rows={2} maxLength={600} placeholder={f.placeholder}
            value={values[f.key] ?? ''} onChange={(e) => setValues((v) => ({ ...v, [f.key]: e.target.value }))} />
        ))}
        <p className="text-xs text-gray-500">Nur für Mitglieder sichtbar. Bitte nur eintragen, was für die Planung nötig ist – keine sensiblen Daten wie Gesundheitsinfos.</p>
        <ErrorText>{error}</ErrorText>
        <Button type="submit" className="w-full" disabled={busy}>Speichern</Button>
      </form>
    </Sheet>
  )
}
