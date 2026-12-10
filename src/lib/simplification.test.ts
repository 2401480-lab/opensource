import { explainSimplification } from './simplification'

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

  it('explains a combined transfer between three people', () => {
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
          via: true,
        },
      ],
      transfersBefore: 2,
      transfersAfter: 1,
    })
  })

  it('does not say who pays whom when the transfers do not show it', () => {
    const result = explainSimplification(
      'me',
      [
        { participantId: 'host', net: -30000 },
        { participantId: 'minsu', net: 2000 },
      ],
      [
        { from: 'me', to: 'host', amount: 28000 },
        // Minsu's money goes to someone else.
        { from: 'minsu', to: 'jiho', amount: 5000 },
      ],
    )
    expect(result?.shifts).toEqual([
      {
        from: 'minsu',
        to: 'host',
        amount: 2000,
        kind: 'receive-send',
        via: false,
      },
    ])
  })

  it('does not claim a transfer smaller than the shifted amount', () => {
    const result = explainSimplification(
      'me',
      [
        { participantId: 'host', net: -30000 },
        { participantId: 'minsu', net: 2000 },
      ],
      [
        { from: 'me', to: 'host', amount: 28000 },
        { from: 'minsu', to: 'host', amount: 1000 },
      ],
    )
    expect(result?.shifts[0].via).toBe(false)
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
    expect(result?.shifts).toEqual([
      {
        from: 'jiho',
        to: 'host',
        amount: 3000,
        kind: 'receive-send',
        via: true,
      },
      {
        from: 'minsu',
        to: 'host',
        amount: 2000,
        kind: 'receive-send',
        via: true,
      },
    ])
    expect(result?.transfersBefore).toBe(3)
    expect(result?.transfersAfter).toBe(1)
  })

  it('explains receiving from someone else instead', () => {
    // Minsu owes me 2,000 but the transfers have Jiho pay me 7,000 instead
    // of 5,000: Minsu pays Jiho.
    const result = explainSimplification(
      'me',
      [
        { participantId: 'minsu', net: 2000 },
        { participantId: 'jiho', net: 5000 },
      ],
      [
        { from: 'jiho', to: 'me', amount: 7000 },
        { from: 'minsu', to: 'jiho', amount: 2000 },
      ],
    )
    expect(result?.shifts).toEqual([
      {
        from: 'minsu',
        to: 'jiho',
        amount: 2000,
        kind: 'receive-receive',
        via: true,
      },
    ])
  })

  it('explains sending more to one person and getting more from another', () => {
    // Per person nothing; the transfers route Jiho's debt to Minsu through me.
    const result = explainSimplification(
      'me',
      [],
      [
        { from: 'jiho', to: 'me', amount: 4000 },
        { from: 'me', to: 'minsu', amount: 4000 },
      ],
    )
    expect(result?.shifts).toEqual([
      {
        from: 'minsu',
        to: 'jiho',
        amount: 4000,
        kind: 'send-receive',
        via: false,
      },
    ])
    expect(result?.transfersBefore).toBe(0)
    expect(result?.transfersAfter).toBe(2)
  })
})
