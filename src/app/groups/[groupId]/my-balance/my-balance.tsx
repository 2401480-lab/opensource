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
import type { LedgerItem, LedgerPerson } from '@/lib/my-ledger'
import type { Simplification, SimplificationShift } from '@/lib/simplification'
import { cn, formatCurrency, getCurrencyFromGroup } from '@/lib/utils'
import { trpc } from '@/trpc/client'
import {
  ArrowRight,
  ChevronRight,
  CircleHelp,
  Equal,
  History,
  Repeat,
  Users,
} from 'lucide-react'
import { useLocale, useTranslations } from 'next-intl'
import Link from 'next/link'
import type { ReactNode } from 'react'
import { useCurrentGroup } from '../current-group-context'
import { RemindButton } from '../send-money'
import { TodoCards } from './todo-cards'

type Direction = 'send' | 'receive'
type Money = (amount: number) => string
type NameOf = (id: string) => string

/** A transfer between two people, with what changed in the steps. */
type Flow = {
  from: string
  to: string
  amount: number
  /** Not involving the member: shown muted. */
  other?: boolean
}

/**
 * "내 정산 상세": what the signed-in member has to send or receive to settle
 * up, first. Each person opens the calculation behind the amount (expenses,
 * then what was handed over to someone else), and a folded section explains,
 * in three steps, why the transfers differ from the per-person amounts.
 */
