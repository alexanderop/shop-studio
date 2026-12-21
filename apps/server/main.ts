import { createServer } from 'node:http'
import { DatabaseSync } from 'node:sqlite'
import { randomBytes } from 'node:crypto'
import { join, resolve, extname } from 'node:path'
import { existsSync, readFileSync } from 'node:fs'
import { WebSocketServer } from 'ws'
import { Effect, Schema as S } from 'effect'
import { build } from 'vite'
import { library, designErrors, instructions, settings, saveSettings } from './design.ts'
import type { Library } from '../../packages/core/design.ts'
import { createSpots, spotIn } from '../../packages/core/spot.ts'
import { edit, MissingConversation, type Steer } from './claude.ts'
import { verify, shot, CheckFailure } from './check.ts'
import { preview, type RequestLog } from './preview.ts'
import { project } from '../../studio.config.ts'
import { syncTree, sources } from './files.ts'
import {
  apply,
  assertClean,
  create,
  destination,
  diff,
  dir,
  materialize,
  publish,
  changed,
} from './git.ts'
import {
  versionsOf,
  targetVersion,
  recordVersion,
  amendVersion,
  rememberThread,
  threadOf,
  setThread,
  queueLimit,
  State,
  Command,
  invalidate,
  permitted,
  type Proposal,
  type Thread,
} from '../../packages/core/proposal.ts'
import { rmSync, renameSync } from 'node:fs'
const port = Number(process.env.STUDIO_PORT || 4177)
const origin = 'http://127.0.0.1:' + port
const token = randomBytes(32).toString('hex')
const http = createServer()
await new Promise<void>((ok, fail) => {
  http.once('error', fail)
  http.listen(port, '127.0.0.1', ok)
})
const lock = new DatabaseSync(join(dir, 'lock.sqlite'))
lock.exec('BEGIN EXCLUSIVE')
const db = new DatabaseSync(join(dir, 'studio.sqlite'))
const version = Number(db.prepare('pragma user_version').get()?.user_version)
if (version > 2) throw Error('Unsupported newer database.')
db.exec(
  'PRAGMA journal_mode=WAL; CREATE TABLE IF NOT EXISTS proposals(id TEXT PRIMARY KEY, version INTEGER, data TEXT); CREATE TABLE IF NOT EXISTS receipts(id TEXT PRIMARY KEY, body TEXT); CREATE TABLE IF NOT EXISTS attempts(id TEXT PRIMARY KEY);',
)
if (version < 2) {
  db.exec('BEGIN IMMEDIATE')
  for (const row of db.prepare('SELECT data FROM proposals').all()) {
    const old: Proposal = S.decodeUnknownSync(State)(JSON.parse(String(row.data)))
    if (['review', 'approved'].includes(old.phase)) {
      invalidate(old)
      old.phase = 'review'
    }
    db.prepare('UPDATE proposals SET data=? WHERE id=?').run(JSON.stringify(old), old.proposal)
  }
  db.exec('PRAGMA user_version=2; COMMIT')
}
const last = db.prepare('SELECT data FROM proposals ORDER BY version DESC LIMIT 1').get()
let s: Proposal = last ? S.decodeUnknownSync(State)(JSON.parse(String(last.data))) : create()
let switching = false,
  planning = false
