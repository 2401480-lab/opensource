import { z } from 'zod'

/**
 * Where to send money: a bank account and/or a payment link. Shared by a
 * member's own account (2단계) and a group's fund account (3단계).
 */

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((value) => (value === '' ? null : value))
    .nullable()
    .optional()
    .transform((value) => value ?? null)

/** Digits with optional dashes or spaces, as people type them. */
const accountNumber = z
  .string()
  .trim()
  .max(40)
  .refine((value) => value === '' || /^[0-9][0-9 -]{4,38}[0-9]$/.test(value), {
    message: 'INVALID_ACCOUNT_NUMBER',
  })
  .transform((value) => (value === '' ? null : value.replace(/\s+/g, '-')))
  .nullable()
  .optional()
  .transform((value) => value ?? null)

/** Only plain https links: never javascript:, data: or http:. */
export function isSafePayLink(value: string) {
  try {
    const url = new URL(value)
    return url.protocol === 'https:' && !url.username && !url.password
  } catch {
    return false
  }
}

const payLink = z
  .string()
  .trim()
  .max(300)
  .refine((value) => value === '' || isSafePayLink(value), {
    message: 'INVALID_PAY_LINK',
  })
  .transform((value) => (value === '' ? null : value))
  .nullable()
  .optional()
  .transform((value) => value ?? null)

export const bankAccountSchema = z
  .object({
    bankName: optionalText(30),
    accountNumber,
    accountHolder: optionalText(30),
  })
  .refine(
    (value) =>
      // A number needs a bank to be usable; a bank alone is meaningless.
      (value.accountNumber === null) === (value.bankName === null),
    { message: 'BANK_AND_NUMBER_TOGETHER' },
  )

export const paymentAccountSchema = z
  .object({
    bankName: optionalText(30),
    accountNumber,
    accountHolder: optionalText(30),
    payLink,
  })
  .refine(
    (value) => (value.accountNumber === null) === (value.bankName === null),
    { message: 'BANK_AND_NUMBER_TOGETHER' },
  )

export type PaymentAccountInput = z.input<typeof paymentAccountSchema>

export type PaymentDetails = {
  bankName: string | null
  accountNumber: string | null
  accountHolder: string | null
  payLink?: string | null
}

export function hasPaymentDetails(details: PaymentDetails | null | undefined) {
  return !!details && (!!details.accountNumber || !!details.payLink)
}

/** "123-45-678901" → "123-45-****01": enough to recognise, not to copy. */
export function maskAccountNumber(value: string) {
  const digits = value.replace(/\D/g, '').length
  if (digits <= 4) return value
  let seen = 0
  return value.replace(/\d/g, (digit) => {
    seen += 1
    return seen > digits - 6 && seen <= digits - 2 ? '*' : digit
  })
}
