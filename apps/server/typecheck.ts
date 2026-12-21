import { execFileSync } from 'node:child_process'
import { writeFileSync, mkdtempSync, rmSync } from 'node:fs'
import { resolve, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { sources } from './files.ts'
const root = resolve(process.argv[2])
sources(root)
const base = fileURLToPath(new URL('../../', import.meta.url))
const tmp = mkdtempSync(join(base, '.studio', 'check-'))
try {
  const config = join(tmp, 'tsconfig.json')
  writeFileSync(
    config,
    JSON.stringify({
      extends: join(base, 'tsconfig.json'),
      include: [root + '/**/*.ts', root + '/**/*.vue', root + '/**/*.tsx'],
    }),
  )
  execFileSync(
    process.execPath,
    [join(base, 'node_modules/vue-tsc/bin/vue-tsc.js'), '--noEmit', '-p', config],
    { cwd: base, timeout: 24000, stdio: 'pipe' },
  )
  console.log('TypeScript passed')
} catch (e) {
  console.log(
    String(e && typeof e === 'object' && 'stdout' in e ? e.stdout : e).slice(0, 3500) ||
      'TypeScript failed',
  )
} finally {
  rmSync(tmp, { recursive: true, force: true })
}
