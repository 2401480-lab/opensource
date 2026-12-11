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
import { Input } from '@/components/ui/input'
import { useToast } from '@/components/ui/use-toast'
import { displayAmountInput, readAmountInput } from '@/lib/amount-input'
import { copyText } from '@/lib/copy-text'
import { useMediaQuery } from '@/lib/hooks'
import { hasPaymentDetails } from '@/lib/payment-account'
import {
  amountAsDecimal,
  amountAsMinorUnits,
  formatCurrency,
  getCurrencyFromGroup,
} from '@/lib/utils'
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
 * banking app. The amount starts at everything owed and can be lowered to
 * send part of it (what is left stays to be settled). The recipient then
 * confirms, as with the full form, which stays one link away for a
 * different date, note or proof.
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
  const currency = group ? getCurrencyFromGroup(group) : null
  // What the member types, in major units ("10000"); starts at the full amount.
  const [input, setInput] = useState(() =>
    currency ? String(amountAsDecimal(amount, currency)) : '',
  )
  // The record is made only after a second look at the amount, so a big
  // full-amount button cannot be pressed by mistake.
  const [confirming, setConfirming] = useState(false)
  if (!group || !currency) return null

  const money = (value: number) => formatCurrency(currency, value, locale)
  const name = group.participants.find((p) => p.id === to)?.name ?? ''
  const parsed = Number(input.replace(/,/g, ''))
  const chosen =
    input.trim() !== '' && Number.isFinite(parsed)
      ? amountAsMinorUnits(parsed, currency)
      : 0
  const invalid = chosen < 1 || chosen > amount
  const left = amount - chosen

  return (
    <div className="flex flex-col gap-4 text-sm">
      <div className="rounded-lg border p-3 flex flex-col gap-2">
        <div className="flex items-baseline justify-between gap-3">
          <span className="text-muted-foreground">{t('owedLabel')}</span>
          <span
            className="text-xl font-bold tabular-nums"
            data-testid="send-money-amount"
          >
            {money(amount)}
          </span>
        </div>
        <label className="flex flex-col gap-1">
          <span className="text-muted-foreground">{t('amountLabel')}</span>
          <Input
            inputMode="decimal"
            value={displayAmountInput(input, currency)}
            onChange={(e) => {
              setInput(readAmountInput(e.target.value, currency))
              setConfirming(false)
            }}
            onFocus={(e) => {
              const target = e.currentTarget
              setTimeout(() => target.select(), 1)
            }}
            data-testid="send-money-input"
            aria-invalid={invalid}
          />
        </label>
        <p
          className={
            invalid
              ? 'text-xs text-destructive'
              : 'text-xs text-muted-foreground'
          }
          data-testid="send-money-left"
        >
          {chosen > amount
            ? t('tooMuch', { amount: money(amount) })
            : chosen < 1
              ? t('enterAmount')
              : left > 0
                ? t('partial', { left: money(left) })
                : t('full')}
        </p>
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
          {!confirming ? (
            <Button
              className="mt-2 w-full"
              disabled={invalid}
              data-testid="send-money-check"
              onClick={() => setConfirming(true)}
            >
              {invalid
                ? t('checkAmount')
                : t('confirm', { amount: money(chosen) })}
            </Button>
          ) : (
            <div
              className="mt-2 rounded-lg border border-primary/40 bg-primary/5 p-3 flex flex-col gap-2"
              data-testid="send-money-review"
            >
              <p className="font-medium">
                {t('reviewTitle', { name, amount: money(chosen) })}
              </p>
              <p className="text-xs text-muted-foreground">
                {left > 0
                  ? t('reviewPartial', { left: money(left) })
                  : t('reviewFull')}
              </p>
              <div className="flex gap-2">
                <Button
                  className="flex-1"
                  disabled={isPending || invalid}
                  data-testid="send-money-confirm"
                  onClick={async () => {
                    try {
                      await mutateAsync({
                        groupId,
                        toParticipantId: to,
                        amount: chosen,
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
                  {isPending && (
                    <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                  )}
                  {t('reviewYes')}
                </Button>
                <Button
                  variant="outline"
                  disabled={isPending}
                  onClick={() => setConfirming(false)}
                >
                  {t('reviewBack')}
                </Button>
              </div>
            </div>
          )}
          <Link
            href={`/groups/${groupId}/settlements/new?to=${to}&amount=${invalid ? amount : chosen}`}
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
