import { addExpense, createGroup, uniqueSuffix } from './app'
import { expect, test } from './fixtures'
import { money } from './ui'

/**
 * "My settlement detail": per person, the expenses behind what the signed-in
 * member sends or receives, and what to actually transfer when the suggested
 * transfers combine amounts between several people.
 */
test('explains per person which expenses make up the amounts', async ({
  page,
}) => {
  const groupId = await createGroup(page, {
    name: `E2E My Balance ${uniqueSuffix()}`,
    participants: ['Alice', 'Bob', 'Carol'],
  })
  await addExpense(page, groupId, {
    title: 'Lunch',
    amount: '96',
    paidBy: 'Bob',
  })
  await addExpense(page, groupId, {
    title: 'Snacks',
    amount: '30',
    paidBy: 'Alice',
  })
  await addExpense(page, groupId, {
    title: 'Taxi',
    amount: '60',
    paidBy: 'Alice',
    paidFor: ['Alice', 'Carol'],
  })

  // Reached from the settlement card on the group home.
  await page.goto(`/groups/${groupId}`)
  await page.getByRole('link', { name: 'See the details' }).click()
  await page.waitForURL(new RegExp(`/groups/${groupId}/my-balance$`))

  // What to do: Carol pays Alice 18 and Alice sends nothing. Per person
  // Carol owes her 40 and she owes Bob 32 - 10 = 22; Carol pays Bob that 22.
  await expect(page.getByTestId('my-balance-receive-total')).toHaveText(
    money(18),
  )
  await expect(page.getByTestId('my-balance-send-total')).toHaveCount(0)
  const carol = page
    .getByTestId('my-balance-person')
    .filter({ hasText: 'Carol' })
  const bob = page.getByTestId('my-balance-person').filter({ hasText: 'Bob' })
  await expect(carol.getByTestId('my-balance-person-amount')).toHaveText(
    money(18),
  )
  await expect(bob.getByTestId('my-balance-person-amount')).toHaveText(money(0))
  // Why, without opening anything.
  await expect(bob.getByTestId('my-balance-person-reason')).toHaveText(
    `Included in another transfer · ${money(22)} from the expenses · ${money(22)} paid by Carol instead`,
  )
  await expect(carol.getByTestId('my-balance-person-reason')).toHaveText(
    `${money(40)} from the expenses · ${money(22)} paid to Bob directly`,
  )

  // Bob's row opens the calculation: 32 − 10 = 22, handed over to Carol.
  await bob.locator('summary').click()
  await expect(
    bob.getByTestId('my-balance-item').filter({ hasText: 'Lunch' }),
  ).toContainText(`Bob paid ${money(96)} ÷ 3`)
  await expect(bob.getByTestId('my-balance-person-formula')).toHaveText(
    `${money(32)} − ${money(10)} = to send ${money(22)}`,
  )
  await expect(bob.getByTestId('my-balance-adjustments')).toContainText(
    `paid by Carol instead−${money(22)}`,
  )

  // Why: three steps, folded by default.
  const why = page.getByTestId('my-balance-simplified')
  await why.locator('summary').click()
  await expect(why.getByTestId('my-balance-flow-before')).toContainText(
    `Carol→Me${money(40)}`,
  )
  await expect(why.getByTestId('my-balance-flow-before')).toContainText(
    `Me→Bob${money(22)}`,
  )
  await expect(why.getByTestId('my-balance-shifts')).toContainText(
    `Carol pays Bob directly the ${money(22)} they owe you.`,
  )
  await expect(why.getByTestId('my-balance-flow-after')).toHaveText(
    `Carol→Me${money(18)}`,
  )

  // Alice paid 90 and her share is 32 + 10 + 30 = 72: she gets 18 back.
  const formula = page.getByTestId('my-balance-formula')
  await expect(formula).toContainText(money(90))
  await expect(formula).toContainText(money(72))
  await expect(formula).toContainText(`Left to receive${money(18)}`)

  await carol.locator('summary').click()
  await expect(carol.getByTestId('my-balance-item')).toHaveCount(2)

  // Each item opens its expense.
  await carol.getByTestId('my-balance-item').filter({ hasText: 'Taxi' }).click()
  await page.waitForURL(new RegExp(`/groups/${groupId}/expenses/.+/edit$`))
})
