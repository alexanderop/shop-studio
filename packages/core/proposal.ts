import { Schema as S } from 'effect'
import { Brief, Handoff, Review } from './handoff.ts'

export const Action = S.Literals([
  'plan',
  'prompt',
  'design',
  'library',
  'cancel',
  'undo',
  'redo',
  'restore',
  'send',
  'fix',
  'dismiss',
  'refresh',
  'new',
  'verify',
  'steer',
  'unqueue',
])
// A Claude conversation. The CLI reports the cost of the whole conversation, so keep the total
// reached so far to work out what the next run adds.
export const Thread = S.Struct({ id: S.String, cost: S.optionalKey(S.Number) })
export type Thread = typeof Thread.Type
export const Question = S.Struct({
  question: S.String.check(S.isMinLength(1), S.isMaxLength(400)),
  options: S.Array(S.String.check(S.isMinLength(1), S.isMaxLength(120))).check(
    S.isMinLength(2),
    S.isMaxLength(4),
  ),
})
export type Question = typeof Question.Type
export const Queued = S.Struct({ id: S.String, text: S.String, selection: S.String })
export const queueLimit = 5
export const Command = S.Struct({
  action: Action,
  version: S.Int,
  id: S.String.check(S.isPattern(/^[\w-]{8,70}$/)),
  text: S.String.check(S.isMaxLength(2500)),
  selection: S.String.check(S.isMaxLength(1200)),
})
export type Command = typeof Command.Type
export const State = S.Struct({
  version: S.Int,
  proposal: S.String,
  base: S.String,
  head: S.String,
  phase: S.Literals([
    'ready',
    'editing',
    'checking',
    'review',
    'approved',
    'publishing',
    'published',
    'interrupted',
    'uncertain',
  ]),
  messages: S.Array(
    S.Struct({
      role: S.Literals(['plan', 'user', 'assistant', 'error']),
      text: S.String,
      done: S.optionalKey(S.Array(S.String)),
    }),
  ),
  activity: S.Array(S.String),
  checks: S.Array(S.String),
  verified: S.String,
  approved: S.String,
  history: S.Array(S.Struct({ head: S.String })),
  future: S.optionalKey(S.Array(S.Struct({ head: S.String }))),
  versions: S.optionalKey(
    S.Array(
      S.Struct({
        head: S.String,
        label: S.String,
        created: S.optionalKey(S.Number),
        thread: S.optionalKey(Thread),
        cost: S.optionalKey(S.Number),
        // The version this one was built on, what the user asked for in full, how Claude
        // describes the result and the developer feedback it answers.
        parent: S.optionalKey(S.String),
        request: S.optionalKey(S.String),
        handoff: S.optionalKey(Handoff),
        fixes: S.optionalKey(S.Array(S.String)),
      }),
    ),
  ),
  current: S.optionalKey(S.String),
  // Older proposals saved only an ID. threadOf reads both.
  session: S.optionalKey(S.String),
  thread: S.optionalKey(Thread),
  spent: S.optionalKey(S.Number),
  queue: S.optionalKey(S.Array(Queued)),
  question: S.optionalKey(Question),
  pr: S.String,
  // The revision the pull request had when Studio last wrote to it.
  sent: S.optionalKey(S.String),
  brief: S.optionalKey(Brief),
  review: S.optionalKey(Review),
  // Feedback that was answered by an update or marked as done.
  handled: S.optionalKey(S.Array(S.String)),
  destination: S.String,
})
export type Proposal = { -readonly [K in keyof typeof State.Type]: (typeof State.Type)[K] }
export function fresh(proposal: string, base: string): Proposal {
  return {
    version: 0,
    proposal,
    base,
    head: base,
    phase: 'ready',
    messages: [],
    activity: [],
    checks: [],
    history: [],

    verified: '',
    approved: '',
    pr: '',
    destination: '',
  }
}
// Studio may change a pull request until a developer pushes to it, merges it or closes it.
export const open = (s: Proposal) =>
  !s.pr || !['developer', 'merged', 'closed'].includes(s.review?.state ?? '')
