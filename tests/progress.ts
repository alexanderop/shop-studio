import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { fresh } from '../packages/core/proposal.ts'

// Play back a run in this browser only. Never submit an edit to the active shop.
const browser = await chromium.launch()
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 940 } })
  page.setDefaultTimeout(15000)
  let send: (data: string) => void = () => {
    throw Error('Studio socket unavailable')
  }
  const state = fresh('proposal-test', 'base')
  state.messages = [{ role: 'user', text: 'Add a dark mode toggle' }]
  state.phase = 'editing'
  const push = () =>
    send(
      JSON.stringify({
        state,
        project: { name: 'Grove Market', suggestions: [] },
        proposals: [],
        files: [],
        requests: [],
        previewUrl: preview,
        shots: [],
        patch: '',
        planning: false,
      }),
    )
  let preview = ''
  await page.routeWebSocket('**/events', (ws) => {
    const server = ws.connectToServer()
    server.onMessage((raw) => {
      const incoming = JSON.parse(String(raw))
      if (preview || !incoming.previewUrl) return
      preview = incoming.previewUrl
      send = (data) => ws.send(data)
      state.activity = ['Opening project sources', 'Read · App.vue', 'Edit · shop.css']
      push()
    })
  })
  await page.goto('http://127.0.0.1:' + (process.env.STUDIO_PORT || 4177))
  const card = page.getByRole('region', { name: 'Agent progress' })
  const details = card.getByRole('list', { name: 'Technical details' })
  await card.getByText('Editing your shop').waitFor()
  assert.equal(await card.count(), 1)
  assert.equal(await details.isVisible(), false)
  await card.getByRole('button').click()
  await details.getByText('Edit · shop.css', { exact: false }).waitFor()
  await page.getByText('Live preview', { exact: true }).waitFor()
  const frame = page.frameLocator('iframe')
  await frame.locator('[data-product="1"]').waitFor()
  await card.screenshot({ path: '.studio/agent-progress.png' })
  await frame.locator('#app').evaluate((el) => el.replaceChildren())
  await page.getByText('Preview didn’t render').waitFor()
  assert.equal(await page.getByText('Live preview', { exact: true }).count(), 0)
  await page.getByRole('button', { name: 'Try again' }).click()
  await frame.locator('[data-product="1"]').waitFor()
  const src = await page.locator('iframe').getAttribute('src')
  state.head = 'revision'
  state.phase = 'checking'
  state.activity = [...state.activity, 'TypeScript passed']
  push()
  await card.getByText('Testing the desktop layout').waitFor()
  await details.getByText('TypeScript passed', { exact: false }).waitFor()
  assert.notEqual(await page.locator('iframe').getAttribute('src'), src)
  await frame.locator('[data-product="1"]').waitFor()
  state.phase = 'review'
  state.verified = state.head
  push()
  await card.getByText('Shop checks passed').waitFor()
  await card.getByRole('button').click()
  assert.equal(await details.isVisible(), false)
  state.verified = ''
  state.messages = [...state.messages, { role: 'error', text: 'Verification failed' }]
  push()
  await card.getByText('Needs attention').waitFor()
  console.log(
    'Passed progress playback, expandable details, blank preview recovery and revision refresh',
  )
} finally {
  await browser.close()
}
