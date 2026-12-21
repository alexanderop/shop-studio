import { spawn } from 'node:child_process'
import { createInterface } from 'node:readline'
import { Effect, Schema as S } from 'effect'
import { decodeLayout, type Layout } from '../../packages/core/card.ts'
const Result = S.Struct({
  type: S.String,
  result: S.optionalKey(S.String),
  is_error: S.optionalKey(S.Boolean),
})
export function readResult(text: string) {
  const response: unknown = JSON.parse(text.replace(/^\s*```(?:json)?\s*/, '').replace(/\s*```\s*$/, ''))
  if (response && typeof response === 'object' && 'unsupported' in response)
    throw Error(String(response.unsupported).slice(0, 250))
  return decodeLayout(response)
}
export const edit = Effect.fn('Claude.edit')(function* (
  layout: Layout,
  request: string,
  product: string,
  cwd: string,
  signal: AbortSignal,
  progress: (msg: string) => void,
) {
  const prompt = `You edit the shared Vue ProductCard for a demo grocery store. No tools. Return ONLY the updated JSON object in exactly this shape, preserving unrelated settings: ${JSON.stringify({ ...layout, favorites: layout.favorites ?? true })}.
order is an array of unique fields from brand,volume,origin,name,price,age. Always keep name and price. Adjacent metadata fields render together. age displays only on products with catalog restriction, such as beer and wine, never on alcohol-free drinks. For alcohol warning requests include age with ageLabel a short prefix e.g. "Age restriction: " (no number or placeholder, the catalog supplies 16+ or 18+). Use only letters, digits, spaces, colon, period, plus, hyphen in label, max 32 chars. Colors must be #RRGGBB, sizes integers 10-24, gap 2-16. favorites is a boolean controlling all heart buttons, saved-item functionality and the Favorites tab. Set favorites to false to remove favorites, true to restore them. showDiscount controls original price. Scope is all matching cards. Selected example: ${product}. If impossible return {"unsupported":"short reason and available alternatives"}. User request: ${JSON.stringify(request)}`
  const child = yield* Effect.acquireRelease(
    Effect.sync(() =>
      spawn(
        'claude',
        [
          '-p',
          '--safe-mode',
          '--strict-mcp-config',
          '--tools',
          '',
          '--no-session-persistence',
          '--output-format',
          'stream-json',
          '--verbose',
        ],
        {
          cwd,
          detached: true,
          env: Object.fromEntries(
            Object.entries(process.env).filter(([k]) =>
              ['HOME', 'USER', 'PATH', 'LANG', 'TMPDIR', 'SHELL', 'TERM'].includes(k),
            ),
          ),
        },
      ),
    ),
    (c) =>
      Effect.sync(() => {
        if (c.pid && c.exitCode === null && c.signalCode === null)
          try {
            process.kill(-c.pid, 'SIGKILL')
          } catch {}
      }),
  )
  return yield* Effect.tryPromise({
    catch: (cause) => (cause instanceof Error ? cause : Error(String(cause))),
    try: () =>
      new Promise<Layout>((resolve, reject) => {
        let result = '',
          err = '',
          invalid = false
        const stop = () => reject(Error('Edit cancelled'))
        signal.addEventListener('abort', stop, { once: true })
        const timer = setTimeout(() => reject(Error('Claude timed out. No edit was applied.')), 120000)
        child.once('error', reject)
        child.stdin.on('error', () => {})
        child.stderr.on('data', (b) => (err = (err + String(b)).slice(-500)))
        createInterface({ input: child.stdout }).on('line', (line) => {
          try {
            const event = S.decodeUnknownSync(Result)(JSON.parse(line))
            if (event.type === 'system' && line.includes('"init"')) progress('Claude Code connected')
            if (event.type === 'result') {
              if (event.is_error) reject(Error(event.result || 'Claude failed'))
              else result = event.result || ''
            }
          } catch {
            invalid = true
          }
        })
        child.once('close', (code) => {
          clearTimeout(timer)
          signal.removeEventListener('abort', stop)
          try {
            if (code !== 0 || invalid || !result)
              throw Error(err || 'Incomplete Claude response. Check your CLI login.')
            const updated = readResult(result)
            resolve({ ...updated, favorites: updated.favorites ?? layout.favorites ?? true })
          } catch (e) {
            reject(e)
          }
        })
        if (signal.aborted) stop()
        child.stdin.end(prompt)
      }),
  })
})
