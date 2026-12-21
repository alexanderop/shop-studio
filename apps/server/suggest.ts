import { readFileSync } from 'node:fs'
import type { Plugin } from 'vite'
import { locate } from './locate.ts'

// Adds "Suggest a change" to any Vue app during development. Never part of a build.
//   plugins: [vue(), suggestChange()]
export function suggestChange(studio = 'http://127.0.0.1:4177'): Plugin {
  const script = (name: string) => readFileSync(new URL(name, import.meta.url), 'utf8')
  return {
    name: 'suggest-change',
    apply: 'serve',
    // Tells Studio which source lines an element comes from.
    configResolved(config) {
      const api = config.plugins.find((p) => p.name === 'vite:vue')?.api
      if (!api) return
      const { template } = api.options
      const compilerOptions = template?.compilerOptions
      api.options = {
        ...api.options,
        template: {
          ...template,
          compilerOptions: {
            ...compilerOptions,
            nodeTransforms: [...(compilerOptions?.nodeTransforms ?? []), locate(config.root, false)],
          },
        },
      }
    },
    transformIndexHtml: () => [
      {
        tag: 'script',
        injectTo: 'body',
        children:
          ';(() => {\nconst studioUrl = ' +
          JSON.stringify(studio) +
          '\n' +
          script('./picker.js') +
          script('./suggest.js') +
          '})()',
      },
    ],
  }
}
