'use client'

import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useTranslations } from 'next-intl'

export const BANKS = [
  '국민',
  '신한',
  '우리',
  '하나',
  '농협',
  '기업',
  '카카오뱅크',
  '토스뱅크',
  '케이뱅크',
  '새마을금고',
  '우체국',
  '신협',
  '수협',
  'SC제일',
  '씨티',
  '부산',
  '대구',
  '광주',
  '전북',
  '경남',
  '제주',
]

export type PaymentDetailsValues = {
  bankName: string
  accountNumber: string
  accountHolder: string
  payLink?: string
}

/**
 * Bank, number, holder (and optionally a payment link): the same fields for
 * a member's own account and a group's fund account.
 */
export function PaymentDetailsFields({
  idPrefix,
  values,
  onChange,
  withPayLink,
}: {
  idPrefix: string
  values: PaymentDetailsValues
  onChange: (values: PaymentDetailsValues) => void
  withPayLink?: boolean
}) {
  const t = useTranslations('PaymentAccount')
  const set =
    (key: keyof PaymentDetailsValues) =>
    (event: React.ChangeEvent<HTMLInputElement>) =>
      onChange({ ...values, [key]: event.target.value })

  return (
    <div className="flex flex-col gap-4">
      <div className="grid gap-4 sm:grid-cols-[10rem_1fr]">
        <div className="flex flex-col gap-2">
          <Label htmlFor={`${idPrefix}-bank`}>{t('bank')}</Label>
          <Input
            id={`${idPrefix}-bank`}
            className="text-base"
            list={`${idPrefix}-banks`}
            maxLength={30}
            placeholder={t('bankPlaceholder')}
            value={values.bankName}
            onChange={set('bankName')}
          />
          <datalist id={`${idPrefix}-banks`}>
            {BANKS.map((bank) => (
              <option key={bank} value={bank} />
            ))}
          </datalist>
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor={`${idPrefix}-number`}>{t('number')}</Label>
          <Input
            id={`${idPrefix}-number`}
            className="text-base"
            inputMode="numeric"
            maxLength={40}
            placeholder="123-456-789012"
            value={values.accountNumber}
            onChange={set('accountNumber')}
          />
        </div>
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor={`${idPrefix}-holder`}>{t('holder')}</Label>
        <Input
          id={`${idPrefix}-holder`}
          className="text-base"
          maxLength={30}
          value={values.accountHolder}
          onChange={set('accountHolder')}
        />
      </div>
      {withPayLink && (
        <div className="flex flex-col gap-2">
          <Label htmlFor={`${idPrefix}-link`}>{t('payLink')}</Label>
          <Input
            id={`${idPrefix}-link`}
            className="text-base"
            type="url"
            inputMode="url"
            maxLength={300}
            placeholder="https://qr.kakaopay.com/..."
            value={values.payLink ?? ''}
            onChange={set('payLink')}
          />
          <p className="text-xs text-muted-foreground">{t('payLinkHint')}</p>
        </div>
      )}
    </div>
  )
}
