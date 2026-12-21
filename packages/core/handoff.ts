import { Schema as S } from 'effect'

const Title = S.String.check(S.isMinLength(3), S.isMaxLength(80))
const Criteria = S.Array(S.String.check(S.isMinLength(3), S.isMaxLength(200))).check(
  S.isMinLength(1),
  S.isMaxLength(8),
)
// How Claude describes the whole proposal in plain language. The user can change it before sending.
export const Handoff = S.Struct({
  title: Title,
  summary: S.String.check(S.isMinLength(3), S.isMaxLength(600)),
  criteria: Criteria,
})
export type Handoff = typeof Handoff.Type
// What the user confirmed when sending, including the repository they were shown.
export const Brief = S.Struct({ title: Title, criteria: Criteria, repo: S.String })
export type Brief = typeof Brief.Type
export const Feedback = S.Struct({
  id: S.String,
  author: S.String,
  text: S.String,
  place: S.optionalKey(S.String),
})
export type Feedback = typeof Feedback.Type
export const Review = S.Struct({
  state: S.Literals(['waiting', 'feedback', 'approved', 'developer', 'merged', 'closed']),
  feedback: S.Array(Feedback),
})
export type Review = typeof Review.Type

// Facts read from the change itself. They never depend on what Claude says it did.
export type Fact = { kind: 'server' | 'data' | 'shared'; files: string[] }
export function factsOf(files: readonly string[], patch: string): Fact[] {
  const server = files.filter((f) => f.startsWith('api/'))
  const shared = files.filter((f) => f.startsWith('design-system/'))
  const schema = /^[+-](?![+-]{2} ).*\b(create|alter|drop)\s+(table|index|trigger|view)\b/im.test(patch)
  return [
    ...(schema ? [{ kind: 'data' as const, files: server }] : []),
    ...(server.length ? [{ kind: 'server' as const, files: server }] : []),
    ...(shared.length ? [{ kind: 'shared' as const, files: shared }] : []),
  ]
}

const marker = (kind: string) => '<!-- studio:' + kind + ' -->'
export const proposalMarker = marker
export const updateMarker = (head: string) => marker('update-' + head)
// People type these texts. Keep them from adding markup, a fake marker or notifying someone.
const plain = (text: string) =>
  text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/@(?=\w)/g, '@​')
    .replace(/([\\`*_[\]#|~])/g, '\\$1')
const line = (text: string) => plain(text.replace(/\s+/g, ' ').trim())
export function prTitle(title: string) {
  const text = title.replace(/\s+/g, ' ').trim()
  return /^[a-z]+(\([^)]+\))?!?: /.test(text) ? text : 'feat: ' + text[0].toLowerCase() + text.slice(1)
}
export type Content = {
  proposal: string
  head: string
  base: string
  brief: Brief
  summary: string
  requests: readonly string[]
  files: readonly string[]
  facts: readonly Fact[]
  checks: readonly string[]
}
// What is only known while sending.
export type Extra = { images?: (name: string) => string; behind: number }

function screenshots({ images }: Extra) {
  if (!images) return 'The screenshots could not be uploaded. The requester saw them in Shop Studio.'
  const row = (name: string, width: number) =>
    `| ${name} | <img width="${width}" alt="${name} before" src="${images('before-' + name.toLowerCase())}"> | <img width="${width}" alt="${name} after" src="${images('after-' + name.toLowerCase())}"> |`
  return ['| | Before | After |', '|---|---|---|', row('Desktop', 400), row('Phone', 180)].join('\n')
}
function attention({ facts, files, base }: Content, { behind }: Extra) {
  const names = (list: readonly string[]) => list.map((f) => '`' + f + '`').join(', ')
  const text = {
    data: 'Changes the database schema. Check how existing data is migrated.',
    server: 'Changes server code',
    shared: 'Changes shared design system components used across the app',
  }
  return [
    ...facts.map((f) => '- ⚠️ ' + text[f.kind] + (f.kind === 'data' ? '' : ': ' + names(f.files))),
    ...(facts.length ? [] : ['- Only the interface changes. No server, database or shared components.']),
    ...(behind
      ? [
          `- ⚠️ \`main\` has ${behind} newer ${behind === 1 ? 'commit' : 'commits'}. The checks ran on \`${base.slice(0, 7)}\`.`,
        ]
      : []),
    `- ${files.length} changed ${files.length === 1 ? 'file' : 'files'}: ${names(files)}`,
  ].join('\n')
}
const criteria = (c: Content) => c.brief.criteria.map((item) => '- [ ] ' + line(item)).join('\n')
const checks = (c: Content) => c.checks.map((item) => '- ' + line(item)).join('\n')

