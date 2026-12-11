'use client'

import { Button } from '@/components/ui/button'
import { useToast } from '@/components/ui/use-toast'
import { trpc } from '@/trpc/client'
import { Clock, HandCoins, Loader2, Send } from 'lucide-react'
import { useTranslations } from 'next-intl'
import Link from 'next/link'
import { SendMoneyButton } from '../send-money'

type Pending = {
  id: string
  fromParticipantId: string
  toParticipantId: string
  amount: number
}

/**
 * The first thing on the settlement detail: one card per action that is
 * mine to take right now. Send to someone; wait for them (and cancel if it
 * was a mistake); confirm what someone says they sent me.
 */
export function TodoCards({
  me,
  groupId,
  toSend,
  pending,
  nameOf,
  money,
}: {
  me: string
  groupId: string
  toSend: { to: string; amount: number }[]
  pending: Pending[]
  nameOf: (id: string) => string
  money: (amount: number) => string
}) {
  const t = useTranslations('MyBalance.Todo')
  const tErrors = useTranslations('Settlements.Errors')
  const { toast } = useToast()
  const utils = trpc.useUtils()
  const respond = trpc.groups.settlements.respond.useMutation()

  const sentByMe = pending.filter((s) => s.fromParticipantId === me)
  const sentToMe = pending.filter((s) => s.toParticipantId === me)
  const send = toSend.filter(
    (r) => !sentByMe.some((s) => s.toParticipantId === r.to),
  )
  if (send.length + sentByMe.length + sentToMe.length === 0) return null

  const act = async (settlementId: string, action: 'confirm' | 'cancel') => {
    try {
      await respond.mutateAsync({ groupId, settlementId, action })
      await Promise.all([
        utils.groups.settlements.invalidate(),
        utils.groups.balances.invalidate(),
        utils.groups.activities.invalidate(),
      ])
      toast({ description: t(action === 'confirm' ? 'confirmed' : 'canceled') })
    } catch (error) {
      const code =
        error && typeof error === 'object' && 'message' in error
          ? String(error.message)
          : ''
      toast({
        description: tErrors.has(code) ? tErrors(code) : tErrors('generic'),
        variant: 'destructive',
      })
    }
  }
  const busy = respond.isPending

  return (
    <div
      className="flex flex-col gap-2 mt-2"
      data-testid="my-balance-todo-cards"
    >
      {sentToMe.map((s) => (
        <div
          key={s.id}
          className="rounded-lg bg-primary/10 p-3 flex flex-col gap-2"
          data-testid="todo-confirm"
        >
          <p className="flex items-center gap-2 font-medium text-primary">
            <HandCoins className="w-4 h-4" />
            {t('theySent', {
              name: nameOf(s.fromParticipantId),
              amount: money(s.amount),
            })}
          </p>
          <p className="text-xs text-muted-foreground">{t('theySentHint')}</p>
          <div className="flex flex-wrap gap-2">
            <Button
              size="sm"
              disabled={busy}
              onClick={() => act(s.id, 'confirm')}
            >
              {busy && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
              {t('received', { amount: money(s.amount) })}
            </Button>
            <Button size="sm" variant="ghost" asChild>
              <Link href={`/groups/${groupId}/settlements/${s.id}`}>
                {t('notReceived')}
              </Link>
            </Button>
          </div>
        </div>
      ))}

      {send.length > 1 && (
        <p
          className="text-sm font-medium text-destructive"
          data-testid="todo-send-summary"
        >
          {t('summary', {
            count: send.length,
            amount: money(send.reduce((sum, r) => sum + r.amount, 0)),
          })}
        </p>
      )}
      {send.map((r, index) => (
        <div
          key={r.to}
          className="rounded-lg bg-destructive/10 p-3 flex flex-col gap-2"
          data-testid="todo-send"
        >
          <p className="flex items-center gap-2 font-medium text-destructive">
            <Send className="w-4 h-4" />
            {send.length > 1 && (
              <span className="text-xs rounded-full bg-destructive/15 px-2 py-0.5 tabular-nums">
                {t('step', { index: index + 1, count: send.length })}
              </span>
            )}
            {t('send', { name: nameOf(r.to), amount: money(r.amount) })}
          </p>
          <p className="text-xs text-muted-foreground">
            {t('sendHint', { name: nameOf(r.to) })}
          </p>
          <SendMoneyButton
            to={r.to}
            amount={r.amount}
            size="default"
            className="w-full"
          />
        </div>
      ))}

      {sentByMe.map((s) => (
        <div
          key={s.id}
          className="rounded-lg border border-amber-300 bg-amber-50 dark:bg-amber-950 p-3 flex flex-col gap-2"
          data-testid="todo-waiting"
        >
          <p className="flex items-center gap-2 font-medium">
            <Clock className="w-4 h-4" />
            {t('waiting', {
              name: nameOf(s.toParticipantId),
              amount: money(s.amount),
            })}
          </p>
          <p className="text-xs text-muted-foreground">
            {t('waitingHint', { name: nameOf(s.toParticipantId) })}
          </p>
          {(() => {
            // A partial request: the rest is still mine to send, but only one
            // request per person can wait at a time, so say when it can go.
            const owed =
              toSend.find((r) => r.to === s.toParticipantId)?.amount ?? 0
            const left = owed - s.amount
            if (left <= 0) return null
            return (
              <p
                className="rounded-md bg-destructive/10 px-2 py-1.5 text-sm font-medium text-destructive"
                data-testid="todo-waiting-left"
              >
                {t('waitingLeft', {
                  name: nameOf(s.toParticipantId),
                  left: money(left),
                })}
              </p>
            )
          })()}
          <Button
            size="sm"
            variant="outline"
            className="self-start"
            disabled={busy}
            onClick={() => act(s.id, 'cancel')}
          >
            {t('cancel')}
          </Button>
        </div>
      ))}
    </div>
  )
}
