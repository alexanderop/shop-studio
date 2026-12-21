import { Schema as S } from 'effect'

export const Action = S.Literals([
  'plan',
  'prompt',
  'design',
  'library',
  'cancel',
  'undo',
  'redo',
  'restore',
  'approve',
  'publish',
  'new',
  'verify',
])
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
    S.Struct({ role: S.Literals(['plan', 'user', 'assistant', 'error']), text: S.String }),
  ),
  activity: S.Array(S.String),
  checks: S.Array(S.String),
  verified: S.String,
  approved: S.String,
  history: S.Array(S.Struct({ head: S.String })),
  future: S.optionalKey(S.Array(S.Struct({ head: S.String }))),
  versions: S.optionalKey(
    S.Array(S.Struct({ head: S.String, label: S.String, created: S.optionalKey(S.Number) })),
  ),
  current: S.optionalKey(S.String),
  session: S.optionalKey(S.String),
  pr: S.String,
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
export function permitted(s: Proposal, action: Command['action']): boolean {
  switch (action) {
    case 'cancel':
      return s.phase === 'editing'
    case 'approve':
      return s.phase === 'review' && s.head !== s.base && s.verified === s.head
    case 'publish':
      return (
        ['approved', 'uncertain'].includes(s.phase) &&
        s.head === s.approved &&
        s.head === s.verified &&
        s.head !== s.base
      )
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
      return ['ready', 'review', 'approved', 'interrupted'].includes(s.phase)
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
export function versionsOf(s: Proposal) {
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
    created: undefined,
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
export function recordVersion(s: Proposal, c: Command, head: string) {
  const previous = { head: s.current ?? s.head }
  const versions = versionsOf(s)
  const target = ['prompt', 'library', 'design'].includes(c.action)
    ? {
        head,
        label:
          c.action === 'design' ? 'Update design tokens and guidelines' : c.text.trim().slice(0, 120),
        created: Date.now(),
      }
    : targetVersion(s, c)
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
