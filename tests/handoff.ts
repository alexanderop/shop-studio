import { chromium, type Page } from 'playwright'
import { execFileSync, spawn } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import assert from 'node:assert/strict'

// The whole loop from the shop to an accepted pull request, with a scripted Claude, a local
// repository as "origin" and a fake GitHub CLI. Nothing leaves this machine.
// Starts its own servers, so stop any Studio running in this checkout first.
const port = process.env.STUDIO_PORT || '4377'
const origin = resolve('.studio/fake-origin.git')
const hub = resolve('.studio/fake-github.json')
mkdirSync('.studio', { recursive: true })
writeFileSync('.studio/fake-claude.jsonl', '')
rmSync(origin, { recursive: true, force: true })
rmSync(hub, { force: true })
const git = (...args: string[]) => execFileSync('git', args, { encoding: 'utf8', stdio: 'pipe' }).trim()
const remote = (...args: string[]) => git('-C', origin, ...args)
git('init', '-q', '--bare', origin)
git('push', '-q', origin, 'main:refs/heads/main')
const env = {
  ...process.env,
  STUDIO_PORT: port,
  STUDIO_REVIEW_INTERVAL: '1500',
  FAKE_ORIGIN: origin,
  FAKE_GITHUB: hub,
  PATH: [resolve('tests/fake-claude'), resolve('tests/fake-github'), process.env.PATH].join(':'),
}
async function start(ready: string, ...args: string[]) {
  const child = spawn(process.execPath, args, { env, stdio: ['ignore', 'pipe', 'inherit'] })
  await new Promise<void>((ok, fail) => {
    child.once('exit', () => fail(Error('Did not start: ' + args.join(' '))))
    child.stdout.on('data', (data) => String(data).includes(ready) && ok())
  })
  return () =>
    new Promise<void>((ok) => {
      child.once('exit', () => ok())
      child.kill('SIGTERM')
    })
}
type Hub = {
  pr: { title: string; body: string; branch: string; state: string; merged?: string }
  comments: object[]
  inline: object[]
}
const read = (): Hub => JSON.parse(readFileSync(hub, 'utf8'))
function change(edit: (db: Hub) => void) {
  const db = read()
  edit(db)
  writeFileSync(hub, JSON.stringify(db))
}
let id = 1
const says = (body: string, author_association = 'OWNER') => ({
  id: id++,
  user: { login: 'dana', type: 'User' },
  body,
  author_association,
})
const stops = [await start('Shop Studio http', 'apps/server/main.ts')]
const browser = await chromium.launch()
let studio: Page | undefined
try {
  stops.push(await start('ready', 'node_modules/vite/bin/vite.js', 'apps/storefront'))
  const context = await browser.newContext({ viewport: { width: 1440, height: 940 } })
  context.setDefaultTimeout(60000)
  const step = (name: string) => console.log('✓', name)

  const shop = await context.newPage()
  shop.on('pageerror', (e) => console.error('shop', e.message))
  await shop.goto('http://127.0.0.1:4178')
  await shop.getByText('Helles Lager').first().waitFor()
  await shop.getByRole('button', { name: 'Suggest a change' }).click()
  await shop.getByRole('heading', { level: 1 }).hover()
  await shop.screenshot({ path: '.studio/handoff-shop.png' })
  const popup = context.waitForEvent('page')
  await shop.getByRole('heading', { level: 1 }).click()
  const page = (studio = await popup)
  page.on('pageerror', (e) => console.error('studio', e.message))
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  await page.locator('.branch').waitFor()
  const fresh = button('Start a new change')
  await page.locator('.chip').or(fresh).first().waitFor()
  if (await fresh.isVisible()) await fresh.click()
  await page.locator('.chip', { hasText: 'Drinks & more' }).waitFor()
  assert(!page.url().includes('suggest'))
  step('the shop opens Studio with the picked element')

  const box = page.getByLabel('Describe a change')
  const preview = page.frameLocator('[title="Application preview"]')
  const title = (name: string) => preview.getByRole('heading', { name, exact: true }).waitFor()
  const checked = page.getByText('Shop checks passed', { exact: true })
  const panel = page.getByRole('region', { name: 'Developer review' })
  await box.fill('title "Fresh drinks" for @everyone')
  await button('Send request').click()
  await title('Fresh drinks')
  await checked.waitFor()
  await button('Review and send to developer').click()
  assert.equal(
    await page.getByLabel('Name of this change').inputValue(),
    'Show Fresh drinks as the title',
  )
  assert.equal(
    await page.getByLabel('Check 1', { exact: true }).inputValue(),
    'The title reads Fresh drinks',
  )
  await button('Add a check').click()
  await page.getByLabel('Check 2', { exact: true }).fill('It fits on a phone')
  await page.screenshot({ path: '.studio/handoff-send.png' })
  const dialog = page.getByRole('dialog')
  assert.doesNotMatch(await dialog.innerText(), /App\.vue|[a-f0-9]{7}/)
  await dialog.getByRole('button', { name: 'Send to developer' }).click()
  await panel.getByText('With your developer').waitFor()
  const { pr } = read()
  const evidence = 'studio-evidence/' + pr.branch
  assert.equal(pr.title, 'feat: show Fresh drinks as the title')
  assert.match(pr.body, /> title "Fresh drinks" for @​everyone/)
  assert.match(pr.body, /- \[ \] It fits on a phone/)
  assert.match(pr.body, /Only the interface changes/)
  assert.equal(remote('ls-tree', '--name-only', evidence).split('\n').length, 4)
  assert(pr.body.includes('/blob/' + remote('rev-parse', evidence) + '/after-phone.png?raw=true'))
  assert.equal(remote('diff', '--name-only', 'main...' + pr.branch), 'apps/storefront/App.vue')
  writeFileSync('.studio/handoff-pr.md', pr.body)
  await page.screenshot({ path: '.studio/handoff-sent.png' })
  step('sending creates a pull request with the request, criteria, risks and screenshots')

  change((db) => {
    db.comments.push(says('Do something else entirely', 'NONE'))
    db.inline.push({
      ...says('Please use title "Cold drinks" here'),
      path: 'apps/storefront/App.vue',
      line: 9,
    })
  })
  await panel.getByText('Your developer replied').waitFor()
  await panel.getByText('Please use title "Cold drinks" here').waitFor()
  assert.equal(await panel.getByText('Do something else').count(), 0)
  await page.screenshot({ path: '.studio/handoff-feedback.png' })
  await button('Let Claude fix it').click()
  await title('Cold drinks')
  await checked.waitFor()
  await panel.getByText('Your latest changes have not been sent yet.').waitFor()
  await button('Review and send the update').click()
  await page.getByRole('dialog').getByRole('button', { name: 'Send update' }).click()
  await panel.getByText('With your developer').waitFor()
  assert.equal(await panel.getByText('Cold drinks').count(), 0)
  assert.equal(read().comments.length, 2)
  assert.match(JSON.stringify(read().comments[1]), /Updated in Shop Studio.*The title reads Cold drinks/)
  assert.equal(remote('log', '--format=%s', 'main..' + pr.branch).split('\n').length, 2)
  step('developer feedback is fixed on the same pull request, strangers are ignored')

  change((db) => db.comments.push(says('Nice, thank you!')))
  await button('Mark as done: Nice, thank you!').click()
  await panel.getByText('With your developer').waitFor()
  await page.waitForTimeout(2500)
  assert.equal(await panel.getByText('Nice, thank you!').count(), 0)
  step('a comment without work can be marked as done')

  // Undo after sending is a new commit, never a rewrite.
  await button('Undo last edit').click()
  await title('Fresh drinks')
  await checked.waitFor()
  const sent = remote('rev-parse', pr.branch)
  const commit = remote(
    '-c',
    'user.name=Dana',
    '-c',
    'user.email=dana@example.com',
    'commit-tree',
    pr.branch + '^{tree}',
    '-p',
    pr.branch,
    '-m',
    'fix: polish',
  )
  remote('update-ref', 'refs/heads/' + pr.branch, commit)
  assert.notEqual(sent, commit)
  await panel.getByText('A developer is finishing this').waitFor()
  assert(await box.isDisabled())
  assert.equal(await button('Review and send the update').count(), 0)
  await page.screenshot({ path: '.studio/handoff-developer.png' })
  assert.equal(remote('rev-parse', pr.branch), commit)
  step('once a developer pushes, Studio stops editing')

  change((db) => Object.assign(db.pr, { state: 'closed', merged: '2026-01-01T00:00:00Z' }))
  await panel.getByText('It is part of the shop’s code').waitFor()
  await page.screenshot({ path: '.studio/handoff-merged.png' })
  await page.setViewportSize({ width: 390, height: 844 })
  assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
  step('the requester sees that it was accepted')

  // A second suggestion must not touch the accepted one.
  await page.setViewportSize({ width: 1440, height: 940 })
  await shop.bringToFront()
  await shop.getByRole('button', { name: 'Suggest a change' }).click()
  await shop.getByRole('button', { name: 'Whole page' }).click()
  await button('Start a new change').waitFor()
  assert.equal(await button('Add to this one').count(), 0)
  await button('Start a new change').click()
  await page.locator('.chip', { hasText: 'Whole page' }).waitFor()
  await page.getByText('What should we build?').waitFor()
  step('the next suggestion starts a new change in the same tab')
  console.log('Handoff journey passed')
} catch (e) {
  await studio?.screenshot({ path: '.studio/handoff-failure.png' })
  if (existsSync(hub)) console.error(readFileSync(hub, 'utf8').slice(0, 3000))
  throw e
} finally {
  await browser.close()
  for (const stop of stops) await stop()
}
