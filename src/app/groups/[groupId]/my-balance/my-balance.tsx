'use client'

import { Button } from '@/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import type { LedgerItem, LedgerPerson } from '@/lib/my-ledger'
import {
  explainSimplification,
  type Simplification,
} from '@/lib/simplification'
import { formatCurrency, getCurrencyFromGroup } from '@/lib/utils'
import { trpc } from '@/trpc/client'
import { ArrowRight, ChevronRight } from 'lucide-react'
import { useLocale, useTranslations } from 'next-intl'
import Link from 'next/link'
import type { ReactNode } from 'react'
import { useCurrentGroup } from '../current-group-context'

type Direction = 'send' | 'receive'

/**
 * "내 정산 상세": per person, which expenses and transfers make up what the
 * signed-in member has to send or receive, step by step, and why the actual
 * transfers can differ from those per-person amounts.
 */
export function MyBalance() {
  const t = useTranslations('MyBalance')
  const locale = useLocale()
  const { groupId, group } = useCurrentGroup()
  const { data } = trpc.groups.balances.mine.useQuery({ groupId })
  const { data: settlementsData } = trpc.groups.settlements.list.useQuery({
    groupId,
  })

  if (!group || !data || !settlementsData)
    return (
      <Card>
        <CardHeader>
          <Skeleton className="h-6 w-48" />
        </CardHeader>
        <CardContent>
          <Skeleton className="h-40 w-full" />
        </CardContent>
      </Card>
    )

  const currency = getCurrencyFromGroup(group)
  const money = (amount: number) => formatCurrency(currency, amount, locale)
  const me = data.participantId
  const nameOf = (id: string) =>
    id === me
      ? t('me')
      : (group.participants.find((p) => p.id === id)?.name ?? t('someone'))
  const { ledger, toSend, toReceive } = data
  const totalToSend = toSend.reduce((sum, r) => sum + r.amount, 0)
  const totalToReceive = toReceive.reduce((sum, r) => sum + r.amount, 0)
  const pending = settlementsData.settlements.filter(
    (s) => s.status === 'PENDING',
  )

  const sendPeople = ledger.people.filter((p) => p.net < 0)
  const receivePeople = ledger.people.filter((p) => p.net > 0)
  const settledPeople = ledger.people.filter((p) => p.net === 0)
  const simplification = explainSimplification(
    me,
    ledger.people,
    data.reimbursements,
  )

  const tabs = [
    {
      id: 'send' as const,
      total: totalToSend,
      people: sendPeople,
      transfers: toSend.map((r) => ({ amount: r.amount, other: r.to })),
    },
    {
      id: 'receive' as const,
      total: totalToReceive,
      people: receivePeople,
      transfers: toReceive.map((r) => ({ amount: r.amount, other: r.from })),
    },
  ]

  return (
    <>
      <Card>
        <CardHeader>
          <CardTitle>{t('title')}</CardTitle>
          <CardDescription>{t('description')}</CardDescription>
        </CardHeader>
        <CardContent>
          <dl
            className="rounded-lg bg-muted/50 p-3 text-sm grid grid-cols-[1fr_auto] gap-x-4 gap-y-1"
            data-testid="my-balance-formula"
          >
            <dt>{t('paid')}</dt>
            <dd className="text-right tabular-nums">{money(ledger.paid)}</dd>
            <dt>{t('share')}</dt>
            <dd className="text-right tabular-nums">−{money(ledger.share)}</dd>
            {ledger.sent !== 0 && (
              <>
                <dt>{t('sent')}</dt>
                <dd className="text-right tabular-nums">
                  +{money(ledger.sent)}
                </dd>
              </>
            )}
            {ledger.received !== 0 && (
              <>
                <dt>{t('received')}</dt>
                <dd className="text-right tabular-nums">
                  −{money(ledger.received)}
                </dd>
              </>
            )}
            <dt className="font-semibold border-t pt-1">
              {ledger.net >= 0 ? t('netReceive') : t('netSend')}
            </dt>
            <dd className="text-right font-semibold tabular-nums border-t pt-1">
              {money(Math.abs(ledger.net))}
            </dd>
          </dl>
        </CardContent>
      </Card>

      {simplification && (
        <SimplificationCard
          simplification={simplification}
          me={me}
          net={ledger.net}
          nameOf={nameOf}
          money={money}
        />
      )}

      <Tabs
        defaultValue={
          totalToSend > 0 || totalToReceive === 0 ? 'send' : 'receive'
        }
      >
        <TabsList className="grid grid-cols-2 h-auto">
          {tabs.map((tab) => (
            <TabsTrigger
              key={tab.id}
              value={tab.id}
              className="flex flex-col gap-0.5 py-2"
            >
              <span>{tab.id === 'send' ? t('toSend') : t('toReceive')}</span>
              <span
                className="font-bold tabular-nums"
                data-testid={`my-balance-${tab.id}-total`}
              >
                {money(tab.total)}
              </span>
            </TabsTrigger>
          ))}
        </TabsList>

        {tabs.map((tab) => (
          <TabsContent
            key={tab.id}
            value={tab.id}
            className="flex flex-col gap-3"
          >
            {tab.people.length === 0 ? (
              <p className="text-sm text-muted-foreground px-1 py-4">
                {tab.id === 'send' ? t('noneToSend') : t('noneToReceive')}
              </p>
            ) : (
              tab.people.map((person) => (
                <PersonCard
                  key={person.participantId}
                  person={person}
                  direction={tab.id}
                  me={me}
                  groupId={groupId}
                  nameOf={nameOf}
                  money={money}
                  suggested={
                    tab.transfers.find((r) => r.other === person.participantId)
                      ?.amount
                  }
                  pendingId={
                    pending.find((s) =>
                      tab.id === 'send'
                        ? s.fromParticipantId === me &&
                          s.toParticipantId === person.participantId
                        : s.toParticipantId === me &&
                          s.fromParticipantId === person.participantId,
                    )?.id
                  }
                />
              ))
            )}
          </TabsContent>
        ))}
      </Tabs>

      {settledPeople.length > 0 && (
        <details className="rounded-lg border bg-card p-4 text-sm">
          <summary className="cursor-pointer font-medium">
            {t('settledPeople', { count: settledPeople.length })}
          </summary>
          <div className="mt-3 flex flex-col gap-4">
            {settledPeople.map((person) => (
              <div key={person.participantId}>
                <p className="font-medium">{nameOf(person.participantId)}</p>
                <Breakdown
                  person={person}
                  direction="receive"
                  me={me}
                  groupId={groupId}
                  nameOf={nameOf}
                  money={money}
                />
              </div>
            ))}
          </div>
        </details>
      )}
    </>
  )
}

