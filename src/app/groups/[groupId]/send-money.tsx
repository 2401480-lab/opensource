'use client'

import { PaymentDetailsCard } from '@/components/payment-details-card'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog'
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
  DrawerTrigger,
} from '@/components/ui/drawer'
import { useToast } from '@/components/ui/use-toast'
import { copyText } from '@/lib/copy-text'
import { useMediaQuery } from '@/lib/hooks'
import { hasPaymentDetails } from '@/lib/payment-account'
import { formatCurrency, getCurrencyFromGroup } from '@/lib/utils'
import { trpc } from '@/trpc/client'
import { Info, Loader2, Megaphone, Send } from 'lucide-react'
import { useLocale, useTranslations } from 'next-intl'
import Link from 'next/link'
import { useState, type ReactNode } from 'react'
import { useCurrentGroup } from './current-group-context'

function today() {
  const now = new Date()
  return new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()))
}

/**
 * "Send money" from wherever the member sees what they owe (the settlement
 * detail, the settle-up tab): one sheet that says whom to pay and how much,
 * and records "I sent it" in one tap once they have paid in their own
 * banking app. The recipient then confirms, as with the full form, which
 * stays one link away for a different amount, date, note or proof.
 */
export function SendMoneyButton({
  to,
  amount,
  size = 'sm',
  className,
}: {
  /** Recipient participant. */
  to: string
  /** Suggested amount, in minor units. */
  amount: number
  size?: 'sm' | 'default'
  className?: string
}) {
  const t = useTranslations('SendMoney')
  const isDesktop = useMediaQuery('(min-width: 640px)')
  const [open, setOpen] = useState(false)
  const { group } = useCurrentGroup()
  const name = group?.participants.find((p) => p.id === to)?.name ?? ''

  const trigger = (
    <Button size={size} className={className} data-testid="send-money">
      <Send className="w-4 h-4 mr-1.5" />
      {t('button')}
    </Button>
  )
  const title = t('title', { name })
  const content = (
    <SendMoneyContent to={to} amount={amount} onDone={() => setOpen(false)} />
  )

  if (isDesktop)
    return (
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogTrigger asChild>{trigger}</DialogTrigger>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{title}</DialogTitle>
            <DialogDescription>{t('description')}</DialogDescription>
          </DialogHeader>
          {content}
        </DialogContent>
      </Dialog>
    )
  return (
    <Drawer open={open} onOpenChange={setOpen}>
      <DrawerTrigger asChild>{trigger}</DrawerTrigger>
      <DrawerContent>
        <DrawerHeader className="text-left">
          <DrawerTitle>{title}</DrawerTitle>
          <DrawerDescription>{t('description')}</DrawerDescription>
        </DrawerHeader>
        <div className="px-4 pb-6">{content}</div>
      </DrawerContent>
    </Drawer>
  )
}

