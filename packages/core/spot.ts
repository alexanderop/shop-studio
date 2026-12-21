import { Schema as S } from 'effect'

const Line = S.Int.check(S.isGreaterThanOrEqualTo(1))
// What Claude says right before it changes something.
export const Working = S.Struct({
  file: S.String.check(S.isMinLength(1), S.isMaxLength(200)),
  from: Line,
  to: Line,
  done: S.String.check(S.isMinLength(1), S.isMaxLength(40)),
  what: S.String.check(S.isMinLength(1), S.isMaxLength(60)),
})
export type Working = typeof Working.Type
// A place in the preview to mark. Lines belong to the source as it was when the spot was made.
export type Spot = {
  id: string
  state: 'finding' | 'working' | 'added' | 'next' | 'changed'
  label: string
  file?: string
  from?: number
  to?: number
  // Which of several elements from the same source line, for one the user picked in a list.
  nth?: number
}

// The picker adds the source position after the label, so the last match is the real one.
export function spotIn(id: string, state: Spot['state'], selection: string): Spot | undefined {
  const at = [...selection.matchAll(/ · ([^·]+\.vue):(\d+)-(\d+)#(\d+)(?= · )/g)].at(-1)
  if (!at) return
  const label = selection.split(' · ')[0]
  return {
    id,
    state,
    label: '“' + (label.length > 40 ? label.slice(0, 39) + '…' : label) + '”',
    file: at[1],
    from: Number(at[2]),
    to: Number(at[3]),
    nth: Number(at[4]),
  }
}

// Follows one run. Nothing here is saved: after a restart no run is active.
export function createSpots() {
  let active = false
  let picked: Spot[] = []
  let notes: { spot: Spot; done: string; edited: boolean }[] = []
  let count = 0
  const settle = () => {
    for (const note of notes)
      if (note.edited && note.spot.state === 'working')
        note.spot = { ...note.spot, state: 'changed', label: note.done }
  }
  const clear = () => {
    active = false
    picked = []
    notes = []
  }
  return {
    clear,
    start(id: string, selection: string) {
      clear()
      active = true
      const spot = spotIn(id, 'working', selection)
      if (spot) picked = [spot]
    },
    // Claude goes back to the same request, to fix what the checks found.
    resume() {
      active = true
    },
    add(id: string, selection: string) {
      const spot = spotIn(id, 'added', selection)
      if (spot) picked = [...picked, spot]
    },
    note({ file, from, to, done, what }: Working) {
      settle()
      // Claude is now more precise than the selection that started the run.
      picked = picked.filter(
        (p) => p.state === 'added' && !(p.file === file && p.from! <= to && p.to! >= from),
      )
      const spot: Spot = { id: 'note-' + ++count, state: 'working', label: what, file, from, to }
      notes = [...notes, { spot, done: done + ' ' + what, edited: false }]
    },
    edit(file: string) {
      const open = notes.filter((n) => !n.edited)
      // A style or script edit often serves a note about the markup it affects.
      const note = open.find((n) => n.spot.file === file) ?? open.at(-1)
      if (note) note.edited = true
    },
    // Claude finished. Returns what it changed, in its own words.
    end() {
      settle()
      active = false
      picked = []
      notes = notes.filter((n) => n.edited)
      return [...new Set(notes.map((n) => n.done))]
    },
    focus: () => notes.findLast((n) => n.spot.state === 'working')?.spot.label,
    list(): Spot[] {
      const spots = [...picked, ...notes.map((n) => n.spot)]
      return active && !spots.some((spot) => spot.state === 'working')
        ? [{ id: 'finding', state: 'finding', label: '' }, ...spots]
        : spots
    },
  }
}
