import { it, expect } from 'vitest'
import { mkdtempSync, writeFileSync, mkdirSync, symlinkSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { sources, syncTree, allowed } from '../apps/server/files'
import { validatePaths } from '../apps/server/git'
it.each([
  '../outside.ts',
  '.git/hooks/test.js',
  'src/.env',
  'vite.config.ts',
  'nested/node_modules/a.ts',
  '/root.ts',
  'package.json',
  'x.sh',
])('rejects %s', (path) => expect(allowed(path)).toBe(false))
it('accepts nested Vue features but blocks other workspace paths', () => {
  expect(() => validatePaths(['apps/storefront/components/Notice.vue'])).not.toThrow()
  expect(() => validatePaths(['apps/server/main.ts'])).toThrow()
})
it('round trips a new directory, deletion and edit and refuses linked files', () => {
  const root = mkdtempSync(join(tmpdir(), 'studio-test-'))
  try {
    writeFileSync(join(root, 'index.html'), 'hello')
    const old = sources(root)
    mkdirSync(join(root, 'nested'))
    writeFileSync(join(root, 'nested', 'Example.ts'), 'export {}')
    writeFileSync(join(root, 'index.html'), 'updated')
    const next = sources(root)
    syncTree(root, old)
    expect(sources(root)).toEqual(old)
    syncTree(root, next)
    expect(sources(root)).toEqual(next)
    symlinkSync(join(root, 'index.html'), join(root, 'link.html'))
    expect(() => sources(root)).toThrow()
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})
it('preserves trusted configuration without accepting it from the agent', () => {
  const root = mkdtempSync(join(tmpdir(), 'studio-test-'))
  try {
    writeFileSync(join(root, 'index.html'), 'hello')
    writeFileSync(join(root, 'vite.config.ts'), 'trusted')
    expect(() => sources(root)).toThrow()
    syncTree(root, new Map([['index.html', Buffer.from('updated')]]), true)
    expect(() => sources(root)).toThrow(/vite.config.ts/)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})
