import { withoutFavorites } from '../../packages/core/favorites.ts'
import { execFileSync } from 'node:child_process'
import { mkdirSync, readFileSync, writeFileSync, existsSync, realpathSync, lstatSync } from 'node:fs'
import { resolve, join } from 'node:path'
import { randomUUID } from 'node:crypto'
import { fresh, type Proposal } from '../../packages/core/proposal.ts'
import { renderCard, type Layout } from '../../packages/core/card.ts'
export const dir = resolve('.studio')
mkdirSync(dir, { recursive: true, mode: 0o700 })
export const file = 'apps/storefront/ProductCard.vue'
const shop = 'apps/storefront/App.vue'
export const work = (s: Proposal) => join(dir, s.proposal)
export function run(cwd: string, cmd: string, ...args: string[]) {
  return execFileSync(cmd, args, {
    cwd,
    encoding: 'utf8',
    timeout: 30000,
    maxBuffer: 2e6,
    stdio: ['ignore', 'pipe', 'pipe'],
    env: { ...process.env, GIT_TERMINAL_PROMPT: '0', GH_PROMPT_DISABLED: '1' },
  }).trimEnd()
}
export function git(cwd: string, ...args: string[]) {
  return run(
    cwd,
    'git',
    '-c',
    'core.hooksPath=/dev/null',
    '-c',
    'commit.gpgSign=false',
    '--literal-pathspecs',
    ...args,
  )
}
export function create() {
  const s = fresh('proposal-' + randomUUID().slice(0, 12), git('.', 'rev-parse', 'main'))
  if (git('.', 'show', s.base + ':' + file) !== renderCard(s.layout).trimEnd())
    throw Error('Base card differs from the supported layout.')
  git('.', 'worktree', 'add', '-b', s.proposal, work(s), s.base)
  return s
}
export function assertClean(s: Proposal) {
  const cwd = work(s)
  if (
    realpathSync(cwd) !== realpathSync(dir) + '/' + s.proposal ||
    git(cwd, 'branch', '--show-current') !== s.proposal ||
    git(cwd, 'rev-parse', 'HEAD') !== s.head ||
    git(cwd, 'status', '--porcelain', '--untracked-files=all') ||
    !lstatSync(join(cwd, file)).isFile() ||
    readFileSync(join(cwd, file), 'utf8') !== renderCard(s.layout)
  )
    throw Error(
      'The worktree changed outside Studio. Preserved all files. Start a new proposal or inspect ' + cwd,
    )
}
export function apply(s: Proposal, layout: Layout) {
  assertClean(s)
  const cwd = work(s)
  const changes = new Map<string, string>()
  if (renderCard(layout) !== renderCard(s.layout)) changes.set(file, renderCard(layout))
  if ((layout.favorites ?? true) !== (s.layout.favorites ?? true)) {
    const original = git(cwd, 'show', s.base + ':' + shop) + '\n'
    if (!lstatSync(join(cwd, shop)).isFile()) throw Error('Unexpected storefront file')
    changes.set(shop, layout.favorites === false ? withoutFavorites(original) : original)
  }
  if (!changes.size)
    throw Error('This request leaves the product card unchanged. Try a different change.')
  for (const [name, content] of changes) writeFileSync(join(cwd, name), content)
  git(cwd, 'add', '--', ...changes.keys())
  git(
    cwd,
    'commit',
    '-qm',
    'feat(storefront): update product card presentation',
    '--',
    ...changes.keys(),
  )
  return git(cwd, 'rev-parse', 'HEAD')
}
export function diff(s: Proposal) {
  return git('.', 'diff', '--no-ext-diff', '--no-textconv', s.base, s.head)
}
export function destination() {
  try {
    const url = git('.', 'remote', 'get-url', '--push', 'origin')
    const repo = /^(?:git@github\.com:|https:\/\/github\.com\/)([\w.-]+\/[\w.-]+)$/
      .exec(url)?.[1]
      ?.replace(/\.git$/, '')
    if (!repo || git('.', 'remote', 'get-url', 'origin') !== url) return ''
    return repo
  } catch {
    return ''
  }
}
export function publish(s: Proposal, markCreate: () => void, attempted: boolean) {
  assertClean(s)
  const repo = destination()
  if (
    !repo ||
    s.destination !== repo ||
    s.head !== s.verified ||
    s.head !== s.approved ||
    s.base === s.head ||
    git(work(s), 'diff', '--name-only', '--no-renames', s.base, s.head)
      .split('\n')
      .some((name) => name !== file && name !== shop)
  )
    throw Error('The approved candidate or destination changed.')
  const branch = 'refs/heads/' + s.proposal
  const remote = (ref: string) => git('.', 'ls-remote', 'origin', ref).split(/\s/)[0]
  const gh = (...args: string[]) => run('.', 'gh', 'pr', ...args, '--repo', repo)
  const find = () => {
    const items: unknown = JSON.parse(
      gh(
        'list',
        '--state',
        'all',
        '--head',
        s.proposal,
        '--json',
        'headRefOid,baseRefName,url,state,body',
      ),
    )
    if (!Array.isArray(items)) throw Error('Cannot read GitHub response')
    if (!items.length) return ''
    const [pr] = items
    if (
      items.length !== 1 ||
      pr.headRefOid !== s.head ||
      pr.baseRefName !== 'main' ||
      pr.state !== 'OPEN' ||
      !pr.body.includes('studio:' + s.proposal) ||
      !pr.url.startsWith('https://github.com/' + repo + '/pull/')
    )
      throw Error('A conflicting pull request exists. Inspect it on GitHub.')
    return String(pr.url)
  }
  const found = find()
  if (found) return found
  if (attempted) throw Error('PR creation is unconfirmed. Check GitHub before taking further action.')
  if (remote('refs/heads/main') !== s.base)
    throw Error('Remote main changed. Start a new proposal on the current main.')
  const prior = remote(branch)
  if (prior && prior !== s.head) throw Error('The remote branch has changed.')
  if (!prior) git(work(s), 'push', '--force-with-lease=' + branch + ':', 'origin', s.head + ':' + branch)
  if (remote(branch) !== s.head) throw Error('Push unconfirmed')
  markCreate()
  gh(
    'create',
    '--draft',
    '--head',
    s.proposal,
    '--base',
    'main',
    '--title',
    'feat(storefront): update product card presentation',
    '--body',
    'Product card update from Shop Studio.\n\n' +
      s.checks.join('\n') +
      '\n\nReviewed revision ' +
      s.head +
      '\n<!-- studio:' +
      s.proposal +
      ' -->',
  )
  const url = find()
  if (!url) throw Error('Draft not yet visible. Check again.')
  return url
}
export function materialize(head: string) {
  const target = join(dir, 'snapshots', head)
  if (!existsSync(target)) mkdirSync(target, { recursive: true })
  for (const name of git('.', 'ls-tree', '-r', '--name-only', head, 'apps/storefront').split('\n')) {
    if (!/^apps\/storefront\/[\w.-]+$/.test(name)) throw Error('Unexpected storefront source')
    writeFileSync(join(target, name.split('/').pop() || ''), git('.', 'show', head + ':' + name) + '\n')
  }
  return target
}
