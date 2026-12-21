import { describe, expect, it } from 'vitest'
import {
  fresh,
  permitted,
  recordVersion,
  targetVersion,
  versionsOf,
  State,
  type Command,
} from '../packages/core/proposal'
import { Schema } from 'effect'

function command(action: Command['action'], text = ''): Command {
  return { action, text, version: 1, id: 'command-1', selection: '' }
}
describe('proposal versions', () => {
  it('persists undo and redo across reloads while Git keeps a linear history', () => {
    const s = fresh('shop', 'base')
    recordVersion(s, command('prompt', 'Add dark mode'), 'dark')
    recordVersion(s, command('prompt', 'New header'), 'header')
    recordVersion(s, command('undo'), 'reverse-header')
    recordVersion(s, command('undo'), 'reverse-dark')
    expect(s.current).toBe('base')
    expect(permitted(s, 'undo')).toBe(false)
    const reopened = Schema.decodeUnknownSync(State)(JSON.parse(JSON.stringify(s)))
    recordVersion(reopened, command('redo'), 'redo-dark')
    expect(reopened.current).toBe('dark')
    expect(targetVersion(reopened, command('redo')).head).toBe('header')
    expect(versionsOf(reopened).map((v) => v.label)).toEqual([
      'Original shop',
      'Add dark mode',
      'New header',
    ])
  })
  it('keeps abandoned versions available and makes restore reversible', () => {
    const s = fresh('shop', 'base')
    recordVersion(s, command('prompt', 'A'), 'a')
    recordVersion(s, command('undo'), 'undo-a')
    recordVersion(s, command('prompt', 'B'), 'b')
    expect(permitted(s, 'redo')).toBe(false)
    recordVersion(s, command('restore', 'a'), 'restore-a')
    expect(s.current).toBe('a')
    expect(targetVersion(s, command('undo')).head).toBe('b')
    expect(() => targetVersion(s, command('restore', 'another-proposal'))).toThrow()
    expect(() => targetVersion(s, command('restore', 'a'))).toThrow()
  })
  it('supports existing proposals and prevents restoring during verification or publication', () => {
    const s = fresh('shop', 'base')
    s.head = 'a'
    s.history = [{ head: 'base' }]
    s.messages = [{ role: 'user', text: 'New theme' }]
    expect(versionsOf(s)[1].label).toBe('New theme')
    recordVersion(s, command('undo'), 'undo-a')
    for (const phase of ['editing', 'checking', 'publishing', 'published', 'uncertain'] as const) {
      s.phase = phase
      expect(permitted(s, 'restore')).toBe(false)
      expect(permitted(s, 'redo')).toBe(false)
    }
  })
})
