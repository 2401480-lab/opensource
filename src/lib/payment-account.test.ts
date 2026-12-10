import {
  hasPaymentDetails,
  isSafePayLink,
  maskAccountNumber,
  paymentAccountSchema,
} from './payment-account'

describe('paymentAccountSchema', () => {
  it('accepts a bank account and turns blanks into null', () => {
    expect(
      paymentAccountSchema.parse({
        bankName: ' 국민 ',
        accountNumber: '123 45 678901',
        accountHolder: '',
        payLink: '',
      }),
    ).toEqual({
      bankName: '국민',
      accountNumber: '123-45-678901',
      accountHolder: null,
      payLink: null,
    })
  })

  it('accepts clearing everything', () => {
    expect(paymentAccountSchema.parse({})).toEqual({
      bankName: null,
      accountNumber: null,
      accountHolder: null,
      payLink: null,
    })
  })

  it('needs a bank with a number', () => {
    expect(
      paymentAccountSchema.safeParse({ accountNumber: '1234567890' }).success,
    ).toBe(false)
    expect(paymentAccountSchema.safeParse({ bankName: '국민' }).success).toBe(
      false,
    )
  })

  it('refuses letters in the number', () => {
    expect(
      paymentAccountSchema.safeParse({
        bankName: '국민',
        accountNumber: '12ab567890',
      }).success,
    ).toBe(false)
  })

  it('only takes https links', () => {
    for (const link of [
      'javascript:alert(1)',
      'http://example.com',
      'data:text/html,hi',
      'https://user:pw@example.com',
    ])
      expect(paymentAccountSchema.safeParse({ payLink: link }).success).toBe(
        false,
      )
    expect(isSafePayLink('https://qr.kakaopay.com/abc')).toBe(true)
  })
})

describe('maskAccountNumber', () => {
  it('hides the middle digits', () => {
    expect(maskAccountNumber('123-45-678901')).toBe('123-45-****01')
    expect(maskAccountNumber('1234')).toBe('1234')
  })
})

describe('hasPaymentDetails', () => {
  it('is true with a number or a link', () => {
    expect(hasPaymentDetails(null)).toBe(false)
    expect(
      hasPaymentDetails({
        bankName: null,
        accountNumber: null,
        accountHolder: null,
        payLink: 'https://toss.me/x',
      }),
    ).toBe(true)
  })
})
