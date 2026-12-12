import type { Expense, ExpenseShare, Settlement } from './types'

/** Saldo je Person in Cent: positiv = bekommt Geld, negativ = schuldet Geld */
export function balances(userIds: string[], expenses: Expense[], shares: ExpenseShare[], settlements: Settlement[]) {
  const b: Record<string, number> = Object.fromEntries(userIds.map((u) => [u, 0]))
  const add = (u: string, v: number) => { b[u] = (b[u] ?? 0) + v }
  for (const x of expenses) add(x.paid_by, x.amount_cents)
  for (const s of shares) add(s.user_id, -s.share_cents)
  for (const s of settlements) { add(s.from_user, s.amount_cents); add(s.to_user, -s.amount_cents) }
  return b
}

/** Möglichst wenige Überweisungen, damit alle bei 0 landen (Greedy) */
export function suggestTransfers(bal: Record<string, number>) {
  const debtors = Object.entries(bal).filter(([, v]) => v < 0).map(([u, v]) => ({ u, v: -v })).sort((a, b) => b.v - a.v)
  const creditors = Object.entries(bal).filter(([, v]) => v > 0).map(([u, v]) => ({ u, v })).sort((a, b) => b.v - a.v)
  const out: { from: string; to: string; amount: number }[] = []
  let i = 0, j = 0
  while (i < debtors.length && j < creditors.length) {
    const amount = Math.min(debtors[i].v, creditors[j].v)
    if (amount > 0) out.push({ from: debtors[i].u, to: creditors[j].u, amount })
    debtors[i].v -= amount
    creditors[j].v -= amount
    if (debtors[i].v === 0) i++
    if (creditors[j].v === 0) j++
  }
  return out
}

/** Betrag gleichmäßig aufteilen, Rest-Cents auf die ersten verteilen */
export function splitEqual(amount: number, userIds: string[]) {
  const base = Math.floor(amount / userIds.length)
  let rest = amount - base * userIds.length
  return userIds.map((user_id) => ({ user_id, share_cents: base + (rest-- > 0 ? 1 : 0) }))
}