/**
 * Why the actual transfers differ from the per-person amounts: both side by
 * side, then one sentence per amount moved from one person to another.
 */
function SimplificationCard({
  simplification,
  me,
  net,
  nameOf,
  money,
}: {
  simplification: Simplification
  me: string
  net: number
  nameOf: (id: string) => string
  money: (amount: number) => string
}) {
  const t = useTranslations('MyBalance')
  const { changes, shifts, transfersBefore, transfersAfter } = simplification
  const flow = (other: string, amount: number) =>
    amount > 0
      ? { from: other, to: me, amount }
      : { from: me, to: other, amount: -amount }
  const before = changes
    .filter((c) => c.before !== 0)
    .map((c) => flow(c.participantId, c.before))
  const after = changes
    .filter((c) => c.after !== 0)
    .map((c) => flow(c.participantId, c.after))
  const via = shifts.filter((s) => s.via)

  return (
    <Card
      className="border-amber-300 bg-amber-50 dark:bg-amber-950"
      data-testid="my-balance-simplified"
    >
      <CardHeader className="pb-3">
        <CardTitle className="text-base">{t('whyTitle')}</CardTitle>
        <CardDescription>{t('whyDescription')}</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-3 text-sm">
        <div className="grid gap-3 sm:grid-cols-2">
          <FlowList title={t('beforeTitle')} testId="my-balance-flow-before">
            {before.map((f) => (
              <FlowRow
                key={`${f.from}-${f.to}`}
                from={nameOf(f.from)}
                to={nameOf(f.to)}
                amount={money(f.amount)}
              />
            ))}
            {before.length === 0 && <li>{t('noFlows')}</li>}
          </FlowList>
          <FlowList title={t('afterTitle')} testId="my-balance-flow-after">
            {after.map((f) => (
              <FlowRow
                key={`${f.from}-${f.to}`}
                from={nameOf(f.from)}
                to={nameOf(f.to)}
                amount={money(f.amount)}
              />
            ))}
            {after.length === 0 && <li>{t('noFlows')}</li>}
            {via.map((s) => (
              <FlowRow
                key={`via-${s.from}-${s.to}`}
                from={nameOf(s.from)}
                to={nameOf(s.to)}
                amount={t('flowIncluded', { amount: money(s.amount) })}
                muted
              />
            ))}
          </FlowList>
        </div>

        <ul className="flex flex-col gap-1.5" data-testid="my-balance-shifts">
          {shifts.map((s) => {
            const values = {
              from: nameOf(s.from),
              to: nameOf(s.to),
              amount: money(s.amount),
            }
            return (
              <li key={`${s.from}-${s.to}`} className="flex flex-col">
                <span>{t(`shift.${s.kind}`, values)}</span>
                {s.kind !== 'send-receive' && (
                  <span className="text-muted-foreground">
                    {s.via ? t('via', values) : t('viaUnknown', values)}
                  </span>
                )}
              </li>
            )
          })}
        </ul>

        <p className="text-xs text-muted-foreground">
          {transfersAfter < transfersBefore &&
            t('fewerTransfers', {
              before: transfersBefore,
              after: transfersAfter,
            })}{' '}
          {t('sameTotal', {
            label: net >= 0 ? t('netReceive') : t('netSend'),
            amount: money(Math.abs(net)),
          })}
        </p>
      </CardContent>
    </Card>
  )
}

