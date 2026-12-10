import { paymentAccountSchema } from '@/lib/payment-account'
import { prisma } from '@/lib/prisma'
import { createTRPCRouter, protectedProcedure } from '@/trpc/init'

const select = {
  bankName: true,
  accountNumber: true,
  accountHolder: true,
  payLink: true,
} as const

/**
 * The signed-in user's own settings outside any group. Every procedure acts
 * on `ctx.user.id` only: nobody can read or change another user's account.
 */
export const accountRouter = createTRPCRouter({
  paymentAccount: protectedProcedure.query(async ({ ctx }) => {
    return prisma.paymentAccount.findUnique({
      where: { userId: ctx.user.id },
      select,
    })
  }),

  updatePaymentAccount: protectedProcedure
    .input(paymentAccountSchema)
    .mutation(async ({ ctx, input }) => {
      const empty = Object.values(input).every((value) => value === null)
      if (empty) {
        await prisma.paymentAccount.deleteMany({
          where: { userId: ctx.user.id },
        })
        return null
      }
      return prisma.paymentAccount.upsert({
        where: { userId: ctx.user.id },
        create: { userId: ctx.user.id, ...input },
        update: input,
        select,
      })
    }),
})
