import { createTRPCRouter } from '@/trpc/init'
import { activitiesRouter } from '@/trpc/routers/groups/activities'
import { groupBalancesRouter } from '@/trpc/routers/groups/balances'
import { createGroupProcedure } from '@/trpc/routers/groups/create.procedure'
import { deleteGroupProcedure } from '@/trpc/routers/groups/delete.procedure'
import { groupExpensesRouter } from '@/trpc/routers/groups/expenses'
import { groupFundRouter } from '@/trpc/routers/groups/fund'
import { getGroupProcedure } from '@/trpc/routers/groups/get.procedure'
import { groupInvitesRouter } from '@/trpc/routers/groups/invites'
import { groupMembersRouter } from '@/trpc/routers/groups/members'
import { restoreGroupProcedure } from '@/trpc/routers/groups/restore.procedure'
import { groupSettlementsRouter } from '@/trpc/routers/groups/settlements'
import { groupStatsRouter } from '@/trpc/routers/groups/stats'
import { updateGroupProcedure } from '@/trpc/routers/groups/update.procedure'
import { getGroupDetailsProcedure } from './getDetails.procedure'
import { listGroupsProcedure } from './list.procedure'
import { getPaymentAccountProcedure } from './payment-account.procedure'

export const groupsRouter = createTRPCRouter({
  expenses: groupExpensesRouter,
  balances: groupBalancesRouter,
  stats: groupStatsRouter,
  activities: activitiesRouter,
  invites: groupInvitesRouter,
  members: groupMembersRouter,
  fund: groupFundRouter,
  settlements: groupSettlementsRouter,

  get: getGroupProcedure,
  getDetails: getGroupDetailsProcedure,
  list: listGroupsProcedure,
  create: createGroupProcedure,
  update: updateGroupProcedure,
  delete: deleteGroupProcedure,
  restore: restoreGroupProcedure,
  paymentAccount: getPaymentAccountProcedure,
})
