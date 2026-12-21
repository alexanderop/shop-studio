import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { fresh, type Proposal } from '../packages/core/proposal'
import { updateMarker, type Content } from '../packages/core/handoff'
const { exec } = vi.hoisted(() => ({ exec: vi.fn() }))
vi.mock('node:child_process', () => ({ execFileSync: exec }))
import { NotSent, publish, TakenOver } from '../apps/server/git'
import { mkdirSync, rmSync } from 'node:fs'
import { randomUUID } from 'node:crypto'

const pr = 'https://github.com/owner/shop/pull/42'
let s: Proposal, path: string, content: Content
// What GitHub has.
let hub: {
  branch: string
  created: boolean
  comments: { body: string }[]
  loseReply: boolean
  ancestor: boolean
}
const calls = (word: string) => exec.mock.calls.filter(([, a]) => a.includes(word))
const never = () => {
  throw Error('Duplicate')
}
beforeEach(() => {
  exec.mockReset()
  s = fresh(randomUUID(), 'base')
  s.head = s.approved = s.verified = 'commit'
  s.destination = 'owner/shop'
  path = '.studio/' + s.proposal
  mkdirSync(path + '/apps/storefront', { recursive: true })
  hub = { branch: '', created: false, comments: [], loseReply: false, ancestor: true }
  content = {
    proposal: s.proposal,
    head: s.head,
    base: s.base,
    brief: { title: 'Show the age limit', criteria: ['Beer shows 16+'], repo: 'owner/shop' },
    summary: '',
    requests: [],
    files: ['ProductCard.vue'],
    facts: [],
    checks: [],
  }
  exec.mockImplementation((bin: string, args: string[]) => {
    if (bin === 'gh') {
      if (args.includes('list'))
        return JSON.stringify(
          hub.created
            ? [
                {
                  headRefOid: hub.branch,
                  baseRefName: 'main',
                  url: pr,
                  state: 'OPEN',
                  body: '<!-- studio:' + s.proposal + ' -->',
                },
              ]
            : [],
        )
      if (args.includes('create')) {
        expect(hub.created).toBe(false)
        hub.created = true
        if (hub.loseReply) throw Error('timeout')
        return pr
      }
      if (args.includes('POST')) {
        hub.comments.push({ body: args.at(-1)! })
        if (hub.loseReply) throw Error('timeout')
        return '{}'
      }
      return JSON.stringify(hub.comments)
    }
    if (args.includes('mktree') || args.includes('commit-tree') || args.includes('hash-object'))
      return 'x'
    if (args.includes('fetch')) return ''
    if (args.includes('merge-base')) {
      if (!hub.ancestor) throw Error('exit 1')
      return ''
    }
    if (args.includes('rev-list')) return '0'
    if (args.includes('branch')) return s.proposal
    if (args.includes('rev-parse')) return s.head
    if (args.includes('status')) return ''
    if (args.includes('remote')) return 'git@github.com:owner/shop.git'
    if (args.includes('diff')) return 'apps/storefront/ProductCard.vue'
    if (args.includes('ls-remote')) return args.at(-1)!.includes('evidence') ? '' : hub.branch
    if (args.includes('push')) {
      if (args.at(-1)!.includes('evidence')) return ''
      hub.branch = s.head
      return ''
    }
    throw Error('Unexpected call ' + args.join(' '))
  })
})
afterEach(() => rmSync(path, { recursive: true }))
const pushes = () => calls('push').filter(([, a]) => !a.at(-1).includes('evidence'))

it('recovers a lost GitHub reply without a second create or push', () => {
  hub.loseReply = true
  let marked = false
  expect(() => publish(s, content, {}, () => (marked = true), false)).toThrow('timeout')
  expect(marked).toBe(true)
  expect(publish(s, content, {}, never, true)).toBe(pr)
  expect(calls('create')).toHaveLength(1)
  expect(pushes()).toHaveLength(1)
})
it('sends an update to the same pull request once', () => {
  Object.assign(s, { pr, sent: 'before' })
  hub.branch = 'before'
  hub.loseReply = true
  expect(() => publish(s, content, {}, never, true)).toThrow('timeout')
  expect(publish(s, content, {}, never, true)).toBe(pr)
  expect(pushes()).toHaveLength(1)
  expect(hub.comments).toHaveLength(1)
  expect(hub.comments[0].body).toContain(updateMarker(s.head))
  expect(calls('create')).toHaveLength(0)
})
it('never overwrites a commit from a developer', () => {
  Object.assign(s, { pr, sent: 'before' })
  hub.branch = 'developer'
  expect(() => publish(s, content, {}, never, true)).toThrow(TakenOver)
  expect(pushes()).toHaveLength(0)
})
it('sends nothing when the change starts from commits GitHub does not have', () => {
  hub.ancestor = false
  expect(() => publish(s, content, {}, never, false)).toThrow(NotSent)
  expect(pushes()).toHaveLength(0)
})
