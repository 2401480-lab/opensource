import type { Currency } from '@/lib/currency'

/**
 * Amount fields show thousands separators while typing (12,000 rather than
 * 12000) for currencies without decimals, such as KRW. Elsewhere a comma may
 * be a decimal separator, so those fields are left as typed.
 */
export function groupsDigits(
  currency?: Pick<Currency, 'decimal_digits'> | null,
) {
  return !!currency && currency.decimal_digits === 0
}

/** The value to show in an amount field. */
export function displayAmountInput(
  value: string | number | null | undefined,
  currency?: Pick<Currency, 'decimal_digits'> | null,
) {
  const text = value === null || value === undefined ? '' : String(value)
  if (!groupsDigits(currency)) return text
  const raw = text.replace(/,/g, '')
  const match = /^(-?)(\d+)(.*)$/.exec(raw)
  if (!match) return raw
  const [, sign, digits, rest] = match
  return sign + digits.replace(/\B(?=(\d{3})+(?!\d))/g, ',') + rest
}

/** What the user typed, without the separators the field added. */
export function readAmountInput(
  value: string,
  currency?: Pick<Currency, 'decimal_digits'> | null,
) {
  return groupsDigits(currency) ? value.replace(/,/g, '') : value
}

/** Placeholder: "0" for currencies without decimals, "0.00" otherwise. */
export function amountPlaceholder(
  currency?: Pick<Currency, 'decimal_digits'> | null,
) {
  if (!currency) return '0.00'
  if (currency.decimal_digits === 0) return '0'
  return (0).toFixed(currency.decimal_digits)
}
