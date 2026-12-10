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
import { bankAccountSchema } from '@/lib/payment-account'
import { trpc } from '@/trpc/client'
import { History, Loader2 } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { useEffect, useState } from 'react'
import { useCurrentGroup } from '../../current-group-context'

/** 회비 계좌: the group owner sets where members send the fee. */
export function FundAccountForm() {
  const t = useTranslations('FundAccount')
  const tAccount = useTranslations('PaymentAccount')
  const { groupId } = useCurrentGroup()
  const utils = trpc.useUtils()
  const { data: groupData } = trpc.groups.get.useQuery({ groupId })
  const { data } = trpc.groups.fund.get.useQuery({ groupId })
  const { mutateAsync, isPending } =
    trpc.groups.fund.updateAccount.useMutation()
  const [values, setValues] = useState<PaymentDetailsValues>({
    bankName: '',
    accountNumber: '',
    accountHolder: '',
  })
  const [status, setStatus] = useState<string>('idle')

  useEffect(() => {
    if (data)
      setValues({
        bankName: data.account.bankName ?? '',
        accountNumber: data.account.accountNumber ?? '',
        accountHolder: data.account.accountHolder ?? '',
      })
  }, [data])

  // The server refuses anyone but the owner; this only hides the form.
  if (!data || groupData?.me?.role !== 'OWNER') return null

  return (
    <Card data-testid="fund-account">
      <CardHeader>
        <CardTitle>{t('title')}</CardTitle>
        <CardDescription>{t('description')}</CardDescription>
      </CardHeader>
      <form
        onSubmit={async (event) => {
          event.preventDefault()
          const parsed = bankAccountSchema.safeParse(values)
          if (!parsed.success) {
            setStatus(parsed.error.issues[0]?.message ?? 'error')
            return
          }
          try {
            await mutateAsync({ groupId, ...values })
            await utils.groups.fund.invalidate()
            await utils.groups.activities.invalidate()
            setStatus('saved')
          } catch {
            setStatus('error')
          }
        }}
      >
        <CardContent className="flex flex-col gap-4">
          <PaymentDetailsFields
            idPrefix="fund-account"
            values={values}
            onChange={(next) => {
              setValues(next)
              setStatus('idle')
            }}
          />
          <p className="flex gap-2 text-xs text-muted-foreground rounded-md bg-muted/50 p-3">
            <History className="w-4 h-4 flex-shrink-0" />
            <span>{t('logged')}</span>
          </p>
          {status === 'saved' && (
            <p role="status" className="text-sm text-primary">
              {tAccount('saved')}
            </p>
          )}
          {status !== 'idle' && status !== 'saved' && (
            <p role="alert" className="text-sm text-destructive">
              {tAccount(
                `errors.${['INVALID_ACCOUNT_NUMBER', 'BANK_AND_NUMBER_TOGETHER'].includes(status) ? status : 'error'}`,
              )}
            </p>
          )}
        </CardContent>
        <CardFooter>
          <Button type="submit" disabled={isPending}>
            {isPending && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
            {tAccount('save')}
          </Button>
        </CardFooter>
      </form>
    </Card>
  )
}
