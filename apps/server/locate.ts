import { relative } from 'node:path'
import type { SFCTemplateCompileOptions } from 'vue/compiler-sfc'
type Transform = NonNullable<
  NonNullable<SFCTemplateCompileOptions['compilerOptions']>['nodeTransforms']
>[number]
// These render something else or nothing, so an attribute on them goes nowhere.
const builtIn = /^(transition|keep-?alive|teleport|suspense|base-?transition)$/i
// Writes the source lines of each element into the preview. A component's root element carries
// both its own lines (loc) and the lines where the component is used (use).
export const locate =
  (root: string, components = true): Transform =>
  (node, context) => {
    if (node.type !== 1 || (node.tagType !== 0 && node.tagType !== 1) || builtIn.test(node.tag)) return
    // Vue warns about an attribute on a component without a single root element.
    if (node.tagType && !components) return
    const { loc } = node
    node.props.push({
      type: 6,
      name: node.tagType ? 'data-studio-use' : 'data-studio-loc',
      nameLoc: loc,
      loc,
      value: {
        type: 2,
        content: relative(root, context.filename) + ':' + loc.start.line + '-' + loc.end.line,
        loc,
      },
    })
  }