function SendMoneyContent({
  to,
  amount,
  onDone,
}: {
  to: string
  amount: number
  onDone: () => void
}) {
  const t = useTranslations('SendMoney')
  const tErrors = useTranslations('Settlements.Errors')
  const locale = useLocale()
  const { toast } = useToast()
  const utils = trpc.useUtils()
  const { groupId, group } = useCurrentGroup()
  const { mutateAsync, isPending } =
    trpc.groups.settlements.request.useMutation()
  const { data: payTo, isLoading: accountLoading } =
    trpc.groups.paymentAccount.useQuery({ groupId, participantId: to })
  const account = payTo?.account
  if (!group) return null

  const money = (value: number) =>
    formatCurrency(getCurrencyFromGroup(group), value, locale)
  const name = group.participants.find((p) => p.id === to)?.name ?? ''

  return (
    <div className="flex flex-col gap-4 text-sm">
      <div className="rounded-lg border p-3 flex items-baseline justify-between gap-3">
        <span className="text-muted-foreground">{t('amountLabel')}</span>
        <span
          className="text-xl font-bold tabular-nums"
          data-testid="send-money-amount"
        >
          {money(amount)}
        </span>
      </div>

      <ol className="flex flex-col gap-3">
        <Step n={1}>
          <p>{t('step1', { name })}</p>
          {accountLoading ? (
            <Loader2 className="w-4 h-4 animate-spin text-muted-foreground" />
          ) : hasPaymentDetails(account) ? (
            <div className="mt-1">
              <PaymentDetailsCard
                details={account!}
                label={t('accountOf', { name })}
              />
            </div>
          ) : (
            <div
              className="mt-1 rounded-md bg-muted/50 p-2 text-xs text-muted-foreground flex flex-col gap-2"
              data-testid="no-account"
            >
              <span>
                {payTo?.linked
                  ? t('noAccount', { name })
                  : t('notJoined', { name })}
              </span>
              {payTo?.linked && <AskAccountButton name={name} />}
            </div>
          )}
        </Step>
        <Step n={2}>
          <p>{t('step2')}</p>
          <Button
            className="mt-2 w-full"
            disabled={isPending}
            data-testid="send-money-confirm"
            onClick={async () => {
              try {
                await mutateAsync({
                  groupId,
                  toParticipantId: to,
                  amount,
                  paidAt: today(),
                })
                await Promise.all([
                  utils.groups.settlements.invalidate(),
                  utils.groups.balances.invalidate(),
                  utils.groups.activities.invalidate(),
                ])
                toast({ description: t('done', { name }) })
                onDone()
              } catch (error) {
                const code =
                  error && typeof error === 'object' && 'message' in error
                    ? String(error.message)
                    : ''
                toast({
                  description: tErrors.has(code)
                    ? tErrors(code)
                    : tErrors('generic'),
                  variant: 'destructive',
                })
              }
            }}
          >
            {isPending && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
            {t('confirm', { amount: money(amount) })}
          </Button>
          <Link
            href={`/groups/${groupId}/settlements/new?to=${to}&amount=${amount}`}
            className="mt-2 block text-center text-xs text-muted-foreground underline underline-offset-2"
          >
            {t('moreOptions')}
          </Link>
        </Step>
      </ol>

      <p className="flex gap-2 text-xs rounded-md bg-muted/50 p-3 text-muted-foreground">
        <Info className="w-4 h-4 flex-shrink-0" />
        <span>{t('disclaimer', { name })}</span>
      </p>
    </div>
  )
}

/** Ask the recipient (in a chat app) to add where they want to be paid. */
function AskAccountButton({ name }: { name: string }) {
  const t = useTranslations('SendMoney')
  const { toast } = useToast()
  return (
    <Button
      type="button"
      size="sm"
      variant="outline"
      className="self-start"
      onClick={async () => {
        const url = `${window.location.origin}/account`
        const text = t('askAccountText', { name })
        if (navigator.share) {
          try {
            await navigator.share({ text, url })
          } catch {
            // Closed by the user.
          }
          return
        }
        const copied = await copyText(`${text}\n${url}`)
        toast({ description: copied ? t('remindCopied') : `${text}\n${url}` })
      }}
    >
      {t('askAccount')}
    </Button>
  )
}

function Step({ n, children }: { n: number; children: ReactNode }) {
  return (
    <li className="flex gap-3">
      <span className="flex h-6 w-6 flex-shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-medium text-primary">
        {n}
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">{children}</div>
    </li>
  )
}

/**
 * For the member who is owed money: share a short reminder (to a chat app,
 * through the phone's share sheet, or copied) with what to send and a link
 * to the group. Nothing is sent by the server.
 */
export function RemindButton({
  from,
  amount,
}: {
  /** Who has to send the money. */
  from: string
  amount: number
}) {
  const t = useTranslations('SendMoney')
  const locale = useLocale()
  const { toast } = useToast()
  const { groupId, group } = useCurrentGroup()
  if (!group) return null
  const name = group.participants.find((p) => p.id === from)?.name ?? ''

  return (
    <Button
      size="sm"
      variant="outline"
      data-testid="remind"
      onClick={async () => {
        const url = `${window.location.origin}/groups/${groupId}/settlements`
        const text = t('remindText', {
          name,
          group: group.name,
          amount: formatCurrency(getCurrencyFromGroup(group), amount, locale),
        })
        if (navigator.share) {
          try {
            await navigator.share({ text, url })
          } catch {
            // Closed by the user: nothing to do.
          }
          return
        }
        const copied = await copyText(`${text}\n${url}`)
        toast({
          description: copied ? t('remindCopied') : `${text}\n${url}`,
        })
      }}
    >
      <Megaphone className="w-4 h-4 mr-1.5" />
      {t('remind')}
    </Button>
  )
}
