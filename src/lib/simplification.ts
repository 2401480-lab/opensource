import type { Reimbursement } from '@/lib/balances'

/**
 * Why the suggested transfers differ from the per-person amounts of
 * "내 정산 상세".
 *
 * Per person, the member owes or is owed an amount (`before`). The suggested
 * transfers settle the whole group in fewer transfers, so with some people the
 * member ends up exchanging a different amount (`after`). The member's total
 * stays the same, so the differences add up to 0: every amount the member
 * gives up with one person is made up with another one. `shifts` pairs them,
 * and says, when the suggested transfers show it, that the first person sends
 * that money to the second one on the member's behalf.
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
   * receive-send: get less from `from`, send less to `to`.
   * receive-receive: get it from `to` instead of `from`.
   * send-send: send it to `from` instead of `to`.
   * send-receive: send more to `from`, get more from `to`.
   */
  kind: 'receive-send' | 'receive-receive' | 'send-send' | 'send-receive'
  /**
   * The suggested transfers include `from` paying `to` at least `amount`: the
   * money goes from `from` to `to` on the member's behalf.
   */
  via: boolean
}

export type Simplification = {
  /** Everyone whose amount with the member differs, or is not 0. */
  changes: SimplificationChange[]
  shifts: SimplificationShift[]
  /** Transfers the member would make per person, and actually makes. */
  transfersBefore: number
  transfersAfter: number
}

export function explainSimplification(
  me: string,
  /** Per-person amounts: + they owe the member, − the member owes them. */
  people: { participantId: string; net: number }[],
  /** All suggested transfers of the group. */
  reimbursements: Reimbursement[],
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

  // Pair what the member gives up with one person with what they make up
  // with another one, largest first.
  const byAmount = (a: { amount: number }, b: { amount: number }) =>
    b.amount - a.amount
  const less = changes
    .filter((c) => c.after < c.before)
    .map((c) => ({ ...c, amount: c.before - c.after }))
    .sort(byAmount)
  const more = changes
    .filter((c) => c.after > c.before)
    .map((c) => ({ ...c, amount: c.after - c.before }))
    .sort(byAmount)

  const shifts: SimplificationShift[] = []
  let i = 0
  let j = 0
  while (i < less.length && j < more.length) {
    const from = less[i]
    const to = more[j]
    const amount = Math.min(from.amount, to.amount)
    const kind = `${from.before > 0 ? 'receive' : 'send'}-${
      to.before < 0 ? 'send' : 'receive'
    }` as SimplificationShift['kind']
    // When the member stands between the two (send-receive), the money goes
    // through the member, not from one to the other.
    const via =
      kind !== 'send-receive' &&
      reimbursements.some(
        (r) =>
          r.from === from.participantId &&
          r.to === to.participantId &&
          r.amount >= amount,
      )
    shifts.push({
      from: from.participantId,
      to: to.participantId,
      amount,
      kind,
      via,
    })
    from.amount -= amount
    to.amount -= amount
    if (from.amount === 0) i++
    if (to.amount === 0) j++
  }

  return {
    changes,
    shifts,
    transfersBefore: changes.filter((c) => c.before !== 0).length,
    transfersAfter: changes.filter((c) => c.after !== 0).length,
  }
}
