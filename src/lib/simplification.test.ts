import { explainSimplification } from './simplification'

/** Debts between other people, as `getPairwiseOwes` returns them. */
const debts =
  (list: [debtor: string, creditor: string, amount: number][]) =>
  (debtor: string, creditor: string) =>
    list.find(([d, c]) => d === debtor && c === creditor)?.[2] ?? 0

describe('explainSimplification', () => {
  it('returns nothing when the transfers match the per-person amounts', () => {
    expect(
      explainSimplification(
        'me',
        [
          { participantId: 'host', net: -30000 },
          { participantId: 'minsu', net: 0 },
        ],
        [{ from: 'me', to: 'host', amount: 30000 }],
      ),
    ).toBeNull()
  })

  it('hands what someone owes me over to the person I owe', () => {
    // I owe the host 30,000 and Minsu owes me 2,000: Minsu pays the host
    // instead, and I send 28,000.
    const result = explainSimplification(
      'me',
      [
        { participantId: 'host', net: -30000 },
        { participantId: 'minsu', net: 2000 },
      ],
      [
        { from: 'me', to: 'host', amount: 28000 },
        { from: 'minsu', to: 'host', amount: 12000 },
      ],
    )
    expect(result).toEqual({
      changes: [
        { participantId: 'host', before: -30000, after: -28000 },
        { participantId: 'minsu', before: 2000, after: 0 },
      ],
      shifts: [
        {
          from: 'minsu',
          to: 'host',
          amount: 2000,
          kind: 'receive-send',
          edge: null,
        },
      ],
      transfersBefore: 2,
      transfersAfter: 1,
    })
  })

  it('pairs several people, largest first', () => {
    // I owe the host 30,000; Minsu owes me 2,000 and Jiho 3,000. Both pay
    // the host, I send 25,000.
    const result = explainSimplification(
      'me',
      [
        { participantId: 'host', net: -30000 },
        { participantId: 'minsu', net: 2000 },
        { participantId: 'jiho', net: 3000 },
      ],
      [
        { from: 'me', to: 'host', amount: 25000 },
        { from: 'jiho', to: 'host', amount: 3000 },
        { from: 'minsu', to: 'host', amount: 2000 },
      ],
    )
    expect(result?.shifts.map((s) => [s.from, s.to, s.amount])).toEqual([
      ['jiho', 'host', 3000],
      ['minsu', 'host', 2000],
    ])
    expect(result?.transfersBefore).toBe(3)
    expect(result?.transfersAfter).toBe(1)
  })

  it('uses a debt between two other people when there is one', () => {
    // Suyeong owes me 26,000 and the tester 18,000, and the tester owes
    // Suyeong 1,000: the tester pays me that 1,000 instead.
    const result = explainSimplification(
      'me',
      [
        { participantId: 'suyeong', net: 26000 },
        { participantId: 'tester', net: 18000 },
      ],
      [
        { from: 'suyeong', to: 'me', amount: 25000 },
        { from: 'tester', to: 'me', amount: 19000 },
      ],
      debts([['tester', 'suyeong', 1000]]),
    )
    expect(result?.shifts).toEqual([
      {
        from: 'suyeong',
        to: 'tester',
        amount: 1000,
        kind: 'receive-receive',
        edge: 1000,
      },
    ])
  })

  it('uses no more of that debt than there is', () => {
    const result = explainSimplification(
      'me',
      [
        { participantId: 'suyeong', net: 26000 },
        { participantId: 'tester', net: 18000 },
      ],
      [
        { from: 'suyeong', to: 'me', amount: 23000 },
        { from: 'tester', to: 'me', amount: 21000 },
      ],
      debts([['tester', 'suyeong', 1000]]),
    )
    expect(result?.shifts).toEqual([
      {
        from: 'suyeong',
        to: 'tester',
        amount: 1000,
        kind: 'receive-receive',
        edge: 1000,
      },
      {
        from: 'suyeong',
        to: 'tester',
        amount: 2000,
        kind: 'receive-receive',
        edge: null,
      },
    ])
  })

  it('prefers the pair that has a debt between them', () => {
    // I get 1,000 less from Minsu and 1,000 more from each of Jiho and the
    // tester; only the tester owes Minsu.
    const result = explainSimplification(
      'me',
      [
        { participantId: 'minsu', net: 5000 },
        { participantId: 'jiho', net: 1000 },
        { participantId: 'tester', net: 1000 },
      ],
      [
        { from: 'minsu', to: 'me', amount: 3000 },
        { from: 'jiho', to: 'me', amount: 2000 },
        { from: 'tester', to: 'me', amount: 2000 },
      ],
      debts([['tester', 'minsu', 1000]]),
    )
    expect(result?.shifts).toEqual([
      {
        from: 'minsu',
        to: 'tester',
        amount: 1000,
        kind: 'receive-receive',
        edge: 1000,
      },
      {
        from: 'minsu',
        to: 'jiho',
        amount: 1000,
        kind: 'receive-receive',
        edge: null,
      },
    ])
  })

  it('routes a debt between two other people through me', () => {
    // Per person nothing; Jiho owes Minsu 4,000 and the transfers send it
    // through me.
    const result = explainSimplification(
      'me',
      [],
      [
        { from: 'jiho', to: 'me', amount: 4000 },
        { from: 'me', to: 'minsu', amount: 4000 },
      ],
      debts([['jiho', 'minsu', 4000]]),
    )
    expect(result?.shifts).toEqual([
      {
        from: 'minsu',
        to: 'jiho',
        amount: 4000,
        kind: 'send-receive',
        edge: 4000,
      },
    ])
    expect(result?.transfersBefore).toBe(0)
    expect(result?.transfersAfter).toBe(2)
  })

  it('sends to someone else instead', () => {
    // I owe Minsu 3,000 and Jiho 2,000, and Minsu owes Jiho 1,000: I pay
    // Jiho 1,000 more and Minsu 1,000 less.
    const result = explainSimplification(
      'me',
      [
        { participantId: 'minsu', net: -3000 },
        { participantId: 'jiho', net: -2000 },
      ],
      [
        { from: 'me', to: 'minsu', amount: 2000 },
        { from: 'me', to: 'jiho', amount: 3000 },
      ],
      debts([['minsu', 'jiho', 1000]]),
    )
    expect(result?.shifts).toEqual([
      {
        from: 'jiho',
        to: 'minsu',
        amount: 1000,
        kind: 'send-send',
        edge: 1000,
      },
    ])
  })
})
