import { Schema as S } from 'effect'

export const Action = S.Literals([
  'plan',
  'prompt',
  'cancel',
  'undo',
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
    case 'undo':
      return s.history.length > 0 && permitted(s, 'prompt')
    case 'verify':
      return s.head !== s.base && permitted(s, 'prompt')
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
