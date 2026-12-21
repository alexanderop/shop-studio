import { spawn } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync, realpathSync } from 'node:fs'
import { resolve, dirname } from 'node:path'
import { createInterface } from 'node:readline'
import { dir } from './git.ts'
export type RequestLog = { method: string; path: string; status: number; ms: number }
export async function preview(root: string, proposal?: string, onRequest?: (item: RequestLog) => void) {
  const cache = mkdtempSync(resolve(dir, 'cache-'))
  if (proposal && !/^proposal-[a-f0-9-]+$/.test(proposal)) throw Error('Invalid proposal')
  const data = proposal ? resolve(dir, 'data', proposal) : cache
  mkdirSync(data, { recursive: true, mode: 0o700 })
  if (realpathSync(data) !== resolve(realpathSync(dir), data.slice(dir.length + 1)))
    throw Error('Unexpected database location')
  const quoted = (path: string) => JSON.stringify(realpathSync(path))
  const policy = `(version 1)
 (allow default)
 (deny file-read-data (subpath ${quoted(process.env.HOME!)}))
 (allow file-read-data (subpath ${quoted(data)}) (literal ${quoted('apps/server/api.ts')}) (literal ${quoted('apps/server/api-worker.ts')}) (literal ${quoted('.')}) (subpath ${quoted(root)}) (subpath ${quoted(cache)}) (subpath ${quoted('node_modules')}) (subpath ${quoted(dirname(process.execPath))}) (literal ${quoted('package.json')}) (literal ${quoted('apps/server/preview-worker.ts')}) (literal ${quoted('apps/server/inspector.js')}) (literal ${quoted('apps/server/picker.js')}) (literal ${quoted('apps/server/spots.js')}) (literal ${quoted('apps/server/locate.ts')}))
 (deny file-write*)
 (allow file-write* (subpath ${quoted(data)}) (subpath ${quoted(cache)}) (literal "/dev/null"))
 (deny network-outbound)
 (deny process-exec)
 (allow process-exec (literal ${quoted(process.execPath)}))`
  const child = spawn(
    '/usr/bin/sandbox-exec',
    [
      '-p',
      policy,
      process.execPath,
      resolve('apps/server/preview-worker.ts'),
      root,
      cache,
      data,
      ...(proposal ? ['live'] : []),
    ],
    { env: { PATH: dirname(process.execPath), HOME: cache, TMPDIR: cache } },
  )
  let err = ''
  child.stderr.on('data', (b) => (err = (err + String(b)).slice(-1600)))
  const done = new Promise<void>((ok) =>
    child.once('close', () => {
      rmSync(cache, { recursive: true, force: true })
      ok()
    }),
  )
  const close = async () => {
    child.kill('SIGKILL')
    await done
  }
  try {
    const url = await new Promise<string>((ok, fail) => {
      const timer = setTimeout(() => fail(Error('Preview startup timed out. ' + err)), 20000)
      child.once('error', fail)
      child.once('close', () => {
        clearTimeout(timer)
        fail(Error('Preview stopped. ' + err))
      })
      createInterface({ input: child.stdout }).on('line', (line) => {
        if (onRequest && line.startsWith('STUDIO_API ') && line.length < 500) {
          try {
            const r = JSON.parse(line.slice(11))
            if (
              typeof r.method === 'string' &&
              typeof r.path === 'string' &&
              Number.isInteger(r.status) &&
              Number.isInteger(r.ms)
            )
              onRequest({ method: r.method, path: r.path, status: r.status, ms: r.ms })
          } catch {}
        }
        if (/^STUDIO_READY http:\/\/127\.0\.0\.1:\d+\/$/.test(line)) {
          clearTimeout(timer)
          ok(line.split(' ')[1])
        }
      })
    })
    return { url, close, root }
  } catch (e) {
    await close()
    throw e
  }
}
