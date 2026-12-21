import { Schema as S } from 'effect'

const color = S.String.check(S.isPattern(/^#[0-9a-f]{6}$/i))
const font = S.Literals(['DM Sans Variable', 'Fraunces', 'Georgia', 'Arial', 'system-ui'])
const text = S.String.check(S.isMaxLength(500))
export const Settings = S.Struct({
  colors: S.Struct({
    brand: color,
    'on-brand': color,
    surface: color,
    ink: color,
    muted: color,
    border: color,
    soft: color,
    banner: color,
    warning: color,
    danger: color,
  }),
  typography: S.Struct({
    body: font,
    heading: font,
    size: S.Int.check(S.isBetween({ minimum: 12, maximum: 20 })),
  }),
  spacing: S.Struct({
    unit: S.Int.check(S.isBetween({ minimum: 2, maximum: 8 })),
    radius: S.Int.check(S.isBetween({ minimum: 0, maximum: 32 })),
  }),
  guidelines: S.String.check(S.isMaxLength(1400)),
})
export const Catalog = S.Struct({
  ...Settings.fields,
  components: S.Array(
    S.Struct({
      name: S.String.check(S.isPattern(/^Ui[A-Z][A-Za-z0-9]{0,48}$/)),
      description: text,
      props: text,
      example: text,
    }),
  ),
})
export type Design = typeof Catalog.Type
export type Library = { design: Design; usage: Record<string, string[]> }