export function prBody(c: Content, extra: Extra) {
  return [
    'Requested in Shop Studio. The requester tried this change in a preview. Claude wrote the code, so it still needs a developer’s review.',
    '## What was asked\n\n' +
      (c.requests.map((r) => '> ' + plain(r).split('\n').join('\n> ')).join('\n>\n') ||
        '> ' + line(c.brief.title)),
    ...(c.summary ? ['## What changed\n\n' + plain(c.summary)] : []),
    '## Acceptance criteria\n\n' + criteria(c),
    '## Look here first\n\n' + attention(c, extra),
    '## Screenshots\n\n' + screenshots(extra),
    '## Automatic checks\n\n' + checks(c),
    '## Your turn\n\n' +
      '- **Comment here** and the requester sees it in Shop Studio. They can let Claude fix it on this branch.\n' +
      `- **Take over** with \`git fetch origin && git switch ${c.proposal}\`. Once you push a commit, Shop Studio stops changing this branch.\n` +
      '- Only you merge. Shop Studio never merges or deploys.',
    `Checked revision \`${c.head}\`\n` + marker(c.proposal),
  ].join('\n\n')
}
export function updateBody(c: Content, extra: Extra) {
  return [
    `**Updated in Shop Studio** to \`${c.head.slice(0, 7)}\`.` +
      (c.summary ? ' ' + plain(c.summary) : ''),
    '**Acceptance criteria**\n\n' + criteria(c),
    '**Look here first**\n\n' + attention(c, extra),
    screenshots(extra),
    `<details><summary>${c.checks.length} automatic checks passed</summary>\n\n${checks(c)}\n\n</details>`,
    updateMarker(c.head),
  ].join('\n\n')
}

const User = S.Struct({ login: S.String, type: S.String })
const text = S.NullOr(S.String)
const Comment = S.Struct({
  id: S.Number,
  user: S.NullOr(User),
  body: text,
  author_association: S.String,
})
export const Pull = S.Struct({
  state: S.String,
  merged_at: text,
  head: S.Struct({ sha: S.String }),
})
export const Comments = S.Array(Comment)
export const InlineComments = S.Array(
  S.Struct({
    ...Comment.fields,
    path: S.String,
    line: S.optionalKey(S.NullOr(S.Number)),
  }),
)
export const Reviews = S.Array(S.Struct({ ...Comment.fields, state: S.String, commit_id: text }))
export type Raw = {
  pull: typeof Pull.Type
  comments: typeof Comments.Type
  inline: typeof InlineComments.Type
  reviews: typeof Reviews.Type
}
// Anyone can comment on a public repository, and feedback becomes a request to Claude. Only
// people who can already change the repository count.
const trusted = (c: typeof Comment.Type) =>
  !!c.user &&
  c.user.type !== 'Bot' &&
  ['OWNER', 'MEMBER', 'COLLABORATOR'].includes(c.author_association) &&
  !c.body?.includes('<!-- studio:')
export function reviewOf(raw: Raw, sent: string, handled: readonly string[] = []): Review {
  const item = (kind: string, c: typeof Comment.Type, place?: string): Feedback[] =>
    trusted(c) && c.body?.trim() && !handled.includes(kind + c.id)
      ? [
          {
            id: kind + c.id,
            author: c.user!.login,
            text: c.body.trim().slice(0, 1500),
            ...(place ? { place } : {}),
          },
        ]
      : []
  const reviews = raw.reviews.filter((r) => trusted(r) && !['DISMISSED', 'PENDING'].includes(r.state))
  const feedback = [
    ...reviews.flatMap((r) => item('review-', r)),
    ...raw.inline.flatMap((c) => item('inline-', c, c.path + (c.line ? ':' + c.line : ''))),
    ...raw.comments.flatMap((c) => item('comment-', c)),
  ].slice(0, 20)
  const verdict = reviews.findLast((r) => ['APPROVED', 'CHANGES_REQUESTED'].includes(r.state))
  const state = raw.pull.merged_at
    ? 'merged'
    : raw.pull.state !== 'open'
      ? 'closed'
      : raw.pull.head.sha !== sent
        ? 'developer'
        : feedback.length
          ? 'feedback'
          : verdict?.state === 'APPROVED' && verdict.commit_id === sent
            ? 'approved'
            : 'waiting'
  return { state, feedback }
}
export const feedbackRequest = (feedback: readonly Feedback[]) =>
  'A developer reviewed this change on GitHub. Address their feedback and keep the rest of the change. If a comment needs no code change, say so in your summary.\n' +
  feedback.map((f) => '- ' + (f.place ? f.place + ': ' : '') + f.text).join('\n')