export function MyBalance() {
  const t = useTranslations('MyBalance')
  const locale = useLocale()
  const day = useDay()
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
  const money: Money = (amount) => formatCurrency(currency, amount, locale)
  const me = data.participantId
  const nameOf: NameOf = (id) =>
    id === me
      ? t('me')
      : (group.participants.find((p) => p.id === id)?.name ?? t('someone'))
  const { ledger, toSend, toReceive, reimbursements, simplification } = data
  const pending = settlementsData.settlements.filter(
    (s) => s.status === 'PENDING',
  )

  // Per person: the amount from the expenses, and the one actually sent.
  const after = new Map<string, number>()
  for (const r of toReceive) after.set(r.from, r.amount)
  for (const r of toSend) after.set(r.to, -r.amount)
  const people = new Map(ledger.people.map((p) => [p.participantId, p]))
  const ids = [...new Set([...people.keys(), ...after.keys()])]
  const rows = ids
    .map((id) => {
      const person = people.get(id)
      const before = person?.net ?? 0
      const rowAfter = after.get(id) ?? 0
      const direction: Direction = (rowAfter || before) < 0 ? 'send' : 'receive'
      // Confirmed transfers already exchanged with them, in the row's
      // direction: what they sent me on a "receive" row, what I sent them on
      // a "send" row.
      const already = (person?.transfers ?? [])
        .filter((item) =>
          direction === 'send' ? item.paidById === me : item.paidById === id,
        )
        .reduce((sum, item) => sum + Math.abs(item.effect), 0)
      return { id, person, before, after: rowAfter, direction, already }
    })
    .filter((r) => r.before !== 0 || r.after !== 0)
    .sort(
      (a, b) =>
        rank(a) - rank(b) ||
        Math.abs(b.after) - Math.abs(a.after) ||
        Math.abs(b.before) - Math.abs(a.before),
    )
  const settledPeople = ledger.people.filter(
    (p) => p.net === 0 && !after.has(p.participantId),
  )
  const totalToSend = toSend.reduce((sum, r) => sum + r.amount, 0)
  const totalToReceive = toReceive.reduce((sum, r) => sum + r.amount, 0)

  // Every transfer between the member and someone else: requests (waiting or
  // confirmed) and transfers recorded before requests existed.
  const records: TransferRecord[] = [
    ...settlementsData.settlements
      .filter(
        (s) =>
          (s.status === 'PENDING' || s.status === 'CONFIRMED') &&
          (s.fromParticipantId === me || s.toParticipantId === me),
      )
      .map((s) => ({
        key: s.id,
        from: s.fromParticipantId,
        to: s.toParticipantId,
        amount: s.amount,
        date: s.paidAt,
        status:
          s.status === 'PENDING'
            ? ('pending' as const)
            : ('confirmed' as const),
        href: `/groups/${groupId}/settlements/${s.id}`,
      })),
    ...settlementsData.legacyTransfers
      .filter(
        (e) =>
          e.paidById === me || e.paidFor.some((p) => p.participantId === me),
      )
      .map((e) => ({
        key: e.id,
        from: e.paidById,
        to: e.paidById === me ? (e.paidFor[0]?.participantId ?? '') : me,
        amount: e.amount,
        date: e.expenseDate,
        status: 'recorded' as const,
        href: `/groups/${groupId}/expenses/${e.id}/edit`,
      })),
  ].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
  // Confirmed transfers, as counted in the balance, for the total's breakdown.
  const exchanged = ledger.people.flatMap((p) =>
    p.transfers.map((item) => ({
      key: item.expenseId,
      from: item.paidById,
      to: item.paidById === me ? p.participantId : me,
      amount: Math.abs(item.effect),
      date: item.date,
    })),
  )

  return (
    <>
      <Card>
        <CardHeader>
          <CardTitle>{t('title')}</CardTitle>
          <CardDescription>{t('description')}</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <section data-testid="my-balance-todo">
            <div className="flex items-baseline justify-between gap-3 flex-wrap">
              <h2 className="font-semibold">{t('todoTitle')}</h2>
              <div className="flex gap-3 text-sm">
                {totalToSend > 0 && (
                  <span>
                    {t('netSend')}{' '}
                    <span
                      className="font-bold tabular-nums text-destructive"
                      data-testid="my-balance-send-total"
                    >
                      {money(totalToSend)}
                    </span>
                  </span>
                )}
                {(totalToReceive > 0 || totalToSend === 0) && (
                  <span>
                    {t('netReceive')}{' '}
                    <span
                      className="font-bold tabular-nums text-primary"
                      data-testid="my-balance-receive-total"
                    >
                      {money(totalToReceive)}
                    </span>
                  </span>
                )}
              </div>
            </div>
            <p className="text-xs text-muted-foreground mt-0.5">
              {totalToSend === 0 && totalToReceive === 0
                ? t('todoNone')
                : totalToSend === 0
                  ? t('todoReceive')
                  : totalToReceive === 0
                    ? t('todoSend')
                    : t('todoBoth')}
            </p>

            <TodoCards
              me={me}
              groupId={groupId}
              toSend={toSend}
              pending={pending.filter(
                (s) => s.fromParticipantId === me || s.toParticipantId === me,
              )}
              nameOf={nameOf}
              money={money}
            />

            <TotalBreakdown
              paid={ledger.paid}
              share={ledger.share}
              net={ledger.net}
              exchanged={exchanged}
              me={me}
              nameOf={nameOf}
              money={money}
            />

            <ul className="mt-2 flex flex-col divide-y border-y">
              {rows.map((row) => (
                <PersonRow
                  key={row.id}
                  id={row.id}
                  person={row.person}
                  before={row.before}
                  after={row.after}
                  direction={row.direction}
                  already={row.already}
                  shifts={simplification?.shifts ?? []}
                  me={me}
                  groupId={groupId}
                  nameOf={nameOf}
                  money={money}
                  pendingId={
                    pending.find((s) =>
                      row.direction === 'send'
                        ? s.fromParticipantId === me &&
                          s.toParticipantId === row.id
                        : s.toParticipantId === me &&
                          s.fromParticipantId === row.id,
                    )?.id
                  }
                />
              ))}
            </ul>
          </section>

          {simplification && (
            <WhyDifferent
              simplification={simplification}
              me={me}
              net={ledger.net}
              nameOf={nameOf}
              money={money}
            />
          )}
        </CardContent>
      </Card>

      {records.length > 0 && (
        <details
          className="group rounded-lg border bg-card p-4 text-sm"
          data-testid="my-balance-records"
        >
          <summary className="flex cursor-pointer list-none items-center gap-2 font-medium [&::-webkit-details-marker]:hidden">
            <ChevronRight className="w-4 h-4 transition-transform group-open:rotate-90" />
            <History className="w-4 h-4" />
            {t('records')}
            <span className="text-muted-foreground font-normal">
              {t('groupTransfersCount', { count: records.length })}
            </span>
          </summary>
          <ul className="mt-3 flex flex-col divide-y">
            {records.map((r) => (
              <li key={r.key}>
                <Link
                  href={r.href}
                  className="flex items-center gap-2 py-2 -mx-1 px-1 rounded hover:bg-accent"
                >
                  <span className="flex min-w-0 flex-col">
                    <span className="flex items-center gap-1.5">
                      <span className="truncate">{nameOf(r.from)}</span>
                      <ArrowRight
                        className="w-3.5 h-3.5 flex-shrink-0"
                        aria-label="→"
                      />
                      <span className="truncate">{nameOf(r.to)}</span>
                    </span>
                    <span className="text-xs text-muted-foreground">
                      {day(r.date)} ·{' '}
                      {r.status === 'pending'
                        ? t('statusPending')
                        : r.status === 'recorded'
                          ? t('statusRecorded')
                          : r.to === me
                            ? t('statusConfirmedByMe')
                            : t('statusConfirmedByThem', {
                                name: nameOf(r.to),
                              })}
                    </span>
                  </span>
                  <span className="ml-auto flex items-center gap-1 tabular-nums whitespace-nowrap">
                    {money(r.amount)}
                    <ChevronRight className="w-4 h-4 text-muted-foreground" />
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </details>
      )}

      {reimbursements.length > 0 && (
        <details
          className="group rounded-lg border bg-card p-4 text-sm"
          data-testid="my-balance-group-transfers"
        >
          <summary className="flex cursor-pointer list-none items-center gap-2 font-medium [&::-webkit-details-marker]:hidden">
            <ChevronRight className="w-4 h-4 transition-transform group-open:rotate-90" />
            <Users className="w-4 h-4" />
            {t('groupTransfers')}
            <span className="text-muted-foreground font-normal">
              {t('groupTransfersCount', { count: reimbursements.length })}
            </span>
          </summary>
          <ul className="mt-3 flex flex-col gap-1">
            {[...reimbursements]
              .sort(
                (a, b) =>
                  Number(b.from === me || b.to === me) -
                  Number(a.from === me || a.to === me),
              )
              .map((r) => (
                <FlowRow
                  key={`${r.from}-${r.to}`}
                  flow={r}
                  muted={r.from !== me && r.to !== me}
                  nameOf={nameOf}
                  money={money}
                />
              ))}
          </ul>
          <p className="mt-2 text-xs text-muted-foreground">
            {t('groupTransfersNote')}
          </p>
        </details>
      )}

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

type TransferRecord = {
  key: string
  from: string
  to: string
  amount: number
  date: Date
  /** pending: waiting for the recipient; recorded: before requests existed. */
  status: 'pending' | 'confirmed' | 'recorded'
  href: string
}

/**
 * Sending first; then people who have not sent anything yet (to remind
 * them), then the others; then people with nothing left to exchange.
 */
function rank(row: { after: number; direction: Direction; already: number }) {
  if (row.after === 0) return 3
  if (row.direction === 'send') return 0
  return row.already === 0 ? 1 : 2
}

function useDay() {
  const locale = useLocale()
  return (date: Date) =>
    new Date(date).toLocaleDateString(locale, {
      month: 'numeric',
      day: 'numeric',
      timeZone: 'UTC',
    })
}

/**
 * How the member's total comes out, in words: what they paid, minus their
 * own share, minus what they already got back (plus what they already sent),
 * with who sent each transfer.
 */
function TotalBreakdown({
  paid,
  share,
  net,
  exchanged,
  me,
  nameOf,
  money,
}: {
  paid: number
  share: number
  net: number
  exchanged: {
    key: string
    from: string
    to: string
    amount: number
    date: Date
  }[]
  me: string
  nameOf: NameOf
  money: Money
}) {
  const t = useTranslations('MyBalance')
  const day = useDay()
  const received = exchanged.filter((x) => x.to === me)
  const sent = exchanged.filter((x) => x.from === me)
  const sum = (list: { amount: number }[]) =>
    list.reduce((total, x) => total + x.amount, 0)
  const fromExpenses = paid - share

  const transferList = (list: typeof exchanged) => (
    <ul className="ml-5 mb-1 rounded-md bg-background/70 px-2 text-xs text-muted-foreground divide-y">
      {list.map((x) => (
        <li key={x.key} className="flex justify-between gap-3 py-1">
          <span>
            {nameOf(x.from)} → {nameOf(x.to)} · {day(x.date)}
          </span>
          <span className="tabular-nums">{money(x.amount)}</span>
        </li>
      ))}
    </ul>
  )

  return (
    <details className="group mt-1 text-sm">
      <summary className="flex cursor-pointer list-none items-center gap-1.5 text-muted-foreground [&::-webkit-details-marker]:hidden">
        <ChevronRight className="w-4 h-4 transition-transform group-open:rotate-90" />
        {t('howTotal', { amount: money(Math.abs(net)) })}
      </summary>
      <div
        className="mt-2 rounded-lg bg-muted/50 p-3 flex flex-col gap-1"
        data-testid="my-balance-formula"
      >
        <Line op="" label={t('paid')} amount={money(paid)} />
        <Line op="−" label={t('share')} amount={money(share)} />
        {(received.length > 0 || sent.length > 0) && (
          <Line
            op="="
            label={
              fromExpenses >= 0
                ? t('fromExpensesReceive')
                : t('fromExpensesSend')
            }
            amount={money(Math.abs(fromExpenses))}
            rule
          />
        )}
        {received.length > 0 && (
          <>
            <Line
              op={fromExpenses >= 0 ? '−' : '+'}
              label={t('received')}
              amount={money(sum(received))}
            />
            {transferList(received)}
          </>
        )}
        {sent.length > 0 && (
          <>
            <Line
              op={fromExpenses >= 0 ? '+' : '−'}
              label={t('sent')}
              amount={money(sum(sent))}
            />
            {transferList(sent)}
          </>
        )}
        <Line
          op="="
          label={net >= 0 ? t('leftToReceive') : t('leftToSend')}
          amount={money(Math.abs(net))}
          rule
          strong
        />
      </div>
    </details>
  )
}

function Line({
  op,
  label,
  amount,
  rule,
  strong,
}: {
  op: string
  label: string
  amount: string
  rule?: boolean
  strong?: boolean
}) {
  return (
    <p
      className={cn(
        'flex items-baseline gap-1',
        rule && 'border-t pt-1',
        strong && 'font-semibold',
      )}
    >
      <span className="w-4 flex-shrink-0 text-muted-foreground">{op}</span>
      <span>{label}</span>
      <span className="ml-auto tabular-nums">{amount}</span>
    </p>
  )
}

/**
 * One person in "what to do": who sends whom how much, with one line on why
 * when it differs from the expenses. Opens the calculation: the expenses,
 * what was handed over to someone else, and the amount actually sent. The
 * button to record a transfer stays visible.
 */
function PersonRow({
  id,
  person,
  before,
  after,
  direction,
  already,
  shifts,
  me,
  groupId,
  nameOf,
  money,
  pendingId,
}: {
  id: string
  person?: LedgerPerson
  /** + they owe the member, − the member owes them, from the expenses. */
  before: number
  /** The same, in the suggested transfers. */
  after: number
  direction: Direction
  /** Already exchanged with them in the row's direction (confirmed). */
  already: number
  shifts: SimplificationShift[]
  me: string
  groupId: string
  nameOf: NameOf
  money: Money
  /** A transfer request with this person waiting for confirmation. */
  pendingId?: string
}) {
  const t = useTranslations('MyBalance')
  const name = nameOf(id)
  // Amounts below are shown from the row's point of view: + adds to what is
  // sent on a "send" row, to what is received on a "receive" row.
  const sign = direction === 'send' ? -1 : 1
  const adjustments = shifts
    .filter((s) => s.from === id || s.to === id)
    .map((s) => {
      const role = s.from === id ? 'from' : 'to'
      const values = {
        from: nameOf(s.from),
        to: nameOf(s.to),
        amount: money(s.amount),
      }
      return {
        key: `${s.from}-${s.to}-${s.edge !== null}`,
        label: t(`adjust.${s.kind}.${role}`, values),
        short: t(`oneLine.${s.kind}.${role}`, values),
        amount: sign * (s.from === id ? -s.amount : s.amount),
      }
    })
  const signed = (amount: number) =>
    `${amount < 0 ? '−' : '+'}${money(Math.abs(amount))}`
  // Read left to right as a subtraction: the amount from the expenses, what
  // was already exchanged, then what was handed over to someone else.
  const reasons = [
    (already > 0 || adjustments.length > 0) &&
      t('basis', { amount: money(Math.abs(before) + already) }),
    already > 0 &&
      t(direction === 'send' ? 'alreadySent' : 'alreadyReceived', {
        amount: money(already),
      }),
    ...adjustments.map((a) => a.short),
  ].filter(Boolean)

  return (
    <li data-testid="my-balance-person">
      <details className="group">
        <summary className="flex cursor-pointer list-none items-start gap-3 py-3 [&::-webkit-details-marker]:hidden">
          <span
            className={cn(
              'flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-full text-xs font-medium',
              direction === 'send'
                ? 'bg-destructive/10 text-destructive'
                : 'bg-primary/10 text-primary',
            )}
            aria-hidden
          >
            {name.slice(0, 1)}
          </span>
          <span className="flex min-w-0 flex-1 flex-col gap-0.5">
            <span className="flex items-center gap-2">
              <span className="flex min-w-0 items-center gap-1.5 text-sm">
                <span className="truncate">
                  {direction === 'send' ? t('me') : name}
                </span>
                <ArrowRight
                  className="w-3.5 h-3.5 flex-shrink-0"
                  aria-label="→"
                />
                <span className="truncate">
                  {direction === 'send' ? name : t('me')}
                </span>
              </span>
              <span className="ml-auto flex items-baseline gap-1 whitespace-nowrap">
                <span
                  className={cn(
                    'font-bold tabular-nums',
                    after === 0
                      ? 'text-muted-foreground'
                      : direction === 'send'
                        ? 'text-destructive'
                        : 'text-primary',
                  )}
                  data-testid="my-balance-person-amount"
                >
                  {money(Math.abs(after))}
                </span>
                {after !== 0 && already > 0 && (
                  <span className="text-xs text-muted-foreground">
                    {t('remaining')}
                  </span>
                )}
              </span>
            </span>
            {(after === 0 || reasons.length > 0) && (
              <span
                className="text-xs text-muted-foreground"
                data-testid="my-balance-person-reason"
              >
                {[after === 0 && t('includedElsewhere'), ...reasons]
                  .filter(Boolean)
                  .join(' · ')}
              </span>
            )}
          </span>
          <ChevronRight className="mt-1.5 w-4 h-4 flex-shrink-0 text-muted-foreground transition-transform group-open:rotate-90" />
        </summary>

        <div className="mb-3 flex flex-col gap-3 rounded-lg bg-muted/50 p-3">
          {person && before !== 0 ? (
            <Breakdown
              person={person}
              direction={before < 0 ? 'send' : 'receive'}
              me={me}
              groupId={groupId}
              nameOf={nameOf}
              money={money}
            />
          ) : (
            <p className="text-sm text-muted-foreground">{t('calcNone')}</p>
          )}

          {adjustments.length > 0 && (
            <dl
              className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-1 border-t pt-2 text-sm"
              data-testid="my-balance-adjustments"
            >
              <dt className="text-muted-foreground">{t('calcAmount')}</dt>
              <dd className="text-right tabular-nums">
                {sign * before < 0 && '−'}
                {money(Math.abs(before))}
              </dd>
              {adjustments.map((a) => (
                <AdjustmentRow
                  key={a.key}
                  tag={t(
                    `adjustTag.${direction}-${a.amount < 0 ? 'minus' : 'plus'}`,
                  )}
                  label={a.label}
                  amount={signed(a.amount)}
                />
              ))}
              <dt className="font-semibold">
                {after === 0
                  ? t('finalNone')
                  : direction === 'send'
                    ? t('finalSend')
                    : t('finalReceive')}
              </dt>
              <dd className="text-right font-semibold tabular-nums">
                {money(Math.abs(after))}
              </dd>
            </dl>
          )}

          {!pendingId && direction === 'receive' && after > 0 && (
            <p className="text-xs text-muted-foreground">
              {t('waitingForSender', { name })}
            </p>
          )}
        </div>
      </details>

      {!pendingId && direction === 'receive' && after > 0 && (
        <div className="mb-3 ml-11">
          <RemindButton from={id} amount={after} />
        </div>
      )}
    </li>
  )
}

/**
 * One step from the amount from the expenses to the transfer, tagged with
 * what it does to that amount ("보낼 돈에서 빼요"), which testers read faster
 * than a tag that only said the amount changed.
 */
function AdjustmentRow({
  tag,
  label,
  amount,
}: {
  tag: string
  label: string
  amount: string
}) {
  return (
    <>
      <dt className="flex items-start gap-1.5">
        <span className="mt-0.5 flex-shrink-0 rounded bg-blue-100 px-1.5 text-xs text-blue-800 dark:bg-blue-950 dark:text-blue-200">
          {tag}
        </span>
        <span>{label}</span>
      </dt>
      <dd className="text-right tabular-nums text-blue-700 dark:text-blue-300">
        {amount}
      </dd>
    </>
  )
}

/**
 * Why the transfers differ from the amounts from the expenses, in three
 * steps: the transfers per person (with the debts between other people the
 * explanation uses), how they are combined, and the transfers left.
 */
function WhyDifferent({
  simplification,
  me,
  net,
  nameOf,
  money,
}: {
  simplification: Simplification
  me: string
  net: number
  nameOf: NameOf
  money: Money
}) {
  const t = useTranslations('MyBalance')
  const { changes, shifts, transfersBefore, transfersAfter } = simplification
  const mine = (other: string, amount: number): Flow =>
    amount > 0
      ? { from: other, to: me, amount }
      : { from: me, to: other, amount: -amount }

  // Debts between two other people that a shift settles: `to` owes `from`.
  const edges = new Map<string, Flow & { moved: number }>()
  for (const s of shifts)
    if (s.edge !== null) {
      const key = `${s.to}>${s.from}`
      const edge = edges.get(key) ?? {
        from: s.to,
        to: s.from,
        amount: s.edge,
        other: true,
        moved: 0,
      }
      edge.moved += s.amount
      edges.set(key, edge)
    }

  const step1: Flow[] = [
    ...changes
      .filter((c) => c.before !== 0)
      .map((c) => mine(c.participantId, c.before)),
    ...edges.values(),
  ]
  const step3 = changes
    .filter((c) => c.after !== 0)
    .map((c) => mine(c.participantId, c.after))
  const changed = changes.filter((c) => c.before !== c.after)

  return (
    <details
      className="group rounded-lg border p-3 text-sm"
      data-testid="my-balance-simplified"
    >
      <summary className="flex cursor-pointer list-none items-center gap-2 [&::-webkit-details-marker]:hidden">
        <ChevronRight className="w-4 h-4 transition-transform group-open:rotate-90" />
        <CircleHelp className="w-4 h-4 text-muted-foreground" />
        <span className="font-medium">{t('whyToggle')}</span>
      </summary>

      <ol className="mt-3 flex flex-col">
        <Step n={1} title={t('step1')} testId="my-balance-flow-before">
          {step1.map((f) => (
            <FlowRow
              key={`${f.from}-${f.to}`}
              flow={f}
              muted={f.other}
              tag={f.other ? t('unrelated') : undefined}
              nameOf={nameOf}
              money={money}
            />
          ))}
          {step1.length === 0 && (
            <li className="text-muted-foreground">{t('noFlows')}</li>
          )}
        </Step>

        <Step
          n={2}
          title={t('step2')}
          testId="my-balance-flow-changes"
          footer={
            <ul
              className="flex flex-col gap-1 pt-1"
              data-testid="my-balance-shifts"
            >
              {shifts.map((s) => (
                <li key={`${s.from}-${s.to}-${s.edge !== null}`}>
                  {t(`story.${s.kind}${s.edge !== null ? 'Edge' : ''}`, {
                    from: nameOf(s.from),
                    to: nameOf(s.to),
                    amount: money(s.amount),
                  })}
                </li>
              ))}
              <li className="text-xs text-muted-foreground">{t('fairNote')}</li>
            </ul>
          }
        >
          {[...edges.values()].map((e) => (
            <FlowRow
              key={`${e.from}-${e.to}`}
              flow={e}
              muted
              struck={e.moved >= e.amount}
              change={e.moved < e.amount ? -e.moved : undefined}
              nameOf={nameOf}
              money={money}
            />
          ))}
          {changed.map((c) => {
            // Shown in the direction of the transfer before (or after, for
            // someone the member exchanged nothing with).
            const base = c.before !== 0 ? c.before : c.after
            const flow = mine(c.participantId, base)
            const delta = (c.after - c.before) * Math.sign(base)
            return (
              <FlowRow
                key={c.participantId}
                flow={{ ...flow, amount: Math.abs(c.before) }}
                change={delta}
                nameOf={nameOf}
                money={money}
              />
            )
          })}
        </Step>
        <Step
          n={3}
          title={t('step3')}
          testId="my-balance-flow-after"
          footer={
            <div className="flex flex-wrap gap-2 pt-1 text-xs">
              {transfersAfter < transfersBefore && (
                <Badge>
                  <Repeat className="w-3.5 h-3.5" />
                  {t('fewerTransfers', {
                    before: transfersBefore,
                    after: transfersAfter,
                  })}
                </Badge>
              )}
              <Badge>
                <Equal className="w-3.5 h-3.5" />
                {t('sameTotal', {
                  label: net >= 0 ? t('netReceive') : t('netSend'),
                  amount: money(Math.abs(net)),
                })}
              </Badge>
            </div>
          }
        >
          {step3.map((f) => (
            <FlowRow
              key={`${f.from}-${f.to}`}
              flow={f}
              bold
              nameOf={nameOf}
              money={money}
            />
          ))}
          {step3.length === 0 && (
            <li className="text-muted-foreground">{t('noFlows')}</li>
          )}
        </Step>
      </ol>
    </details>
  )
}

function Step({
  n,
  title,
  testId,
  footer,
  children,
}: {
  n: number
  title: string
  testId: string
  footer?: ReactNode
  children: ReactNode
}) {
  return (
    <li className="flex gap-3 border-t py-3 first:border-t-0">
      <span className="flex h-6 w-6 flex-shrink-0 items-center justify-center rounded-full bg-blue-100 text-xs font-medium text-blue-800 dark:bg-blue-950 dark:text-blue-200">
        {n}
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-1.5">
        <p className="font-medium">{title}</p>
        <ul className="flex max-w-sm flex-col gap-1" data-testid={testId}>
          {children}
        </ul>
        {footer}
      </div>
    </li>
  )
}

function Badge({ children }: { children: ReactNode }) {
  return (
    <span className="flex items-center gap-1 rounded-md bg-primary/10 px-2 py-1 text-primary">
      {children}
    </span>
  )
}

function FlowRow({
  flow,
  muted,
  bold,
  struck,
  change,
  tag,
  nameOf,
  money,
}: {
  flow: Flow
  muted?: boolean
  bold?: boolean
  /** Settled entirely by the steps. */
  struck?: boolean
  /** What the steps add (+) or take off (−). */
  change?: number
  tag?: string
  nameOf: NameOf
  money: Money
}) {
  return (
    <li
      className={cn(
        'flex items-center gap-1.5',
        (muted || struck) && 'text-muted-foreground',
        struck && 'line-through',
      )}
    >
      <span className="truncate">{nameOf(flow.from)}</span>
      <ArrowRight className="w-3.5 h-3.5 flex-shrink-0" aria-label="→" />
      <span className="truncate">{nameOf(flow.to)}</span>
      {tag && (
        <span className="rounded bg-muted px-1.5 text-xs no-underline">
          {tag}
        </span>
      )}
      <span className="ml-auto flex gap-2 pl-2 whitespace-nowrap tabular-nums">
        <span
          className={cn(
            change !== undefined && 'text-muted-foreground',
            bold && 'font-semibold',
          )}
        >
          {money(flow.amount)}
        </span>
        {change !== undefined && change !== 0 && (
          <span className="font-medium text-blue-700 dark:text-blue-300">
            {change < 0 ? '−' : '+'}
            {money(Math.abs(change))}
          </span>
        )}
      </span>
    </li>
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