function FlowList({
  title,
  testId,
  children,
}: {
  title: string
  testId: string
  children: ReactNode
}) {
  return (
    <div className="rounded-md bg-background/70 p-3">
      <p className="text-xs font-medium text-muted-foreground mb-1.5">
        {title}
      </p>
      <ul className="flex flex-col gap-1" data-testid={testId}>
        {children}
      </ul>
    </div>
  )
}

function FlowRow({
  from,
  to,
  amount,
  muted,
}: {
  from: string
  to: string
  amount: string
  muted?: boolean
}) {
  return (
    <li
      className={`flex items-center gap-1.5 ${
        muted ? 'text-muted-foreground' : ''
      }`}
    >
      <span className="truncate">{from}</span>
      <ArrowRight className="w-3.5 h-3.5 flex-shrink-0" aria-label="→" />
      <span className="truncate">{to}</span>
      <span className="ml-auto pl-2 tabular-nums whitespace-nowrap font-medium">
        {amount}
      </span>
    </li>
  )
}

function PersonCard({
  person,
  direction,
  me,
  groupId,
  nameOf,
  money,
  suggested,
  pendingId,
}: {
  person: LedgerPerson
  direction: Direction
  me: string
  groupId: string
  nameOf: (id: string) => string
  money: (amount: number) => string
  /** Amount of the suggested transfer with this person, if any. */
  suggested?: number
  /** A transfer request with this person waiting for confirmation. */
  pendingId?: string
}) {
  const t = useTranslations('MyBalance')
  const name = nameOf(person.participantId)
  const amount = money(Math.abs(person.net))

  return (
    <Card data-testid="my-balance-person">
      <CardHeader className="flex flex-row items-baseline justify-between gap-2 space-y-0 pb-3">
        <CardTitle className="text-base">
          {direction === 'send'
            ? t('personTo', { name })
            : t('personFrom', { name })}
        </CardTitle>
        <span
          className={
            direction === 'send'
              ? 'font-bold tabular-nums text-destructive'
              : 'font-bold tabular-nums text-primary'
          }
        >
          {amount}
        </span>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        <Breakdown
          person={person}
          direction={direction}
          me={me}
          groupId={groupId}
          nameOf={nameOf}
          money={money}
        />

        {pendingId ? (
          <Button asChild size="sm" className="self-start">
            <Link href={`/groups/${groupId}/settlements/${pendingId}`}>
              {direction === 'send' ? t('viewRequest') : t('confirmReceipt')}
            </Link>
          </Button>
        ) : direction === 'send' && suggested !== undefined ? (
          <Button asChild size="sm" className="self-start">
            <Link
              href={`/groups/${groupId}/settlements/new?to=${person.participantId}&amount=${suggested}`}
            >
              {t('recordTransfer', { name, amount: money(suggested) })}
            </Link>
          </Button>
        ) : direction === 'receive' ? (
          <p className="text-xs text-muted-foreground">
            {t('waitingForSender', { name })}
          </p>
        ) : null}
      </CardContent>
    </Card>
  )
}

/**
 * The calculation with one person: what I pay for their expenses, what they
 * pay for mine, transfers already made, and the subtraction that gives the
 * amount. Terms are signed from the point of view of the tab: on "to send",
 * + adds to what I send; on "to receive", + adds to what I receive.
 */
