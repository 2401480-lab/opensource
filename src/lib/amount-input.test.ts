import {
  amountPlaceholder,
  displayAmountInput,
  readAmountInput,
} from './amount-input'

const KRW = { decimal_digits: 0 }
const EUR = { decimal_digits: 2 }

describe('amount input', () => {
  it('adds thousands separators for currencies without decimals', () => {
    expect(displayAmountInput('12000', KRW)).toBe('12,000')
    expect(displayAmountInput('1234567', KRW)).toBe('1,234,567')
    expect(displayAmountInput('-5000', KRW)).toBe('-5,000')
    expect(displayAmountInput('999', KRW)).toBe('999')
    expect(displayAmountInput('', KRW)).toBe('')
    expect(displayAmountInput(4000, KRW)).toBe('4,000')
    expect(displayAmountInput('12,000', KRW)).toBe('12,000')
  })

  it('leaves other currencies as typed', () => {
    expect(displayAmountInput('12000.5', EUR)).toBe('12000.5')
    expect(displayAmountInput('12,5', EUR)).toBe('12,5')
  })

  it('reads back without separators', () => {
    expect(readAmountInput('12,000', KRW)).toBe('12000')
    expect(readAmountInput('12,5', EUR)).toBe('12,5')
  })

  it('uses a placeholder that matches the currency', () => {
    expect(amountPlaceholder(KRW)).toBe('0')
    expect(amountPlaceholder(EUR)).toBe('0.00')
    expect(amountPlaceholder({ decimal_digits: 3 })).toBe('0.000')
    expect(amountPlaceholder(undefined)).toBe('0.00')
  })
})
