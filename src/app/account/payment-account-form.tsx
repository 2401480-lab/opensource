'use client'

import {
  PaymentDetailsFields,
  PaymentDetailsValues,
} from '@/components/payment-details-fields'
import { Button } from '@/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { paymentAccountSchema } from '@/lib/payment-account'
import { trpc } from '@/trpc/client'
import { Loader2, ShieldCheck } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { useEffect, useState } from 'react'

const empty: PaymentDetailsValues = {
  bankName: '',
  accountNumber: '',
  accountHolder: '',
  payLink: '',
}

/** "정산 받을 계좌": entered once, used in every group the member is in. */
export function PaymentAccountForm() {
  const t = useTranslations('PaymentAccount')
  const utils = trpc.useUtils()
  const { data, isLoading } = trpc.account.paymentAccount.useQuery()
  const { mutateAsync, isPending } =
    trpc.account.updatePaymentAccount.useMutation()
  const [values, setValues] = useState<PaymentDetailsValues>(empty)
  const [status, setStatus] = useState<'idle' | 'saved' | string>('idle')

  useEffect(() => {
    if (data)
      setValues({
        bankName: data.bankName ?? '',
        accountNumber: data.accountNumber ?? '',
        accountHolder: data.accountHolder ?? '',
        payLink: data.payLink ?? '',
      })
  }, [data])

  if (isLoading) return <Loader2 className="w-5 h-5 m-4 animate-spin" />

  const save = async (next: PaymentDetailsValues) => {
    const parsed = paymentAccountSchema.safeParse(next)
    if (!parsed.success) {
      setStatus(parsed.error.issues[0]?.message ?? 'error')
      return
    }
    try {
      await mutateAsync(next)
      await utils.account.paymentAccount.invalidate()
      await utils.groups.paymentAccount.invalidate()
      setStatus('saved')
    } catch {
      setStatus('error')
    }
  }

  const errorKey =
    status === 'idle' || status === 'saved'
      ? null
      : [
            'INVALID_ACCOUNT_NUMBER',
            'INVALID_PAY_LINK',
            'BANK_AND_NUMBER_TOGETHER',
          ].includes(status)
        ? status
        : 'error'

  return (
    <Card data-testid="payment-account">
      <CardHeader>
        <CardTitle>{t('title')}</CardTitle>
        <CardDescription>{t('description')}</CardDescription>
      </CardHeader>
      <form
        onSubmit={async (event) => {
          event.preventDefault()
          await save(values)
        }}
      >
        <CardContent className="flex flex-col gap-4">
          <PaymentDetailsFields
            idPrefix="my-account"
            values={values}
            withPayLink
            onChange={(next) => {
              setValues(next)
              setStatus('idle')
            }}
          />
          <p className="flex gap-2 text-xs text-muted-foreground rounded-md bg-muted/50 p-3">
            <ShieldCheck className="w-4 h-4 flex-shrink-0" />
            <span>{t('privacy')}</span>
          </p>
          {status === 'saved' && (
            <p role="status" className="text-sm text-primary">
              {t('saved')}
            </p>
          )}
          {errorKey && (
            <p role="alert" className="text-sm text-destructive">
              {t(`errors.${errorKey}`)}
            </p>
          )}
        </CardContent>
        <CardFooter className="flex gap-2 justify-between">
          <Button type="submit" disabled={isPending}>
            {isPending && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
            {t('save')}
          </Button>
          {data && (
            <Button
              type="button"
              variant="ghost"
              disabled={isPending}
              onClick={async () => {
                setValues(empty)
                await save(empty)
              }}
            >
              {t('remove')}
            </Button>
          )}
        </CardFooter>
      </form>
    </Card>
  )
}