let requests: RequestLog[] = []
let controller: AbortController | undefined
// How to message the running Claude, and the version its run started at.
let steer: Steer | undefined
// Where Claude is working in the preview.
const spots = createSpots()
let started = 0
let live: Awaited<ReturnType<typeof preview>> | undefined
let design: Library | undefined
let previewUrl = ''
let issue = ''
const sockets = new WebSocketServer({ noServer: true, maxPayload: 1024 })
function hasEvidence() {
  return (
    s.verified === s.head &&
    [s.base, s.head].every((h) => [390, 1440].every((w) => existsSync(shot(h, w))))
  )
}
function snapshot() {
  return JSON.stringify({
    state: { ...s, session: undefined, thread: undefined, versions: undefined },
    versions: versionsOf(s).map((v) => ({
      ...v,
      thread: undefined,
      widths: [1440, 390].filter((w) => existsSync(shot(v.head, w))),
    })),
    planning,
    spots: [
      ...spots.list(),
      ...(['editing', 'checking'].includes(s.phase) ? (s.queue ?? []) : []).flatMap(
        (item) => spotIn('queue-' + item.id, 'next', item.selection) ?? [],
      ),
    ],
    focus: spots.focus(),
    requests,
    backend: !!live && existsSync(join(live.root, 'api/index.ts')),
    project: { name: project.name, suggestions: project.suggestions },
    files: changed(s).map((name) => name.slice(project.source.length + 1)),
    previewUrl,
    design,
    issue,
    repo: destination(),
    proposals: db
      .prepare(
        "SELECT id,json_extract(data,'$.messages[0].text') AS title,json_extract(data,'$.phase') AS phase FROM proposals ORDER BY version DESC",
      )
      .all(),
    patch: s.head === s.base ? '' : diff(s),
    shots: hasEvidence() ? [s.base, s.head] : [],
  })
}
function notify() {
  const msg = snapshot()
  for (const ws of sockets.clients) {
    if (ws.bufferedAmount > 1e6) ws.terminate()
    else if (ws.readyState === 1) ws.send(msg)
  }
}
function save(c?: Command) {
  db.exec('BEGIN IMMEDIATE')
  try {
    if (c) db.prepare('INSERT INTO receipts VALUES(?,?)').run(c.id, JSON.stringify(c))
    s.version++
    db.prepare('INSERT OR REPLACE INTO proposals VALUES(?,?,?)').run(
      s.proposal,
      s.version,
      JSON.stringify(s),
    )
    db.exec('COMMIT')
  } catch (e) {
    db.exec('ROLLBACK')
    const row = db.prepare('SELECT data FROM proposals ORDER BY version DESC LIMIT 1').get()
    if (row) s = S.decodeUnknownSync(State)(JSON.parse(String(row.data)))
    throw e
  }
  notify()
}
function message(
  text: string,
  role: 'plan' | 'assistant' | 'error' | 'user' = 'assistant',
  done: string[] = [],
) {
  s.messages = [...s.messages, { role, text, ...(done.length ? { done } : {}) }]
}
function progress(text: string) {
  s.activity = [...s.activity, text]
  save()
}
async function startPreview() {
  previewUrl = ''
  design = undefined
  issue = ''
  if (live) {
    await live.close()
    live = undefined
  }
  try {
    assertClean(s)
    const root = join(dir, 'live-' + s.proposal)
    if (existsSync(root)) renameSync(root, root + '-previous-' + Date.now())
    renameSync(materialize(s.head), root)
    design = library(sources(root))
    requests = []
    live = await preview(root, s.proposal, (item) => {
      requests = [item, ...requests].slice(0, 30)
      const event = JSON.stringify({ requests })
      for (const ws of sockets.clients)
        if (ws.readyState === 1 && ws.bufferedAmount < 1e6) ws.send(event)
    })
    previewUrl = live.url
  } catch (e) {
    issue = String(e)
  }
  notify()
}
if (['editing', 'checking', 'publishing'].includes(s.phase)) {
  s.phase = s.phase === 'publishing' ? 'uncertain' : 'interrupted'
  message(
    'Studio stopped during an operation. Check the saved work before continuing. Nothing was replayed.',
    'error',
  )
}
await build({ root: resolve('apps/studio'), logLevel: 'error' })
save()
await startPreview()
function spend(cost: number) {
  s.spent = (s.spent ?? 0) + cost
}
async function check() {
  assertClean(s)
  s.checks = []
  progress('Checking an isolated copy in Chromium')
  await verify(s, (t) => {
    s.checks = [...s.checks, t]
    progress(t)
  })
  assertClean(s)
  s.verified = s.head
}
// One request to Claude, plus one correction if it breaks the design system rules.
async function ask(
  c: Command,
  request: string,
  thread: Thread | undefined,
  before: ReturnType<typeof sources>,
  target: { root: string; url: string },
  abort: AbortController,
  onCost: (cost: number) => void,
) {
  const editing = c.action === 'library'
  const run = (request: string, thread?: Thread) =>
    Effect.runPromise(
      Effect.scoped(
        edit({
          request,
          selection: c.selection,
          cwd: target.root,
          url: target.url,
          thread,
          signal: abort.signal,
          progress,
          onCost,
          onSteer: (send) => (steer = send),
          onNote: spots.note,
          onEdit: spots.edit,
          designContext: instructions(design, editing),
        }),
      ),
    )
  for (let attempt = 0; ; attempt++) {
    const reply = await run(request, thread).catch((e) => {
      if (!(e instanceof MissingConversation)) throw e
      progress('Earlier conversation unavailable · starting a new one')
      return run(request)
    })
    if (abort.signal.aborted) throw Error('Cancelled')
    const problems = designErrors(before, sources(target.root), editing)
    if (!problems.length) return reply
    if (attempt) throw Error(problems.join('\n'))
    thread = reply.thread
    progress('Correcting design system violations')
    request =
      'Fix these design system violations for the same request. Preserve correct changes.\n' +
      problems.join('\n')
  }
}
type Evidence = Pick<Proposal, 'verified' | 'checks'>
async function execute(c: Command, abort: AbortController, evidence: Evidence) {
  let cost = 0
  let fixing = false
  let finished = false
  const onCost = (added: number) => {
    cost += added
    spend(added)
  }
  try {
    if (c.action === 'publish') {
      s.pr = publish(
        s,
        () => db.prepare('INSERT INTO attempts VALUES(?)').run(s.proposal),
        !!db.prepare('SELECT id FROM attempts WHERE id=?').get(s.proposal),
      )
      s.phase = 'published'
      message('Draft pull request confirmed.')
      save()
      return
    }
    const restoring = ['undo', 'redo', 'restore'].includes(c.action)
    let thread = c.action === 'prompt' ? threadOf(s) : undefined
    let before: ReturnType<typeof sources> | undefined
    if (['prompt', 'design', 'library'].includes(c.action) || restoring) {
      if (!live) throw Error('Preview unavailable. Reopen this proposal.')
      if (restoring) {
        const previous = targetVersion(s, c)
        const restore = materialize(previous.head)
        try {
          syncTree(live.root, sources(restore))
        } finally {
          rmSync(restore, { recursive: true, force: true })
        }
      } else if (c.action === 'design') {
        if (!design) throw Error('No design system')
        progress('Updating shared tokens and guidelines')
        saveSettings(live.root, design, c.text)
      } else {
        const baseline = materialize(s.head)
        try {
          before = sources(baseline)
        } finally {
          rmSync(baseline, { recursive: true, force: true })
        }
        const reply = await ask(c, c.text, thread, before, live, abort, onCost)
        thread = reply.thread
        if (reply.question) s.question = reply.question
        message(reply.question?.question ?? reply.summary, 'assistant', spots.end())
      }
      if (abort.signal.aborted) throw Error('Cancelled')
      const nextDesign = library(sources(live.root))
      const head = apply(s, live.root)
      if (head === s.head && !restoring) {
        if (c.action === 'prompt' && thread) rememberThread(s, thread)
        if (evidence.verified === s.head) Object.assign(s, evidence)
        s.phase = diff(s) ? 'review' : 'ready'
        s.activity = [...s.activity, 'No files changed']
        finished = !s.question
        return
      }
      design = nextDesign
      // A shared component edit runs on its own. Start the shop conversation again afterwards.
      if (!restoring) setThread(s, c.action === 'prompt' ? thread : undefined)
      recordVersion(s, c, head, cost)
      if (restoring)
        message(
          'Restored “' +
            versionsOf(s).find((v) => v.head === s.current)?.label +
            '”. Database entries are unchanged.',
        )
      s.phase = 'checking'
      if (!diff(s)) {
        s.phase = 'ready'
        s.activity = [...s.activity, 'Original files restored']
        message('Original files restored. There are no changes to apply.')
        finished = true
        return
      }
      progress('Committed source changes · ' + head.slice(0, 7))
    }
    try {
      await check()
    } catch (failure) {
      if (!(failure instanceof CheckFailure) || !before || !live) throw failure
      fixing = true
      spots.resume()
      s.phase = 'editing'
      progress('Fixing failed checks')
      const reply = await ask(
        c,
        'Studio checked your change in a separate browser and it failed. Fix the cause and keep the requested change. Do not ask a question. Result:\n' +
          failure.message.slice(0, 3500),
        thread,
        before,
        live,
        abort,
        onCost,
      )
      if (abort.signal.aborted) throw Error('Cancelled')
      const nextDesign = library(sources(live.root))
      const head = apply(s, live.root)
      if (c.action === 'prompt') setThread(s, reply.thread)
      message(reply.summary, 'assistant', spots.end())
      s.phase = 'checking'
      if (head === s.head) throw failure
      design = nextDesign
      amendVersion(s, head, cost)
      progress('Committed fix · ' + head.slice(0, 7))
      await check()
    }
    s.phase = 'review'
    message(
      'Desktop and mobile checks passed. Review the screenshots and source changes before applying.',
    )
    finished = !s.question
  } catch (error) {
    // The conversation is still the one from the last saved version, so there is nothing to reset.
    if (s.phase === 'editing') await startPreview()
    if (c.action === 'publish') s.phase = 'uncertain'
    else s.phase = s.phase === 'checking' || fixing ? 'review' : 'interrupted'
    const detail = error instanceof Error ? error.message : String(error)
    message(
      abort.signal.aborted
        ? 'Cancelled. The previous revision is preserved.'
        : (fixing ? 'Checks still fail after one automatic fix. ' : '') + detail.slice(0, 700),
      'error',
    )
  } finally {
    controller = undefined
    spots.clear()
    if (c.action !== 'publish') save()
    else if (s.phase === 'uncertain') save()
    // Waiting messages only follow a run that worked. Otherwise the user decides.
    if (finished) next()
  }
}
function next() {
  const item = s.queue?.[0]
  if (!item) return
  handle({
    action: 'prompt',
    id: 'queue-' + item.id,
    version: s.version,
    text: item.text,
    selection: item.selection,
  }).catch((e) => {
    message(e instanceof Error ? e.message : String(e), 'error')
    save()
  })
}
async function handle(c: Command) {
  const known = db.prepare('SELECT body FROM receipts WHERE id=?').get(c.id)
  if (known) {
    if (known.body !== JSON.stringify(c)) throw Error('Request ID conflict')
    return
  }
  // Progress keeps raising the version, so these only have to belong to the current run.
  const during =
    !!controller &&
    ['cancel', 'steer', 'unqueue'].includes(c.action) &&
    c.version >= started &&
    c.version <= s.version
  if (
    switching ||
    (c.version !== s.version && !during) ||
    (planning ? c.action !== 'cancel' : !permitted(s, c.action))
  )
    throw Error('The proposal changed. Please check the latest state.')
  if (c.action === 'plan') {
    if (!c.text.trim()) throw Error('Invalid request')
    const root = materialize(s.head)
    const abort = new AbortController()
    controller = abort
    planning = true
    message(c.text, 'user')
    s.activity = ['Planning · reading a copy of the source']
    save(c)
    started = s.version
    void Effect.runPromise(
      Effect.scoped(
        edit({
          request: c.text,
          selection: c.selection,
          cwd: root,
          url: '',
          signal: abort.signal,
          progress,
          onCost: spend,
          plan: true,
          designContext: instructions(design),
        }),
      ),
    )
      .then((reply) =>
        message(
          abort.signal.aborted ? 'Planning cancelled.' : reply.summary,
          abort.signal.aborted ? 'assistant' : 'plan',
        ),
      )
      .catch((e) =>
        message(abort.signal.aborted ? 'Planning cancelled.' : String(e).slice(0, 700), 'error'),
      )
      .finally(() => {
        planning = false
        controller = undefined
        save()
        rmSync(root, { recursive: true, force: true })
      })
    return
  }
  if (c.action === 'new') {
    const previous = c.text ? db.prepare('SELECT data FROM proposals WHERE id=?').get(c.text) : undefined
    if (c.text && !previous) throw Error('Unknown proposal')
    const next = previous ? S.decodeUnknownSync(State)(JSON.parse(String(previous.data))) : create()
    const phase = next.phase
    s = { ...next, version: s.version, phase }
    previewUrl = ''
    switching = true
    try {
      save(c)
      await startPreview()
    } finally {
      switching = false
    }
    return
  }
  if (c.action === 'cancel') {
    controller?.abort()
    save(c)
    return
  }
  if (c.action === 'unqueue') {
    if (!s.queue?.some((item) => item.id === c.text)) throw Error('That message was already sent.')
    s.queue = s.queue.filter((item) => item.id !== c.text)
    save(c)
    return
  }
  if (c.action === 'steer') {
    if (!c.text.trim()) throw Error('Invalid request')
    if ((s.queue?.length ?? 0) >= queueLimit) throw Error('Too many waiting messages. Remove one first.')
    // Save it as waiting first. Reaching Claude only moves it, so a crash never loses it.
    s.queue = [...(s.queue ?? []), { id: c.id, text: c.text, selection: c.selection }]
    save(c)
    if (steer?.(c.text, c.selection)) {
      s.queue = s.queue.filter((item) => item.id !== c.id)
      message(c.text, 'user')
      spots.add(c.id, c.selection)
      progress('Message added to this change')
    }
    return
  }
  let evidence: Evidence = { verified: '', checks: [] }
  assertClean(s)
  if ((c.action === 'approve' || c.action === 'publish') && (!hasEvidence() || !diff(s)))
    throw Error('Review evidence missing or no changes. Verify this proposal again.')
  if (['undo', 'redo', 'restore'].includes(c.action)) targetVersion(s, c)
  if (c.action === 'approve') {
    s.approved = s.head
    s.destination = destination()
    s.phase = 'approved'
    message('Applied to this proposal only. The main branch is unchanged.')
    save(c)
    return
  }
  if (c.action === 'publish') {
    if (!s.destination || s.destination !== destination())
      throw Error('Set origin to the intended GitHub repository and approve that destination first.')
    s.phase = 'publishing'
  } else {
    if (c.action === 'design' || c.action === 'library') {
      if (!design) throw Error('Start a new proposal to use the design system.')
      if (c.action === 'design') settings(c.text)
    }
    if (['prompt', 'library', 'design'].includes(c.action)) {
      if (!c.text.trim()) throw Error('Invalid request')
      message(
        c.action === 'design'
          ? 'Update design tokens and guidelines'
          : c.action === 'library'
            ? 'Design system · ' + c.text
            : c.text,
        'user',
      )
    }
    if (c.action !== 'verify') delete s.question
    // A queued message leaves the queue in the same save that starts it.
    if (s.queue) s.queue = s.queue.filter((item) => 'queue-' + item.id !== c.id)
    evidence = { verified: s.verified, checks: s.checks }
    invalidate(s)
    s.phase = c.action === 'verify' ? 'checking' : 'editing'
    s.activity = [
      ['undo', 'redo', 'restore'].includes(c.action)
        ? 'Restoring previous revision'
        : c.action === 'verify'
          ? 'Rechecking candidate'
          : 'Opening project sources',
    ]
  }
  const abort = new AbortController()
  controller = abort
  if (c.action === 'prompt' || c.action === 'library') spots.start(c.id, c.selection)
  save(c)
  started = s.version
  setImmediate(() => void execute(c, abort, evidence))
}
http.on('upgrade', (req, socket, head) => {
  if (
    req.headers.host !== '127.0.0.1:' + port ||
    req.headers.origin !== origin ||
    req.url !== '/events' ||
    req.headers['sec-websocket-protocol'] !== token
  )
    return socket.destroy()
  sockets.handleUpgrade(req, socket, head, (ws) => ws.send(snapshot()))
})
http.on('request', async (req, res) => {
  res.setHeader('Cache-Control', 'no-store')
  res.setHeader('X-Frame-Options', 'DENY')
  res.setHeader('Cross-Origin-Resource-Policy', 'same-origin')
  res.setHeader('X-Content-Type-Options', 'nosniff')
  try {
    if (req.headers.host !== '127.0.0.1:' + port) throw Error('Invalid host')
    const path = req.url || '/'
    if (req.method === 'POST' && path === '/command') {
      if (req.headers.origin !== origin || req.headers.authorization !== 'Bearer ' + token)
        throw Error('Unauthorized')
      let data = ''
      req.setEncoding('utf8')
      for await (const chunk of req) {
        data += chunk
        if (data.length > 12000) throw Error('Request too large')
      }
      await handle(S.decodeUnknownSync(Command)(JSON.parse(data)))
      res.end('ok')
      return
    }
    if (req.method !== 'GET') throw Error('Invalid method')
    const image = /^\/shot\/([a-f0-9]{40})-(390|1440)\.png$/.exec(path)
    if (image && (s.verified === image[1] || versionsOf(s).some((v) => v.head === image[1]))) {
      res.setHeader('Content-Type', 'image/png')
      res.end(readFileSync(shot(image[1], Number(image[2]))))
      return
    }
    const base = 'apps/studio/dist'
    if (path === '/') {
      res.setHeader('Content-Type', 'text/html')
      res.end(
        readFileSync(base + '/index.html', 'utf8').replace(
          '<head>',
          '<head><meta name="studio" content="' + token + '">',
        ),
      )
      return
    }
    if (!/^\/assets\/[\w.-]+$/.test(path) || !existsSync(base + path)) {
      res.writeHead(404).end()
      return
    }
    res.setHeader(
      'Content-Type',
      (
        { '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2' } as Record<
          string,
          string
        >
      )[extname(path)] || 'application/octet-stream',
    )
    res.end(readFileSync(base + path))
  } catch (e) {
    res.writeHead(409)
    res.end(e instanceof Error ? e.message : 'Request failed')
  }
})
for (const sig of ['SIGINT', 'SIGTERM'])
  process.once(sig, async () => {
    controller?.abort()
    await live?.close()
    process.exit()
  })
console.log('Shop Studio ' + origin)
