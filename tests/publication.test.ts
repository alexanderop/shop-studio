import { expect, it, vi } from 'vitest'
import { fresh } from '../packages/core/proposal'
const { exec } = vi.hoisted(() => ({ exec: vi.fn() }))
vi.mock('node:child_process', () => ({ execFileSync: exec }))
import { publish } from '../apps/server/git'
import { mkdirSync, writeFileSync, rmSync } from 'node:fs'
import { renderCard, initial } from '../packages/core/card'
import { randomUUID } from 'node:crypto'
it('recovers a lost GitHub reply without a second create or push', () => {
  const s = fresh(randomUUID(), 'base')
  s.head = s.approved = s.verified = 'commit'
  s.destination = 'owner/shop'
  const path = '.studio/' + s.proposal
  mkdirSync(path + '/apps/storefront', { recursive: true })
  writeFileSync(path + '/apps/storefront/ProductCard.vue', renderCard(initial))
  let pushed = false,
    created = false,
    marked = false
  const pr = 'https://github.com/owner/shop/pull/42'
  exec.mockImplementation((bin: string, args: string[]) => {
    if (args.includes('branch')) return s.proposal
    if (args.includes('rev-parse')) return s.head
    if (args.includes('status')) return ''
    if (args.includes('remote')) return 'git@github.com:owner/shop.git'
    if (args.includes('diff')) return 'apps/storefront/ProductCard.vue'
    if (args.includes('ls-remote'))
      return args.at(-1) === 'refs/heads/main' ? 'base' : pushed ? 'commit' : ''
    if (args.includes('push')) {
      expect(pushed).toBe(false)
      pushed = true
      return ''
    }
    if (bin === 'gh' && args.includes('list'))
      return JSON.stringify(
        created
          ? [
              {
                headRefOid: s.head,
                baseRefName: 'main',
                url: pr,
                state: 'OPEN',
                body: 'studio:' + s.proposal,
              },
            ]
          : [],
      )
    if (bin === 'gh' && args.includes('create')) {
      expect(marked).toBe(true)
      expect(created).toBe(false)
      created = true
      throw Error('timeout')
    }
    throw Error('Unexpected call')
  })
  try {
    expect(() => publish(s, () => (marked = true), false)).toThrow('timeout')
    expect(
      publish(
        s,
        () => {
          throw Error('Duplicate')
        },
        true,
      ),
    ).toBe(pr)
    expect(exec.mock.calls.filter(([, a]) => a.includes('create'))).toHaveLength(1)
    expect(exec.mock.calls.filter(([, a]) => a.includes('push'))).toHaveLength(1)
  } finally {
    rmSync(path, { recursive: true })
  }
})
