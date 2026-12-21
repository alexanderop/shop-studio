import type { Page } from 'playwright'
// Trusted project adapter. The editable source tree is the only content exposed to the agent.
export const project = {
  name: 'Grove Market',
  source: 'apps/storefront',
  async ready(page: Page) {
    await page.getByRole('button', { name: 'Add Helles Lager', exact: true }).waitFor()
  },
  async check(page: Page) {
    if (await page.getByRole('button', { name: 'Reviews for Helles Lager' }).count()) {
      await page.getByRole('button', { name: 'Reviews for Helles Lager' }).click()
      await page.getByRole('button', { name: '4 stars' }).click()
      await page.getByRole('dialog').getByLabel('Your review').fill('Verification sample')
      await page.getByRole('button', { name: 'Post review' }).click()
      await page.getByRole('dialog').waitFor({ state: 'hidden' })
      await page.reload()
      await page.getByRole('button', { name: 'Reviews for Helles Lager' }).click()
      await page.getByText('Verification sample', { exact: false }).first().waitFor()
      await page.getByRole('dialog').getByLabel('Close reviews').click()
    }
    await page.getByRole('button', { name: 'Add Helles Lager', exact: true }).click()
    await page.getByRole('button', { name: 'Cart 1' }).waitFor()
    await page.getByLabel('Search products').click()
    await page.getByLabel('Search drinks').fill('Pale Ale')
    await page.getByText('Pale Ale 0.0%', { exact: true }).first().waitFor()
    if (await page.getByText('Helles Lager', { exact: true }).count())
      throw Error('Search still shows unrelated drinks')
  },
  suggestions: [
    {
      label: 'Add an age warning',
      prompt:
        'Add an age restriction badge below the price on alcoholic product cards. Use the existing catalog age label.',
    },
    {
      label: 'Add a compact view',
      prompt:
        'Add a compact view toggle that lets shoppers switch between the current grid and a condensed list.',
    },
    {
      label: 'Design a dark theme',
      prompt: 'Add a dark theme with a toggle in the header. Remember the choice on reload.',
    },
  ],
}
