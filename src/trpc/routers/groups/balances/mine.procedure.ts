import { getGroupExpenses } from '@/lib/api'
import { getBalances, getSuggestedReimbursements } from '@/lib/balances'
import { getMyLedger, getPairwiseOwes } from '@/lib/my-ledger'
import { explainSimplification } from '@/lib/simplification'
import { groupProcedure } from '@/trpc/init'

/**
 * The signed-in member's settlement detail: per person, the expenses and
 * transfers behind what they owe or are owed, plus the suggested transfers
 * that involve them. Always computed for the caller's own participant.
 * All suggested transfers are included too (the settlements page already
 * shows them to every member), and the steps that explain how amounts were
 * combined. Those only name debts between other members that the steps use,
 * which follow from the group's expenses every member can already see.
 */
export const myGroupBalanceProcedure = groupProcedure.query(
  async ({ ctx, input: { groupId } }) => {
    const me = ctx.membership.participantId
    const expenses = await getGroupExpenses(groupId)
    const reimbursements = getSuggestedReimbursements(getBalances(expenses))
    const ledger = getMyLedger(expenses, me)
    return {
      participantId: me,
      ledger,
      toSend: reimbursements.filter((r) => r.from === me),
      toReceive: reimbursements.filter((r) => r.to === me),
      reimbursements,
      simplification: explainSimplification(
        me,
        ledger.people,
        reimbursements,
        getPairwiseOwes(expenses),
      ),
    }
  },
)
