import { describe, expect, it } from 'vitest'
import { Schema } from 'effect'
import {
  amendVersion,
  fresh,
  permitted,
  recordVersion,
  rememberThread,
  setThread,
  State,
  threadOf,
  versionsOf,
  type Command,
} from '../packages/core/proposal'

const command = (action: Command['action'], text = ''): Command => ({
  action,
  text,
  version: 1,
  id: 'command-1',
  selection: '',
})
describe('conversation per version', () => {
  it('goes back and forward with undo, redo and restore', () => {
    const s = fresh('shop', 'base')
    setThread(s, { id: 'a', cost: 1 })
    recordVersion(s, command('prompt', 'A'), 'a')
    setThread(s, { id: 'b', cost: 2 })
    recordVersion(s, command('prompt', 'B'), 'b')
    recordVersion(s, command('undo'), 'undo-b')
    expect(threadOf(s)).toEqual({ id: 'a', cost: 1 })
    recordVersion(s, command('undo'), 'undo-a')
    expect(threadOf(s)).toBeUndefined()
    const reopened = Schema.decodeUnknownSync(State)(JSON.parse(JSON.stringify(s)))
    recordVersion(reopened, command('restore', 'b'), 'restore-b')
    expect(threadOf(reopened)).toEqual({ id: 'b', cost: 2 })
  })
  it('keeps a reply that changed no files', () => {
    const s = fresh('shop', 'base')
    setThread(s, { id: 'a' })
    recordVersion(s, command('prompt', 'A'), 'a')
    rememberThread(s, { id: 'a-question' })
    setThread(s, { id: 'b' })
    recordVersion(s, command('prompt', 'B'), 'b')
    recordVersion(s, command('undo'), 'undo-b')
    expect(threadOf(s)).toEqual({ id: 'a-question' })
  })
  it('reads the session of proposals saved before versions had one', () => {
    const s = fresh('shop', 'base')
    s.session = 'old'
    expect(threadOf(s)).toEqual({ id: 'old' })
    setThread(s, undefined)
    expect(threadOf(s)).toBeUndefined()
  })
  it('folds an automatic fix into the version that needed it', () => {
    const s = fresh('shop', 'base')
    recordVersion(s, command('prompt', 'A'), 'a', 0.1)
    recordVersion(s, command('prompt', 'B'), 'broken', 0.2)
    amendVersion(s, 'fixed', 0.3)
    expect(versionsOf(s).map((v) => [v.head, v.label, v.cost])).toEqual([
      ['base', 'Original shop', undefined],
      ['a', 'A', 0.1],
      ['fixed', 'B', 0.3],
    ])
    expect([s.head, s.current]).toEqual(['fixed', 'fixed'])
    recordVersion(s, command('undo'), 'undo')
    expect(s.current).toBe('a')
    recordVersion(s, command('redo'), 'redo')
    expect(s.current).toBe('fixed')
  })
})
it('accepts messages only while work is running', () => {
  const s = fresh('shop', 'base')
  expect(permitted(s, 'steer')).toBe(false)
  expect(permitted(s, 'unqueue')).toBe(false)
  for (const phase of ['editing', 'checking'] as const) {
    s.phase = phase
    expect(permitted(s, 'steer')).toBe(true)
    expect(permitted(s, 'prompt')).toBe(false)
  }
  s.phase = 'publishing'
  expect(permitted(s, 'steer')).toBe(false)
})
