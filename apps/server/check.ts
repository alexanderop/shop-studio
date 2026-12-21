import { library, designErrors } from './design.ts'
import { sources } from './files.ts'
import { chromium } from 'playwright'
import { join, resolve } from 'node:path'
import { rmSync } from 'node:fs'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { dir, materialize, changed, validatePaths } from './git.ts'
import { preview } from './preview.ts'
import type { Proposal } from '../../packages/core/proposal.ts'
import { project } from '../../studio.config.ts'
// The candidate itself failed, as opposed to Studio failing to check it. Claude can fix these.
export class CheckFailure extends Error {}
export const shot = (head: string, width: number) => join(dir, head + '-' + width + '.png')
export async function verify(s: Proposal, progress: (msg: string) => void) {
  validatePaths(changed(s))
  const browser = await chromium.launch()
  try {
    let original: ReturnType<typeof sources> | undefined
    for (const head of [s.base, s.head]) {
      const root = materialize(head)
      try {
        const files = sources(root)
        const info = library(files)
        if (head === s.base) original = files
        if (info && original && head === s.head) {
          const problems = designErrors(original, files, 'review')
          if (problems.length) throw Error(problems.join('\n'))
          progress('Design tokens and component reuse checked')
        }
        if (head === s.head) {
          const { stdout } = await promisify(execFile)(
            process.execPath,
            [resolve('apps/server/typecheck.ts'), root],
            { timeout: 30000 },
          )
          if (stdout.trim() !== 'TypeScript passed') throw Error(stdout.trim() || 'TypeScript failed')
          progress('TypeScript passed')
        }
        for (const width of [1440, 390]) {
          const server = await preview(root)
          try {
            const page = await browser.newPage({
              viewport: { width, height: width === 390 ? 844 : 980 },
              serviceWorkers: 'block',
            })
            try {
              page.setDefaultTimeout(10000)
              const errors: string[] = []
              page.on('pageerror', (e) => errors.push(e.message))
              await page
                .context()
                .route('**/*', (r) =>
                  r.request().url().startsWith(server.url) ? r.continue() : r.abort(),
                )
              await page.goto(server.url)
              await page.waitForFunction(
                () =>
                  document.body.innerText.trim().length > 0 || document.querySelector('canvas,img,svg'),
              )
              await project.ready(page)
              await page.evaluate(() => document.fonts.ready.then(() => true))
              if (
                (await page.locator('vite-error-overlay').count()) ||
                (await page.evaluate(() => document.documentElement.scrollWidth > innerWidth))
              )
                throw Error('Rendering failed or horizontal overflow at ' + width + 'px')
              if (info && head === s.head) {
                for (const role of ['button', 'textbox', 'combobox'] as const) {
                  const controls = page.getByRole(role)
                  const named = page.getByRole(role, { name: /\S/ })
                  if ((await controls.count()) !== (await named.count()))
                    throw Error('Missing accessible name for ' + role + ' at ' + width + 'px')
                }
                if (width === 1440) progress('Visible buttons and form controls have accessible names')
              }
              await page.screenshot({ path: shot(head, width), fullPage: true })
              await project.check(page)
              if (info && head === s.head && width === 1440) {
                await page.goto(server.url + 'design-system/index.html')
                for (const c of info.design.components)
                  await page
                    .locator('[data-example="' + c.name + '"]')
                    .first()
                    .waitFor({ timeout: 4000 })
                progress(
                  'Design system · ' + info.design.components.length + ' component examples rendered',
                )
              }
              if (errors.length) throw Error(errors[0])
              if (head === s.head) progress(width + 'px · rendering and project checks passed')
            } finally {
              await page.close()
            }
          } finally {
            await server.close()
          }
        }
      } catch (e) {
        if (head === s.base) throw e
        throw new CheckFailure(e instanceof Error ? e.message : String(e))
      } finally {
        rmSync(root, { recursive: true, force: true })
      }
    }
  } finally {
    await browser.close()
  }
}
