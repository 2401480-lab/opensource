import type { Reimbursement } from '@/lib/balances'

/**
 * Why the suggested transfers differ from the per-person amounts of
 * "내 정산 상세", told as a few steps.
 *
 * Per person, the member owes or is owed an amount (`before`). The suggested
 * transfers settle the whole group in fewer transfers, so with some people the
 * member ends up exchanging a different amount (`after`). The member's total
 * stays the same, so the differences add up to 0: every amount the member
 * gives up with one person is made up with another one. `shifts` pairs them.
 *
 * Each shift is a debt handed over to someone else, which is always a fair
 * way to read it: nobody pays or gets more in total. When two other people
 * already owe each other (`owes`), the shift is that debt being settled
 * through the member, and `edge` says so, so the steps can show it.
 */

/** With one person: + they pay the member, − the member pays them. */
export type SimplificationChange = {
  participantId: string
  before: number
  after: number
}

export type SimplificationShift = {
  /** The person the member now gets less from (or sends more to). */
  from: string
  /** The person the member now sends less to (or gets more from). */
  to: string
  amount: number
  /**
   * receive-send: `from` pays `to` what the member owed `to`.
   * receive-receive: `to` pays the member instead of `from`.
   * send-send: the member pays `from` instead of `to`.
   * send-receive: `to` pays the member, who passes it on to `from`.
   */
  kind: 'receive-send' | 'receive-receive' | 'send-send' | 'send-receive'
  /**
   * What `to` already owes `from` per person, when this shift settles part of
   * it (never for receive-send, which needs none).
   */
  edge: number | null
}

export type Simplification = {
  /** Everyone whose amount with the member differs, or is not 0. */
  changes: SimplificationChange[]
  shifts: SimplificationShift[]
  /** Transfers the member would make per person, and actually makes. */
  transfersBefore: number
  transfersAfter: number
}

type Side = SimplificationChange & { amount: number }

export function explainSimplification(
  me: string,
  /** Per-person amounts: + they owe the member, − the member owes them. */
  people: { participantId: string; net: number }[],
  /** All suggested transfers of the group. */
  reimbursements: Reimbursement[],
  /** What one other person owes another, per person (never negative). */
  owes: (from: string, to: string) => number = () => 0,
): Simplification | null {
  const after = new Map<string, number>()
  for (const r of reimbursements) {
    if (r.to === me) after.set(r.from, (after.get(r.from) ?? 0) + r.amount)
    if (r.from === me) after.set(r.to, (after.get(r.to) ?? 0) - r.amount)
  }
  const before = new Map(people.map((p) => [p.participantId, p.net]))
  const ids = [...new Set([...before.keys(), ...after.keys()])]

  const changes = ids
    .map((participantId) => ({
      participantId,
      before: before.get(participantId) ?? 0,
      after: after.get(participantId) ?? 0,
    }))
    .filter((c) => c.before !== 0 || c.after !== 0)
  if (changes.every((c) => c.before === c.after)) return null

  const byAmount = (a: { amount: number }, b: { amount: number }) =>
    b.amount - a.amount
  const less: Side[] = changes
    .filter((c) => c.after < c.before)
    .map((c) => ({ ...c, amount: c.before - c.after }))
    .sort(byAmount)
  const more: Side[] = changes
    .filter((c) => c.after > c.before)
    .map((c) => ({ ...c, amount: c.after - c.before }))
    .sort(byAmount)

  const kindOf = (from: Side, to: Side) =>
    `${from.before > 0 ? 'receive' : 'send'}-${
      to.before < 0 ? 'send' : 'receive'
    }` as SimplificationShift['kind']

  // How much of a debt between two other people shifts already settle.
  const used = new Map<string, number>()
  const edgeLeft = (debtor: string, creditor: string) =>
    owes(debtor, creditor) - (used.get(`${debtor}>${creditor}`) ?? 0)

  const shifts: SimplificationShift[] = []
  const add = (from: Side, to: Side, amount: number, edge: boolean) => {
    const existing = shifts.find(
      (s) =>
        s.from === from.participantId &&
        s.to === to.participantId &&
        (s.edge !== null) === edge,
    )
    if (existing) existing.amount += amount
    else
      shifts.push({
        from: from.participantId,
        to: to.participantId,
        amount,
        kind: kindOf(from, to),
        edge: edge ? owes(to.participantId, from.participantId) : null,
      })
    if (edge) {
      const key = `${to.participantId}>${from.participantId}`
      used.set(key, (used.get(key) ?? 0) + amount)
    }
    from.amount -= amount
    to.amount -= amount
  }

  // First the pairs that tell a concrete story, largest first: the member's
  // own debts handed over, or a debt two other people already have.
  for (const from of less)
    for (const to of more) {
      if (from.amount === 0 || to.amount === 0) continue
      if (kindOf(from, to) === 'receive-send')
        add(from, to, Math.min(from.amount, to.amount), false)
      else {
        const amount = Math.min(
          from.amount,
          to.amount,
          edgeLeft(to.participantId, from.participantId),
        )
        if (amount > 0) add(from, to, amount, true)
      }
    }
  // Then whatever is left.
  for (const from of less)
    for (const to of more) {
      const amount = Math.min(from.amount, to.amount)
      if (amount > 0) add(from, to, amount, false)
    }

  return {
    changes,
    shifts,
    transfersBefore: changes.filter((c) => c.before !== 0).length,
    transfersAfter: changes.filter((c) => c.after !== 0).length,
  }
}
