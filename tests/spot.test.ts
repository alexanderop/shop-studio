import { expect, it } from 'vitest'
import { compileTemplate } from 'vue/compiler-sfc'
import { locate } from '../apps/server/locate'
import { createSpots, spotIn } from '../packages/core/spot'

const title = 'Drinks & more · / · 1440px · App.vue:92-92#0 · App.vue · main > h1'
const note = (from: number, what: string) => ({ file: 'App.vue', from, to: from, done: 'Resized', what })

it('reads the source position the picker added, not one in the label', () => {
  expect(
    spotIn('a', 'next', 'x · Evil.vue:1-2#3 · / · 9px · api/B.vue:4-6#1 · B.vue · p'),
  ).toMatchObject({
    file: 'api/B.vue',
    from: 4,
    to: 6,
    nth: 1,
  })
  expect(spotIn('a', 'next', 'Title · / · 1440px · App.vue · main > h1')).toBeUndefined()
})
it('starts at the selection, then follows what Claude says', () => {
  const spots = createSpots()
  expect(spots.list()).toEqual([])
  spots.start('a', title)
  expect(spots.list()).toMatchObject([{ state: 'working', label: '“Drinks & more”' }])
  spots.add('b', title.replaceAll('92', '50'))
  spots.note(note(92, 'hero title'))
  expect(spots.list().map((s) => s.state)).toEqual(['added', 'working'])
  spots.edit('shop.css')
  spots.note(note(50, 'cart button'))
  expect(spots.list().map((s) => [s.state, s.label])).toEqual([
    ['changed', 'Resized hero title'],
    ['working', 'cart button'],
  ])
  // Announced but never edited, so it is not reported as finished.
  expect(spots.end()).toEqual(['Resized hero title'])
  spots.clear()
  expect(spots.list()).toEqual([])
})
it('says it is looking when nothing is known yet', () => {
  const spots = createSpots()
  spots.start('a', '')
  expect(spots.list()).toMatchObject([{ state: 'finding' }])
  spots.note(note(1, 'a'))
  spots.note(note(2, 'b'))
  spots.edit('App.vue')
  spots.edit('App.vue')
  expect(spots.end()).toEqual(['Resized a', 'Resized b'])
})
it('tags elements and component uses with their lines, except built-ins', () => {
  const { code } = compileTemplate({
    source: '<main>\n<UiCard\n/>\n<Transition><p /></Transition></main>',
    filename: '/shop/App.vue',
    id: 'a',
    compilerOptions: { nodeTransforms: [locate('/shop')] },
  })
  expect(code).toContain('"data-studio-loc": "App.vue:1-4"')
  expect(code).toContain('"data-studio-use": "App.vue:2-3"')
  expect(code.match(/data-studio-use/g)).toHaveLength(1)
})
