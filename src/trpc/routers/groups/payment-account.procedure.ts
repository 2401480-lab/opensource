import { prisma } from '@/lib/prisma'
import { groupProcedure } from '@/trpc/init'
import { z } from 'zod'

/**
 * Where to pay a member of this group back. Only members of the group may
 * ask (groupProcedure), and only about a participant of that same group who
 * is linked to an account. Unclaimed participants have no account to show.
 */
export const getPaymentAccountProcedure = groupProcedure
  .input(z.object({ participantId: z.string().min(1).max(64) }))
  .query(async ({ input }) => {
    const participant = await prisma.participant.findFirst({
      where: { id: input.participantId, groupId: input.groupId },
      select: {
        userId: true,
        user: {
          select: {
            paymentAccount: {
              select: {
                bankName: true,
                accountNumber: true,
                accountHolder: true,
                payLink: true,
              },
            },
          },
        },
      },
    })
    return {
      // false: nobody has claimed this participant, so nobody can add an
      // account for them (accounts are never entered on someone's behalf).
      linked: !!participant?.userId,
      account: participant?.user?.paymentAccount ?? null,
    }
  })
