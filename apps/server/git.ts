import { project } from '../../studio.config.ts'
import { allowed, sources, syncTree } from './files.ts'
import { mkdtempSync, mkdirSync, writeFileSync, realpathSync, lstatSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { resolve, join } from 'node:path'
import { randomUUID } from 'node:crypto'
import { fresh, type Proposal } from '../../packages/core/proposal.ts'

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
export function publish(s: Proposal, markCreate: () => void, attempted: boolean) {
  assertClean(s)
  validatePaths(changed(s))
  const repo = destination()
  if (
    !repo ||
    s.destination !== repo ||
    s.head !== s.verified ||
    s.head !== s.approved ||
    s.base === s.head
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
    'feat: update application from studio proposal',
    '--body',
    'Application update from Shop Studio.\n\n' +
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
