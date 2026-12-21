import { chromium } from 'playwright'
import { spawn } from 'node:child_process'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import assert from 'node:assert/strict'

// Drives the real Studio with a scripted Claude: no tokens, real files, Git and checks.
// Starts its own server, so stop any Studio running in this checkout first.
const port = process.env.STUDIO_PORT || '4377'
const log = resolve('.studio/fake-claude.jsonl')
mkdirSync('.studio', { recursive: true })
writeFileSync(log, '')
const runs = (): { session: string; resumed?: string; fork: boolean; cost: number }[] =>
  readFileSync(log, 'utf8')
    .split('\n')
    .filter(Boolean)
    .map((line) => JSON.parse(line))
async function studio() {
  const child = spawn(process.execPath, ['apps/server/main.ts'], {
    env: {
      ...process.env,
      STUDIO_PORT: port,
      PATH: resolve('tests/fake-claude') + ':' + process.env.PATH,
    },
    stdio: ['ignore', 'pipe', 'inherit'],
  })
  await new Promise<void>((ok, fail) => {
    child.once('exit', () => fail(Error('Studio did not start')))
    child.stdout.on('data', (data) => String(data).includes('Shop Studio http') && ok())
  })
  return () =>
    new Promise<void>((ok) => {
      child.once('exit', () => ok())
      child.kill('SIGTERM')
    })
}
let stop = await studio()
const browser = await chromium.launch()
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 940 } })
  page.setDefaultTimeout(60000)
  page.on('pageerror', (e) => console.error(e.message))
  await page.goto('http://127.0.0.1:' + port)
  const shop = page.frameLocator('[title="Application preview"]')
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  const box = page.getByLabel('Describe a change')
  const title = (name: string) => shop.getByRole('heading', { name, exact: true }).waitFor()
  const checked = page.getByText('Shop checks passed', { exact: true })
  const progress = page.getByRole('region', { name: 'Agent progress' })
  const queue = page.getByRole('list', { name: 'Waiting messages' })
  const send = async (text: string, name = 'Send request') => {
    await box.fill(text)
    await button(name).click()
  }
  const step = (name: string) => console.log('✓', name)

  const previous = await page.locator('.branch').textContent()
  await button('New proposal').click()
  // Studio clears the composer once this command returns.
  const opened = page.waitForResponse('**/command')
  await button('Start new proposal').click()
  await opened
  await page.waitForTimeout(500)
  await page.waitForFunction((old) => document.querySelector('.branch')?.textContent !== old, previous)

  await send('title "One"')
  await title('One')
  await checked.waitFor()
  await send('title "Two"')
  await title('Two')
  await checked.waitFor()
  const [one, two] = runs()
  assert.equal(two.resumed, one.session)
  assert(two.fork)
  // Two runs of 0.25. The second reports 0.50 for the conversation, which must not count twice.
  await page.getByText('· $0.50', { exact: true }).waitFor()
  await button('Version history').click()
  assert.equal(await page.getByLabel('Saved versions').getByText('$0.25').count(), 2)
  await page.screenshot({ path: '.studio/agent-cost.png' })
  await button('Close dialog').click()
  step('follow-ups continue the conversation and each run is counted once')

  await button('Undo last edit').click()
  await title('One')
  await checked.waitFor()
  await send('title "Three"')
  await title('Three')
  await checked.waitFor()
  assert.equal(runs().at(-1)?.resumed, one.session)
  step('after undo Claude continues from the version it returned to')

  await send('wait')
  await progress.getByText('Reading the shop code').waitFor()
  await send('title "Steered"', 'Send while working')
  await title('Steered')
  await page.getByText('Took your message into account.', { exact: false }).waitFor()
  await page.locator('.user', { hasText: 'title "Steered"' }).waitFor()
  step('a message reaches Claude mid-run')
  // The checks are running now, so this one has to wait its turn.
  await progress.getByText('Verification', { exact: false }).waitFor()
  await send('title "Queued"', 'Send while working')
  await queue.getByText('Up next').waitFor()
  await page.screenshot({ path: '.studio/agent-queue.png' })
  await title('Queued')
  await queue.waitFor({ state: 'detached' })
  await checked.waitFor()
  step('a message sent during the checks runs afterwards')

  await send('break it, title "Repaired"')
  await progress.getByText('Fixing what the checks found').waitFor()
  await page.getByText('Fixed the type error.').waitFor()
  await checked.waitFor()
  await title('Repaired')
  await button('Version history').click()
  await page.getByLabel('Saved versions').getByText('$0.50').waitFor()
  await button('Close dialog').click()
  step('a failed check is fixed automatically, as one version')

  const versions = await page.locator('.revisionBar .count').innerText()
  await send('ask me first')
  const answers = page.getByRole('group', { name: 'Which title?' })
  await answers.waitFor()
  await progress.getByText('Waiting for your answer').waitFor()
  assert.equal(await page.locator('.revisionBar .count').innerText(), versions)
  await page.screenshot({ path: '.studio/agent-question.png' })
  await stop()
  stop = await studio()
  await page.goto('http://127.0.0.1:' + port)
  await answers.getByRole('button', { name: 'title "Wine"' }).click()
  await title('Wine')
  await checked.waitFor()
  assert.equal(await answers.count(), 0)
  assert.equal(runs().at(-1)?.resumed, runs().at(-2)?.session)
  step('a question survives a restart and its answer continues the conversation')

  await send('break it unfixable')
  await progress.getByText('Verification', { exact: false }).waitFor()
  await send('title "Later"', 'Send while working')
  await page.getByText('Checks still fail after one automatic fix.', { exact: false }).waitFor()
  await queue.getByText('Not sent').waitFor()
  await queue.getByRole('button').click()
  await queue.waitFor({ state: 'detached' })
  assert.equal(await box.inputValue(), 'title "Later"')
  await box.fill('')
  step('one fix attempt only, and waiting messages stay with the user after a failure')

  await button('Undo last edit').click()
  await title('Wine')
  await checked.waitFor()
  await send('wait')
  await progress.getByText('Reading the shop code').waitFor()
  await button('Cancel edit').click()
  await page.getByText('Cancelled. The previous revision is preserved.').waitFor()
  const before = runs().at(-1)?.session
  // Forget every saved conversation. Studio has to start over instead of getting stuck.
  await send('title "After cancel"')
  await title('After cancel')
  await checked.waitFor()
  assert(runs().at(-1)?.resumed)
  assert(before)
  writeFileSync(log, '')
  await send('title "Fresh"')
  await title('Fresh')
  await checked.waitFor()
  assert.equal(runs().length, 1)
  assert.equal(runs()[0].resumed, undefined)
  step('cancelling keeps the conversation, and a missing one starts fresh')

  await page.setViewportSize({ width: 390, height: 844 })
  assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
  console.log('Agent journey passed')
} catch (e) {
  await browser.contexts()[0]?.pages()[0]?.screenshot({ path: '.studio/agent-failure.png' })
  throw e
} finally {
  await browser.close()
  await stop()
}