export function permitted(s: Proposal, action: Command['action']): boolean {
  switch (action) {
    case 'cancel':
      return s.phase === 'editing'
    case 'steer':
      return ['editing', 'checking'].includes(s.phase)
    case 'unqueue':
      return !!s.queue?.length
    case 'send':
      return (
        (s.phase === 'uncertain' ? s.head === s.approved : ['review', 'approved'].includes(s.phase)) &&
        s.head === s.verified &&
        s.head !== s.base &&
        s.head !== s.sent &&
        open(s)
      )
    case 'fix':
      return !!s.review?.feedback.length && permitted(s, 'prompt')
    case 'dismiss':
      return !!s.review?.feedback.length && ['published', 'review', 'interrupted'].includes(s.phase)
    case 'refresh':
      return !!s.pr && ['published', 'review', 'interrupted'].includes(s.phase)
    case 'new':
      return !['editing', 'checking', 'publishing', 'uncertain'].includes(s.phase)
    case 'redo':
      return !!s.future?.length && permitted(s, 'prompt')
    case 'restore':
      return permitted(s, 'prompt') && versionsOf(s).length > 1
    case 'undo':
      return s.history.length > 0 && permitted(s, 'prompt')
    case 'verify':
      return s.head !== s.base && permitted(s, 'prompt')
    case 'design':
    case 'library':
    case 'plan':
    case 'prompt':
      return ['ready', 'review', 'approved', 'interrupted', 'published'].includes(s.phase) && open(s)
  }
}
export function invalidate(s: Proposal) {
  s.verified = ''
  s.approved = ''
  s.checks = []
  s.destination = ''
}

// Old proposals only saved a stack. Keep those stops available without guessing which
// prompts produced them when an earlier run was cancelled or made no changes.
export function versionsOf(s: Proposal): NonNullable<Proposal['versions']> {
  if (s.versions) return s.versions
  const heads = [...new Set([s.base, ...s.history.map((item) => item.head), s.head])]
  const prompts = s.messages.filter((m) => m.role === 'user')
  return heads.map((head, i) => ({
    head,
    label:
      i === 0
        ? 'Original shop'
        : prompts.length === 1 && heads.length === 2
          ? prompts[0].text.slice(0, 120)
          : 'Saved edit ' + i,
  }))
}
export function targetVersion(s: Proposal, c: Command) {
  const id =
    c.action === 'undo' ? s.history.at(-1)?.head : c.action === 'redo' ? s.future?.at(-1)?.head : c.text
  const target = versionsOf(s).find((v) => v.head === id)
  if (!target || target.head === (s.current ?? s.head))
    throw Error('Choose a different version from this proposal.')
  return target
}
// The versions the current one consists of, oldest first. Undone edits are not part of it.
export function lineage(s: Proposal) {
  const versions = versionsOf(s)
  const line: (typeof versions)[number][] = []
  for (let head: string | undefined = s.current ?? s.head; head && head !== s.base;) {
    const version = versions.find((v) => v.head === head)
    if (!version || line.includes(version)) break
    line.unshift(version)
    head = version.parent
  }
  return line
}
export const handoffOf = (s: Proposal) => lineage(s).at(-1)?.handoff
export function threadOf(s: Proposal): Thread | undefined {
  return s.thread ?? (s.session ? { id: s.session } : undefined)
}
export function setThread(s: Proposal, thread: Thread | undefined) {
  delete s.session
  if (thread) s.thread = thread
  else delete s.thread
}
function updateCurrent(s: Proposal, change: Partial<NonNullable<Proposal['versions']>[number]>) {
  const current = s.current ?? s.head
  s.versions = versionsOf(s).map((v) => (v.head === current ? { ...v, ...change } : v))
}
// Remember a reply that changed no files, so undoing back to this version keeps it.
export function rememberThread(s: Proposal, thread: Thread) {
  setThread(s, thread)
  updateCurrent(s, { thread })
}
// An automatic fix belongs to the request that needed it. Replace that version, don't add one.
export function amendVersion(s: Proposal, head: string, cost: number, handoff?: Handoff) {
  const { thread } = s
  updateCurrent(s, {
    head,
    ...(thread ? { thread } : {}),
    ...(cost ? { cost } : {}),
    ...(handoff ? { handoff } : {}),
  })
  s.current = head
  s.head = head
}
export function recordVersion(
  s: Proposal,
  c: Command,
  head: string,
  cost = 0,
  extra: { request?: string; handoff?: Handoff; fixes?: string[] } = {},
) {
  const previous = { head: s.current ?? s.head }
  const versions = versionsOf(s)
  const target = ['prompt', 'library', 'design'].includes(c.action)
    ? {
        head,
        label:
          c.action === 'design' ? 'Update design tokens and guidelines' : c.text.trim().slice(0, 120),
        created: Date.now(),
        parent: previous.head,
        ...extra,
        ...(s.thread ? { thread: s.thread } : {}),
        ...(cost ? { cost } : {}),
      }
    : targetVersion(s, c)
  // Going back to a version also goes back to what Claude knew at that point.
  if (!['prompt', 'library', 'design'].includes(c.action)) setThread(s, target.thread)
  s.versions = ['prompt', 'library', 'design'].includes(c.action) ? [...versions, target] : versions
  s.history = c.action === 'undo' ? s.history.slice(0, -1) : [...s.history, previous]
  s.future =
    c.action === 'undo'
      ? [...(s.future ?? []), previous]
      : c.action === 'redo'
        ? (s.future?.slice(0, -1) ?? [])
        : []
  s.current = target.head
  s.head = head
}
