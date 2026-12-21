import { project } from '../../studio.config.ts'
import { allowed, sources, syncTree } from './files.ts'
import { mkdtempSync, mkdirSync, writeFileSync, realpathSync, lstatSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { resolve, join } from 'node:path'
import { randomUUID } from 'node:crypto'
import { fresh, type Proposal } from '../../packages/core/proposal.ts'
import {
  prBody,
  prTitle,
  proposalMarker,
  updateBody,
  updateMarker,
  type Content,
  type Extra,
} from '../../packages/core/handoff.ts'

export const dir = resolve('.studio')
mkdirSync(dir, { recursive: true, mode: 0o700 })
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
    !lstatSync(join(cwd, project.source)).isDirectory()
  )
    throw Error(
      'The worktree changed outside Studio. Preserved all files. Start a new proposal or inspect ' + cwd,
    )
}
export function changed(s: Proposal) {
  return git('.', 'diff', '--no-renames', '--name-only', s.base, s.head).split('\n').filter(Boolean)
}
export function validatePaths(names: string[]) {
  if (
    !names.length ||
    names.some(
      (name) =>
        !name.startsWith(project.source + '/') || !allowed(name.slice(project.source.length + 1)),
    )
  )
    throw Error('Unexpected change outside the approved source tree.')
}
export function apply(s: Proposal, root: string) {
  assertClean(s)
  const cwd = work(s)
  const target = join(cwd, project.source)
  if (realpathSync(target) !== join(realpathSync(cwd), project.source))
    throw Error('Unexpected workspace path')
  syncTree(target, sources(root), true)
  git(cwd, 'add', '-A', '--', project.source)
  const paths = git(cwd, 'diff', '--cached', '--name-only', '--no-renames').split('\n').filter(Boolean)
  if (!paths.length) return s.head
  validatePaths(paths)
  git(cwd, 'commit', '-qm', 'feat: update project from studio proposal', '--', project.source)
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
// Nothing reached GitHub, so the user can fix the cause and send again.
export class NotSent extends Error {}
// Someone else pushed to the branch. It is theirs from here on.
export class TakenOver extends Error {}
export const pullNumber = (url: string) => /\/pull\/(\d+)$/.exec(url)?.[1] ?? ''

// GitHub has no API for images in a pull request. Keep them on a branch of their own, so they never
// become part of the change.
function uploadShots(s: Proposal, repo: string, shots: Record<string, string>) {
  const ref = 'refs/heads/studio-evidence/' + s.proposal
  const prior = git('.', 'ls-remote', 'origin', ref).split(/\s/)[0]
  const entries = Object.entries(shots).map(
    ([name, path]) => `100644 blob ${git('.', 'hash-object', '-w', resolve(path))}\t${name}.png`,
  )
  const tree = execFileSync('git', ['mktree'], {
    encoding: 'utf8',
    input: entries.join('\n') + '\n',
  }).trim()
  const commit = git(
    '.',
    'commit-tree',
    tree,
    ...(prior ? ['-p', prior] : []),
    '-m',
    'docs: add studio screenshots [skip ci]',
  )
  git('.', 'push', '--force-with-lease=' + ref + ':' + prior, 'origin', commit + ':' + ref)
  return (name: string) => `https://github.com/${repo}/blob/${commit}/${name}.png?raw=true`
}
export function publish(
  s: Proposal,
  content: Content,
  shots: Record<string, string>,
  markCreate: () => void,
  attempted: boolean,
) {
  const repo = destination()
  const branch = 'refs/heads/' + s.proposal
  const remote = (ref: string) => git('.', 'ls-remote', 'origin', ref).split(/\s/)[0]
  const gh = (...args: string[]) => run('.', 'gh', ...args)
  const push = (expected: string) => {
    git(
      work(s),
      'push',
      '--force-with-lease=' + branch + ':' + expected,
      'origin',
      s.head + ':' + branch,
    )
    if (remote(branch) !== s.head) throw Error('Push unconfirmed')
  }
  const extra = (): Extra => {
    const behind = Number(git('.', 'rev-list', '--count', s.base + '..refs/studio/main'))
    try {
      return { behind, images: uploadShots(s, repo, shots) }
    } catch (e) {
      // The change matters more than its pictures. The pull request says they are missing.
      console.error('Screenshots not uploaded:', e instanceof Error ? e.message : e)
      return { behind }
    }
  }
  const find = () => {
    const items: unknown = JSON.parse(
      gh(
        'pr',
        'list',
        '--state',
        'all',
        '--head',
        s.proposal,
        '--json',
        'headRefOid,baseRefName,url,state,body',
        '--repo',
        repo,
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
      !pr.body.includes(proposalMarker(s.proposal)) ||
      !pr.url.startsWith('https://github.com/' + repo + '/pull/')
    )
      throw Error('A conflicting pull request exists. Inspect it on GitHub.')
    return String(pr.url)
  }
  try {
    assertClean(s)
    validatePaths(changed(s))
    if (
      !repo ||
      s.destination !== repo ||
      s.head !== s.verified ||
      s.head !== s.approved ||
      s.base === s.head
    )
      throw Error('The approved candidate or destination changed.')
    // A newer main is fine: GitHub compares with the common commit. A base that was never pushed is
    // not, because the pull request would then include unrelated local commits.
    git('.', 'fetch', '--no-tags', 'origin', '+refs/heads/main:refs/studio/main')
    try {
      git('.', 'merge-base', '--is-ancestor', s.base, 'refs/studio/main')
    } catch {
      throw Error(
        'This change starts from local commits that are not on GitHub yet. Push main first, then send again.',
      )
    }
  } catch (e) {
    throw new NotSent(e instanceof Error ? e.message : String(e))
  }
  if (s.pr) {
    const path = 'repos/' + repo + '/issues/' + pullNumber(s.pr) + '/comments'
    const at = remote(branch)
    if (at !== s.head) {
      if (at !== s.sent)
        throw new TakenOver('A developer changed this pull request, so your update was not sent.')
      push(at)
    }
    const comments: unknown = JSON.parse(gh('api', path + '?per_page=100'))
    if (!Array.isArray(comments)) throw Error('Cannot read GitHub response')
    if (!comments.some((c) => String(c.body).includes(updateMarker(s.head))))
      gh('api', '-X', 'POST', path, '-f', 'body=' + updateBody(content, extra()))
    return s.pr
  }
  const found = find()
  if (found) return found
  if (attempted) throw Error('PR creation is unconfirmed. Check GitHub before taking further action.')
  const prior = remote(branch)
  if (prior && prior !== s.head) throw Error('The remote branch has changed.')
  if (!prior) push('')
  const body = prBody(content, extra())
  markCreate()
  gh(
    'pr',
    'create',
    '--draft',
    '--head',
    s.proposal,
    '--base',
    'main',
    '--title',
    prTitle(content.brief.title),
    '--body',
    body,
    '--repo',
    repo,
  )
  const url = find()
  if (!url) throw Error('Draft not yet visible. Check again.')
  return url
}
export function materialize(head: string) {
  if (!/^[a-f0-9]{40}$/.test(head)) throw Error('Invalid commit')
  const target = mkdtempSync(join(dir, 'source-'))
  for (const entry of git('.', 'ls-tree', '-r', head, project.source).split('\n')) {
    const [meta, path] = entry.split('\t')
    if (!path?.startsWith(project.source + '/') || !meta.startsWith('100644 blob '))
      throw Error('Unsupported source entry')
    const name = path.slice(project.source.length + 1)
    if (name === 'vite.config.ts') continue
    if (!allowed(name)) throw Error('Unsupported source: ' + name)
    mkdirSync(join(target, name, '..'), { recursive: true })
    writeFileSync(
      join(target, name),
      execFileSync('git', ['cat-file', 'blob', meta.split(' ')[2]], { maxBuffer: 256000 }),
    )
  }
  sources(target)
  return target
}
