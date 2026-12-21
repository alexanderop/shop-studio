// A small, fixed MCP surface. No URL, script or command is supplied by the agent.
import { createInterface } from 'node:readline'
import { sources } from './files.ts'
import { unlinkSync } from 'node:fs'
import { chromium } from 'playwright'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { fileURLToPath } from 'node:url'
import { Schema as S } from 'effect'
import { Question } from '../../packages/core/proposal.ts'
import { Working } from '../../packages/core/spot.ts'
import { Handoff } from '../../packages/core/handoff.ts'
const url = process.argv[2]
if (!/^http:\/\/127\.0\.0\.1:\d+\/$/.test(url)) throw Error('Missing local preview')
const tools = [
  {
    name: 'working_on',
    description:
      'Tell the user what you are about to change. Studio marks that place in the preview they are watching and lists it as finished afterwards. Call it right before each visible change, not after, and again for each separate change. Point at the template lines that render the thing, also when you will edit a script, style or API file. Nothing else depends on the result.',
    inputSchema: {
      type: 'object',
      properties: {
        file: {
          type: 'string',
          maxLength: 200,
          description: 'Relative path of the .vue file, e.g. App.vue',
        },
        from: {
          type: 'integer',
          minimum: 1,
          description: 'First template line of the element, as Read shows it now',
        },
        to: { type: 'integer', minimum: 1, description: 'Last template line of the element' },
        done: {
          type: 'string',
          maxLength: 40,
          description: 'The finished change as a past tense verb, capitalized, e.g. "Resized"',
        },
        what: {
          type: 'string',
          maxLength: 60,
          description:
            'The thing in a few plain words without an article, as someone looking at the page would name it, e.g. "hero title". Never a tag, class, component or file name.',
        },
      },
      required: ['file', 'from', 'to', 'done', 'what'],
      additionalProperties: false,
    },
  },
  {
    name: 'ask',
    description:
      'Ask the user one question with 2 to 4 short answers to pick from. Use only when the request is ambiguous and a wrong guess would waste their time. Call it before changing any file, then end your turn. The answer arrives as the next message.',
    inputSchema: {
      type: 'object',
      properties: {
        question: { type: 'string', maxLength: 400 },
        options: {
          type: 'array',
          minItems: 2,
          maxItems: 4,
          items: { type: 'string', maxLength: 120 },
        },
      },
      required: ['question', 'options'],
      additionalProperties: false,
    },
  },
  {
    name: 'handoff',
    description:
      'Describe the finished change. Call it once, after your last file change. Cover the whole proposal so far, including earlier requests that are still part of it, not only the latest one. The user checks this text and a developer receives it as the pull request.',
    inputSchema: {
      type: 'object',
      properties: {
        title: {
          type: 'string',
          minLength: 3,
          maxLength: 80,
          description: 'What users get, in plain words, imperative, e.g. "Show the age limit on beer"',
        },
        summary: {
          type: 'string',
          minLength: 3,
          maxLength: 600,
          description:
            'What changed for users, in 1 to 3 plain sentences. No file names or code. Mention anything you decided yourself or left out.',
        },
        criteria: {
          type: 'array',
          minItems: 1,
          maxItems: 8,
          items: { type: 'string', minLength: 3, maxLength: 200 },
          description:
            'Statements someone can check by using the page, e.g. "Beer cards show 16+ below the price". Only what was asked for, one behavior each.',
        },
      },
      required: ['title', 'summary', 'criteria'],
      additionalProperties: false,
    },
  },
  {
    name: 'api',
    description: 'Test a local /api/ route. Writes affect only this proposal database.',
    inputSchema: {
      type: 'object',
      properties: {
        path: { type: 'string' },
        method: { enum: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'] },
        body: {},
      },
      required: ['path'],
      additionalProperties: false,
    },
  },
  {
    name: 'remove',
    description: 'Delete one existing project source file by relative path. Never deletes directories.',
    inputSchema: {
      type: 'object',
      properties: { file: { type: 'string' } },
      required: ['file'],
      additionalProperties: false,
    },
  },
  {
    name: 'inspect',
    description:
      'Render the current local app in Chromium. Returns screenshot, visible page text and errors. Optionally click one visible element by exact text or click a button by its accessible name (including icon-only buttons) with buttonName.',
    inputSchema: {
      type: 'object',
      properties: {
        mobile: { type: 'boolean' },
        click: { type: 'string' },
        buttonName: { type: 'string' },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'check',
    description: 'Run the trusted project TypeScript check on current sources.',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
  },
]
async function call(name: string, args: unknown) {
  // Studio reads the question from the tool call itself. Ending the turn means nothing has to
  // stay running while the user thinks, and a restart loses nothing.
  if (name === 'ask') {
    if (!S.is(Question)(args)) throw Error('Provide a question and 2 to 4 short options')
    return [
      { type: 'text', text: 'The user can see the question. End your turn now. Do not change files.' },
    ]
  }
  if (name === 'working_on') {
    if (!S.is(Working)(args)) throw Error('Provide file, from, to, done and what')
    return [{ type: 'text', text: 'Noted.' }]
  }
  if (name === 'handoff') {
    if (!S.is(Handoff)(args)) throw Error('Provide title, summary and 1 to 8 criteria within the limits')
    return [{ type: 'text', text: 'Saved. The user can edit it before sending.' }]
  }
  if (name === 'api') {
    if (!args || typeof args !== 'object' || !('path' in args) || typeof args.path !== 'string')
      throw Error('Missing API path')
    const endpoint = new URL(args.path, url)
    const method = 'method' in args ? String(args.method) : 'GET'
    if (
      endpoint.origin !== new URL(url).origin ||
      !endpoint.pathname.startsWith('/api/') ||
      !['GET', 'POST', 'PUT', 'PATCH', 'DELETE'].includes(method)
    )
      throw Error('Use a local API path')
    const response = await fetch(endpoint, {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: method === 'GET' ? undefined : JSON.stringify('body' in args ? args.body : null),
      redirect: 'error',
      signal: AbortSignal.timeout(9000),
    })
    return [{ type: 'text', text: response.status + ' ' + (await response.text()).slice(0, 7000) }]
  }
  if (name === 'remove') {
    if (
      !args ||
      typeof args !== 'object' ||
      !('file' in args) ||
      typeof args.file !== 'string' ||
      args.file === 'index.html' ||
      !sources(process.cwd()).has(args.file)
    )
      throw Error('Not an editable source file')
    unlinkSync(args.file)
    return [{ type: 'text', text: 'Removed ' + args.file }]
  }
  if (name === 'check') return [{ type: 'text', text: await typecheck(process.cwd()) }]
  if (name !== 'inspect') throw Error('Unknown tool')
  const mobile = !!args && typeof args === 'object' && 'mobile' in args && args.mobile === true
  const browser = await chromium.launch()
  try {
    const page = await browser.newPage({
      viewport: mobile ? { width: 390, height: 844 } : { width: 1280, height: 840 },
      serviceWorkers: 'block',
    })
    page.setDefaultTimeout(9000)
    const errors: string[] = []
    page.on('pageerror', (e) => errors.push(e.message))
    await page
      .context()
      .route('**/*', (r) => (r.request().url().startsWith(url) ? r.continue() : r.abort()))
    await page.goto(url, { waitUntil: 'networkidle' })
    if (args && typeof args === 'object' && 'buttonName' in args && typeof args.buttonName === 'string')
      await page.getByRole('button', { name: args.buttonName, exact: true }).click()
    else if (args && typeof args === 'object' && 'click' in args && typeof args.click === 'string')
      await page.getByText(args.click, { exact: true }).first().click()
    return [
      {
        type: 'text',
        text: (
          'Buttons: ' +
          (await page.getByRole('button').evaluateAll((nodes) =>
            nodes
              .map((node) => node.getAttribute('aria-label') || node.textContent?.trim())
              .filter(Boolean)
              .slice(0, 40)
              .join(', '),
          )) +
          '\nErrors: ' +
          errors.join('; ') +
          '\n' +
          (await page.locator('body').innerText())
        ).slice(0, 3500),
      },
      {
        type: 'image',
        mimeType: 'image/jpeg',
        data: (await page.screenshot({ type: 'jpeg', quality: 70 })).toString('base64'),
      },
    ]
  } finally {
    await browser.close()
  }
}
async function typecheck(cwd: string) {
  const script = fileURLToPath(new URL('./typecheck.ts', import.meta.url))
  const r = await promisify(execFile)(process.execPath, [script, cwd], { timeout: 30000 })
  return r.stdout.slice(0, 4000)
}
for await (const line of createInterface({ input: process.stdin })) {
  const req = JSON.parse(line)
  if (req.id === undefined) continue
  const send = (resp: object) => console.log(JSON.stringify({ jsonrpc: '2.0', id: req.id, ...resp }))
  try {
    if (req.method === 'initialize')
      send({
        result: {
          protocolVersion: req.params.protocolVersion,
          capabilities: { tools: {} },
          serverInfo: { name: 'studio', version: '1.0.0' },
        },
      })
    else if (req.method === 'tools/list') send({ result: { tools } })
    else if (req.method === 'tools/call')
      send({ result: { content: await call(req.params.name, req.params.arguments) } })
    else if (req.method === 'ping') send({ result: {} })
    else send({ error: { code: -32601, message: 'Unknown method' } })
  } catch (e) {
    send({ result: { isError: true, content: [{ type: 'text', text: String(e).slice(0, 800) }] } })
  }
}
