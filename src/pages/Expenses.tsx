import { useState, type FormEvent } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useEvent } from '../lib/event'
import { useUserId } from '../lib/session'
import { useRows } from '../lib/useRows'
import { euro, fmtDate, parseEuro, todayLocal } from '../lib/format'
import { deleteError } from '../lib/db'
import { balances, splitEqual, suggestTransfers } from '../lib/settle'
import type { Expense, ExpenseShare, Settlement } from '../lib/types'
import { Button, Card, Empty, ErrorText, Input, PageHeader, Select, Sheet } from '../ui'

export default function ExpensesPage() {
  const { event, members, name, isOrganizer, profiles } = useEvent()
  const userId = useUserId()
  const { rows: expenses, reload: reloadX } = useRows<Expense>('expenses', event.id, { column: 'spent_on', ascending: false })
  const { rows: shares, reload: reloadS } = useRows<ExpenseShare>('expense_shares', event.id)
  const { rows: settlements, reload: reloadT } = useRows<Settlement>('settlements', event.id, { column: 'created_at', ascending: false })
  const location = useLocation()
  const navigate = useNavigate()
  const prefill = (location.state as { prefill?: { title: string; amount_cents: number | null } } | null)?.prefill
  const [adding, setAdding] = useState(Boolean(prefill))
  const closeAdd = () => { setAdding(false); if (prefill) navigate('.', { replace: true, state: null }) }
  const [editing, setEditing] = useState<Expense | null>(null)
  const [open, setOpen] = useState<string | null>(null)
  const reload = () => { reloadX(); reloadS(); reloadT() }

  const bal = balances(members.map((m) => m.user_id), expenses, shares, settlements)
  const transfers = suggestTransfers(bal)
  const total = expenses.reduce((s, x) => s + x.amount_cents, 0)
  const myShare = shares.filter((s) => s.user_id === userId).reduce((s, x) => s + x.share_cents, 0)

  async function markPaid(t: { from: string; to: string; amount: number }) {
    if (!confirm(`${name(t.from)} hat ${name(t.to)} ${euro(t.amount)} gezahlt?`)) return
    const { error } = await supabase.from('settlements').insert({ event_id: event.id, from_user: t.from, to_user: t.to, amount_cents: t.amount })
    if (error) alert(error.message)
    reload()
  }
  async function delExpense(x: Expense) {
    if (!confirm(`„${x.title}“ löschen?`)) return
    const err = deleteError(await supabase.from('expenses').delete().eq('id', x.id).select('id'))
    if (err) alert(err)
    reload()
  }
  async function delSettlement(s: Settlement) {
    if (!confirm('Diese Rückzahlung rückgängig machen?')) return
    const err = deleteError(await supabase.from('settlements').delete().eq('id', s.id).select('id'))
    if (err) alert(err)
    reload()
  }

  return (
    <div className="space-y-4">
      <PageHeader title="Kosten" action={<Button onClick={() => setAdding(true)}>+ Ausgabe</Button>} />

      <div className="grid grid-cols-2 gap-3">
        <Card><div className="text-xs text-gray-500">Gesamt</div><div className="text-xl font-bold">{euro(total)}</div></Card>
        <Card><div className="text-xs text-gray-500">Dein Anteil</div><div className="text-xl font-bold">{euro(myShare)}</div></Card>
      </div>

      <Card>
        <h2 className="mb-2 font-semibold">Wer schuldet wem?</h2>
        {transfers.length === 0 ? <p className="text-sm text-gray-600">Alles ausgeglichen 🎉</p> : (
          <ul className="space-y-2">
            {transfers.map((t) => (
              <li key={t.from + t.to} className={`flex items-center justify-between gap-2 rounded-xl p-2 ${t.from === userId || t.to === userId ? 'bg-baby-50' : ''}`}>
                <span className="text-sm"><b>{name(t.from)}</b> → <b>{name(t.to)}</b>: {euro(t.amount)}</span>
                <div className="flex shrink-0 items-center gap-1.5">
                  {t.from === userId && profiles[t.to]?.paypal_me && (
                    <a href={`https://paypal.me/${profiles[t.to].paypal_me}/${(t.amount / 100).toFixed(2)}EUR`} target="_blank" rel="noreferrer"
                      className="rounded-full bg-[#ffc439] px-2.5 py-1 text-xs font-semibold text-[#003087]">PayPal</a>
                  )}
                  {(t.from === userId || t.to === userId || isOrganizer) && (
                    <button onClick={() => markPaid(t)} className="rounded-full bg-green-100 px-2.5 py-1 text-xs text-green-800">Bezahlt ✓</button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
        <details className="mt-3 text-sm">
          <summary className="cursor-pointer text-baby-700">Salden aller</summary>
          <ul className="mt-2 space-y-1">
            {members.map((m) => (
              <li key={m.user_id} className="flex justify-between">
                <span>{name(m.user_id)}</span>
                <span className={bal[m.user_id] > 0 ? 'text-green-700' : bal[m.user_id] < 0 ? 'text-red-600' : 'text-gray-500'}>{euro(bal[m.user_id] ?? 0)}</span>
              </li>
            ))}
          </ul>
        </details>
      </Card>

      <h2 className="pt-2 font-semibold">Ausgaben</h2>
      {expenses.length === 0 ? <Empty>Noch keine Ausgaben. Wer etwas bezahlt hat, trägt es hier ein.</Empty> : (
        <Card className="!p-0">
          <ul className="divide-y divide-baby-50">
            {expenses.map((x) => {
              const xs = shares.filter((s) => s.expense_id === x.id)
              return (
                <li key={x.id} className="px-4 py-3">
                  <button className="flex w-full items-start justify-between gap-2 text-left" onClick={() => setOpen(open === x.id ? null : x.id)}>
                    <div className="min-w-0">
                      <div className="font-medium">{x.title}</div>
                      <div className="text-xs text-gray-500">{name(x.paid_by)} hat bezahlt · {fmtDate(x.spent_on)} · {xs.length} Pers.</div>
                    </div>
                    <div className="shrink-0 font-semibold">{euro(x.amount_cents)}</div>
                  </button>
                  {open === x.id && (
                    <div className="mt-2 rounded-xl bg-baby-50 p-2 text-sm">
                      {xs.map((s) => <div key={s.user_id} className="flex justify-between"><span>{name(s.user_id)}</span><span>{euro(s.share_cents)}</span></div>)}
                      {(x.created_by === userId || isOrganizer) && (
                        <div className="mt-2 flex gap-4">
                          <button onClick={() => setEditing(x)} className="text-baby-700 underline">Bearbeiten</button>
                          <button onClick={() => delExpense(x)} className="text-red-600 underline">Löschen</button>
                        </div>
                      )}
                    </div>
                  )}
                </li>
              )
            })}
          </ul>
        </Card>
      )}

      {settlements.length > 0 && (
        <>
          <h2 className="pt-2 font-semibold">Rückzahlungen</h2>
          <Card className="!p-0">
            <ul className="divide-y divide-baby-50 text-sm">
              {settlements.map((s) => (
                <li key={s.id} className="flex items-center justify-between gap-2 px-4 py-2.5">
                  <span>{name(s.from_user)} → {name(s.to_user)}: <b>{euro(s.amount_cents)}</b></span>
                  {(s.created_by === userId || isOrganizer) && <button onClick={() => delSettlement(s)} className="text-xs text-gray-500 underline">rückgängig</button>}
                </li>
              ))}
            </ul>
          </Card>
        </>
      )}

      {adding && <ExpenseForm prefill={prefill} onClose={closeAdd} onSaved={reload} />}
      {editing && <ExpenseForm expense={editing} shares={shares.filter((x) => x.expense_id === editing.id)} onClose={() => setEditing(null)} onSaved={reload} />}
    </div>
  )
}

function ExpenseForm({ expense, shares, prefill, onClose, onSaved }: {
  expense?: Expense; shares?: ExpenseShare[]; prefill?: { title: string; amount_cents: number | null }; onClose: () => void; onSaved: () => void
}) {
  const { event, members, name } = useEvent()
  const userId = useUserId()
  const toInput = (c: number) => (c / 100).toFixed(2).replace('.', ',')
  const isCustomSplit = !!expense && !!shares?.length && shares.some((x) => Math.abs(x.share_cents - expense.amount_cents / shares.length) >= 1)
  const [title, setTitle] = useState(expense?.title ?? prefill?.title ?? '')
  const [amount, setAmount] = useState(expense ? toInput(expense.amount_cents) : prefill?.amount_cents ? toInput(prefill.amount_cents) : '')
  const [paidBy, setPaidBy] = useState(expense?.paid_by ?? userId)
  const [date, setDate] = useState(expense?.spent_on ?? todayLocal())
  const [selected, setSelected] = useState<string[]>(shares?.length ? shares.map((x) => x.user_id) : members.filter((m) => m.rsvp !== 'no').map((m) => m.user_id))
  const [custom, setCustom] = useState(isCustomSplit)
  const [customAmounts, setCustomAmounts] = useState<Record<string, string>>(
    isCustomSplit ? Object.fromEntries(shares!.map((x) => [x.user_id, toInput(x.share_cents)])) : {})
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const cents = parseEuro(amount) ?? 0
  const preview = selected.length ? splitEqual(cents, selected) : []
  const customSum = selected.reduce((s, u) => s + (parseEuro(customAmounts[u] ?? '') ?? 0), 0)

  async function save(e: FormEvent) {
    e.preventDefault()
    setError('')
    if (!title.trim()) { setError('Bitte eintragen, wofür.'); return }
    if (!cents) { setError('Bitte einen gültigen Betrag eingeben.'); return }
    if (custom && selected.some((u) => (customAmounts[u] ?? '').trim() && parseEuro(customAmounts[u]) === null)) {
      setError('Bitte bei allen Anteilen einen gültigen Betrag eingeben.'); return
    }
    if (!selected.length) { setError('Bitte mindestens eine Person auswählen.'); return }
    const sharesArr = custom
      ? selected.map((u) => ({ user_id: u, share_cents: parseEuro(customAmounts[u] ?? '') ?? 0 }))
      : preview
    if (custom && customSum !== cents) { setError(`Die Anteile ergeben ${euro(customSum)}, nicht ${euro(cents)}.`); return }
    setBusy(true)
    const { error } = expense
      ? await supabase.rpc('update_expense', {
        p_id: expense.id, p_title: title.trim(), p_amount: cents, p_paid_by: paidBy, p_spent_on: date || null, p_shares: sharesArr,
      })
      : await supabase.rpc('create_expense', {
        p_event: event.id, p_title: title.trim(), p_amount: cents, p_paid_by: paidBy, p_spent_on: date || null, p_shares: sharesArr,
      })
    setBusy(false)
    if (error) { setError(error.message); return }
    onSaved(); onClose()
  }

  const toggle = (u: string) => setSelected((s) => (s.includes(u) ? s.filter((x) => x !== u) : [...s, u]))

  return (
    <Sheet open onClose={onClose} title={expense ? 'Ausgabe bearbeiten' : 'Neue Ausgabe'}>
      <form onSubmit={save} className="space-y-3">
        <Input label="Wofür?" value={title} onChange={(e) => setTitle(e.target.value)} required placeholder="z. B. Ferienwohnung Anzahlung" />
        <div className="grid grid-cols-2 gap-3">
          <Input label="Betrag (€)" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} required placeholder="0,00" />
          <Input label="Datum" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        </div>
        <Select label="Bezahlt von" value={paidBy} onChange={(e) => setPaidBy(e.target.value)}>
          {members.map((m) => <option key={m.user_id} value={m.user_id}>{name(m.user_id)}</option>)}
        </Select>
        <div>
          <div className="mb-1 flex items-center justify-between">
            <span className="text-sm font-medium text-gray-700">Aufteilen auf</span>
            <button type="button" onClick={() => setCustom((c) => !c)} className="text-sm text-baby-700 underline">{custom ? 'Gleichmäßig' : 'Individuell'}</button>
          </div>
          <div className="space-y-1 rounded-xl bg-baby-50 p-2">
            {members.map((m) => {
              const on = selected.includes(m.user_id)
              return (
                <div key={m.user_id} className="flex items-center gap-2">
                  <label className="flex flex-1 items-center gap-2 py-1">
                    <input type="checkbox" checked={on} onChange={() => toggle(m.user_id)} className="h-5 w-5 accent-baby-400" />
                    {name(m.user_id)}
                  </label>
                  {on && (custom ? (
                    <input inputMode="decimal" aria-label={`Anteil ${name(m.user_id)}`} className="w-24 rounded-lg border border-baby-200 px-2 py-1 text-right text-base" placeholder="0,00"
                      value={customAmounts[m.user_id] ?? ''} onChange={(e) => setCustomAmounts((c) => ({ ...c, [m.user_id]: e.target.value }))} />
                  ) : <span className="text-sm text-gray-600">{euro(preview.find((p) => p.user_id === m.user_id)?.share_cents ?? 0)}</span>)}
                </div>
              )
            })}
          </div>
          <p className="mt-1 text-xs text-gray-500">Die Braut ist kein Mitglied – ihr Anteil verteilt sich dadurch automatisch auf alle Ausgewählten.</p>
        </div>
        <ErrorText>{error}</ErrorText>
        <Button type="submit" className="w-full" disabled={busy}>Speichern</Button>
      </form>
    </Sheet>
  )
}
