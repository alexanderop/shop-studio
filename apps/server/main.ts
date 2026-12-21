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
import { edit } from './claude.ts'
import { verify, shot } from './check.ts'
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
  State,
  Command,
  invalidate,
  permitted,
  type Proposal,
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
    state: { ...s, session: undefined },
    versions: versionsOf(s).map((v) => ({
      ...v,
      widths: [1440, 390].filter((w) => existsSync(shot(v.head, w))),
    })),
    planning,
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
function message(text: string, role: 'plan' | 'assistant' | 'error' | 'user' = 'assistant') {
  s.messages = [...s.messages, { role, text }]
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
  delete s.session
  s.phase = s.phase === 'publishing' ? 'uncertain' : 'interrupted'
  message(
    'Studio stopped during an operation. Check the saved work before continuing. Nothing was replayed.',
    'error',
  )
}
await build({ root: resolve('apps/studio'), logLevel: 'error' })
save()
await startPreview()
async function execute(c: Command, abort: AbortController) {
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
        delete s.session
      } else {
        const baseline = materialize(s.head)
        try {
          const before = sources(baseline)
          const editing = c.action !== 'prompt'
          if (c.action === 'design') {
            if (!design) throw Error('No design system')
            progress('Updating shared tokens and guidelines')
            saveSettings(live.root, design, c.text)
            delete s.session
          } else {
            let request = c.text
            let session = editing ? undefined : s.session
            for (let attempt = 0; attempt < 2; attempt++) {
              const reply = await Effect.runPromise(
                Effect.scoped(
                  edit(
                    request,
                    c.selection,
                    live.root,
                    live.url,
                    session,
                    abort.signal,
                    progress,
                    false,
                    instructions(design, editing),
                  ),
                ),
              )
              if (abort.signal.aborted) throw Error('Cancelled')
              session = reply.session
              const problems = designErrors(before, sources(live.root), editing)
              if (!problems.length) {
                if (editing) delete s.session
                else s.session = session
                message(reply.summary)
                break
              }
              if (attempt) throw Error(problems.join('\n'))
              progress('Correcting design system violations')
              request =
                'Fix these design system violations for the same request. Preserve correct changes.\n' +
                problems.join('\n')
            }
          }
        } finally {
          rmSync(baseline, { recursive: true, force: true })
        }
      }
      if (abort.signal.aborted) throw Error('Cancelled')
      const nextDesign = library(sources(live.root))
      const head = apply(s, live.root)
      if (head === s.head && !restoring) {
        s.phase = diff(s) ? 'review' : 'ready'
        s.activity = [...s.activity, 'No files changed']
        return
      }
      design = nextDesign
      recordVersion(s, c, head)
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
        return
      }
      progress('Committed source changes · ' + head.slice(0, 7))
    }
    assertClean(s)
    progress('Checking an isolated copy in Chromium')
    await verify(s, (t) => {
      s.checks = [...s.checks, t]
      progress(t)
    })
    assertClean(s)
    s.verified = s.head
    s.phase = 'review'
    message(
      'Desktop and mobile checks passed. Review the screenshots and source changes before applying.',
    )
  } catch (error) {
    if (s.phase === 'editing') {
      delete s.session
      await startPreview()
    }
    if (c.action === 'publish') s.phase = 'uncertain'
    else s.phase = s.phase === 'checking' ? 'review' : 'interrupted'
    const detail = error instanceof Error ? error.message : String(error)
    message(
      abort.signal.aborted ? 'Cancelled. The previous revision is preserved.' : detail.slice(0, 700),
      'error',
    )
  } finally {
    controller = undefined
    if (c.action !== 'publish') save()
    else if (s.phase === 'uncertain') save()
  }
}
async function handle(c: Command) {
  const known = db.prepare('SELECT body FROM receipts WHERE id=?').get(c.id)
  if (known) {
    if (known.body !== JSON.stringify(c)) throw Error('Request ID conflict')
    return
  }
  if (
    switching ||
    c.version !== s.version ||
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
    void Effect.runPromise(
      Effect.scoped(
        edit(
          c.text,
          c.selection,
          root,
          '',
          undefined,
          abort.signal,
          progress,
          true,
          instructions(design),
        ),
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
  save(c)
  setImmediate(() => void execute(c, abort))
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