function Breakdown({
  person,
  direction,
  me,
  groupId,
  nameOf,
  money,
}: {
  person: LedgerPerson
  direction: Direction
  me: string
  groupId: string
  nameOf: (id: string) => string
  money: (amount: number) => string
}) {
  const t = useTranslations('MyBalance')
  const name = nameOf(person.participantId)
  const sign = direction === 'send' ? -1 : 1
  const sum = (items: LedgerItem[]) =>
    items.reduce((total, item) => total + item.effect, 0)

  const groups = [
    {
      id: 'mine',
      title: t('groupMine', { name }),
      items: person.expenses.filter((item) => item.paidById !== me),
    },
    {
      id: 'theirs',
      title: t('groupTheirs', { name }),
      items: person.expenses.filter((item) => item.paidById === me),
    },
    {
      id: 'transfers',
      title: t('alreadyExchanged'),
      items: person.transfers,
    },
  ]
    .filter((g) => g.items.length > 0)
    .map((g) => ({ ...g, term: sign * sum(g.items) }))
  // What adds to the amount first, then what is taken off.
  const terms = groups
    .filter((g) => g.id !== 'transfers')
    .sort((a, b) => b.term - a.term)
    .concat(groups.filter((g) => g.id === 'transfers'))
  const result = sign * person.net

  return (
    <div className="flex flex-col gap-3">
      {terms.map((g) => (
        <div key={g.id} className="flex flex-col">
          <p className="text-xs font-medium text-muted-foreground">{g.title}</p>
          <ItemList
            items={g.items}
            me={me}
            groupId={groupId}
            nameOf={nameOf}
            money={money}
          />
          {g.items.length > 1 && (
            <p className="flex justify-between border-t pt-1 text-sm">
              <span className="text-muted-foreground">{t('subtotal')}</span>
              <span className="tabular-nums">{money(Math.abs(g.term))}</span>
            </p>
          )}
        </div>
      ))}
      {terms.length > 1 && (
        <p
          className="rounded-md bg-muted/50 px-3 py-2 text-sm tabular-nums"
          data-testid="my-balance-person-formula"
        >
          {terms.map((g, i) => (
            <span key={g.id}>
              {i === 0 ? (g.term < 0 ? '−' : '') : g.term < 0 ? ' − ' : ' + '}
              {money(Math.abs(g.term))}
            </span>
          ))}{' '}
          <span className="font-semibold">
            {result === 0
              ? t('formulaSettled')
              : result > 0
                ? direction === 'send'
                  ? t('formulaSend', { amount: money(result) })
                  : t('formulaReceive', { amount: money(result) })
                : direction === 'send'
                  ? t('formulaReceive', { amount: money(-result) })
                  : t('formulaSend', { amount: money(-result) })}
          </span>
        </p>
      )}
    </div>
  )
}

/** Expenses or transfers with one person, each linking to the expense. */
function ItemList({
  items,
  me,
  groupId,
  nameOf,
  money,
}: {
  items: LedgerItem[]
  me: string
  groupId: string
  nameOf: (id: string) => string
  money: (amount: number) => string
}) {
  const t = useTranslations('MyBalance')
  const locale = useLocale()
  const day = (date: Date) =>
    new Date(date).toLocaleDateString(locale, {
      month: 'numeric',
      day: 'numeric',
      timeZone: 'UTC',
    })

  return (
    <ul className="flex flex-col divide-y text-sm">
      {items.map((item) => {
        const isTransfer = item.myShare === 0 && item.theirShare === 0
        const values = {
          date: day(item.date),
          payer: item.paidById === me ? t('me') : nameOf(item.paidById),
          amount: money(item.amount),
          count: item.splitCount,
        }
        const meta = isTransfer
          ? t('transferMeta', values)
          : item.splitMode === 'EVENLY'
            ? item.amount % item.splitCount === 0
              ? t('expenseEvenly', values)
              : t('expenseEvenlyRounded', values)
            : item.splitMode === 'BY_SHARES'
              ? t('expenseByShares', values)
              : item.splitMode === 'BY_PERCENTAGE'
                ? t('expenseByPercentage', values)
                : t('expenseByAmount', values)
        return (
          <li key={item.expenseId} data-testid="my-balance-item">
            <Link
              href={`/groups/${groupId}/expenses/${item.expenseId}/edit`}
              className="flex items-center justify-between gap-3 py-2 -mx-1 px-1 rounded hover:bg-accent"
            >
              <div className="flex flex-col min-w-0">
                <span className="truncate">
                  {isTransfer ? t('transfer') : item.title}
                </span>
                <span className="text-xs text-muted-foreground">{meta}</span>
              </div>
              <span className="flex items-center gap-1 font-medium tabular-nums whitespace-nowrap">
                {money(Math.abs(item.effect))}
                <ChevronRight className="w-4 h-4 text-muted-foreground" />
              </span>
            </Link>
          </li>
        )
      })}
    </ul>
  )
}
