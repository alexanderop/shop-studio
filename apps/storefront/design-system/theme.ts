import design from './design-system.json'
import '@fontsource-variable/dm-sans'
import '@fontsource/fraunces/600.css'
export function applyTheme({ colors, typography, spacing }: typeof design) {
  const style = document.documentElement.style
  for (const [name, value] of Object.entries(colors)) style.setProperty('--' + name, value)
  style.setProperty('--font-body', typography.body + ', sans-serif')
  style.setProperty('--font-heading', typography.heading + ', serif')
  style.setProperty('--font-size', typography.size + 'px')
  style.setProperty('--radius', spacing.radius + 'px')
  for (const step of [1, 2, 3, 4, 5, 6, 8, 10, 12])
    style.setProperty('--space-' + step, spacing.unit * step + 'px')
}
applyTheme(design)
