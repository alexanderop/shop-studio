import { it, expect, describe } from 'vitest'
import { designErrors, library, manifest, settings, instructions } from '../apps/server/design'
import { readFileSync, readdirSync } from 'node:fs'
import { fresh, permitted, recordVersion } from '../packages/core/proposal'
const root = 'apps/storefront/'
const base = new Map(
  [
    'App.vue',
    'ProductCard.vue',
    'Reviews.vue',
    ...readdirSync(root + 'design-system').map((f) => 'design-system/' + f),
  ].map((path) => [path, readFileSync(root + path)]),
)
const change = (path: string, content: string) => new Map(base).set(path, Buffer.from(content))
describe('Grove design system', () => {
  it('exposes actual usage, tokens and guidelines to the agent', () => {
    const info = library(base)!
    expect(info.usage.UiButton).toContain('App.vue')
    expect(info.usage.UiPrice).toContain('ProductCard.vue')
    expect(instructions(info)).toContain('UiBadge')
    expect(instructions(info)).toContain(info.design.guidelines)
    expect(instructions(info, true)).toContain('LIBRARY EDIT')
  })
  it('isolates shop and library edits and guards the catalog', () => {
    expect(designErrors(base, change('design-system/UiButton.vue', 'changed'), false)).not.toEqual([])
    expect(designErrors(base, change('App.vue', 'changed'), true)).not.toEqual([])
    expect(designErrors(base, change(manifest, '{}'), true)).not.toEqual([])
    expect(
      designErrors(base, change('design-system/UiButton.vue', '<template><button /></template>'), true),
    ).toEqual([])
  })
  it('checks new violations without charging for legacy artwork', () => {
    expect(designErrors(base, base, false)).toEqual([])
    const errors = designErrors(
      base,
      change('Offer.vue', '<button style="color:#ff0077;padding:15px">Sale</button>'),
      false,
    )
    expect(errors.length).toBe(4)
    expect(
      designErrors(base, change('Offer.vue', '<UiBadge variant="discount">Sale</UiBadge>'), false),
    ).toEqual([])
  })
  it('validates settings and limits settings updates to tokens and instructions', () => {
    const design = library(base)!.design
    expect(settings(JSON.stringify(design))).not.toHaveProperty('components')
    expect(() => settings(JSON.stringify({ ...design, spacing: { unit: 500, radius: 0 } }))).toThrow()
    expect(() =>
      settings(JSON.stringify({ ...design, colors: { ...design.colors, ink: 'url(test)' } })),
    ).toThrow()
  })
  it('records reversible edits and respects proposal locks', () => {
    const state = fresh('shop', 'a')
    recordVersion(
      state,
      { action: 'design', text: '{}', id: 'change-design', version: 1, selection: '' },
      'b',
    )
    expect(state.history[0].head).toBe('a')
    expect(state.versions?.[1].label).toMatch(/design tokens/)
    state.phase = 'checking'
    expect(permitted(state, 'library')).toBe(false)
    expect(permitted(state, 'design')).toBe(false)
  })
})
