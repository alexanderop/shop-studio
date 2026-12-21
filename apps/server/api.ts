import { Worker } from 'node:worker_threads'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import type { Plugin } from 'vite'

type Response = { status: number; result: string }
export function invoke(
  root: string,
  data: string,
  request: { method: string; path: string; body: unknown },
) {
  return new Promise<Response>((resolve, reject) => {
    const worker = new Worker(new URL('./api-worker.ts', import.meta.url), {
      workerData: { root, data, request },
      resourceLimits: { maxOldGenerationSizeMb: 96 },
      stdout: true,
      stderr: true,
    })
    worker.stdout.resume()
    worker.stderr.resume()
    const timer = setTimeout(() => {
      reject(Error('API timed out'))
      void worker.terminate()
    }, 6000)
    worker.once('message', (value) => {
      if (
        !Number.isInteger(value?.status) ||
        value.status < 200 ||
        value.status > 599 ||
        typeof value.result !== 'string'
      )
        reject(Error('Invalid API response'))
      else resolve(value)
      void worker.terminate()
    })
    worker.once('error', reject)
    worker.once('exit', () => {
      clearTimeout(timer)
      reject(Error('API stopped before responding'))
    })
  })
}
export function apiPlugin(root: string, data: string): Plugin {
  let active = 0
  return {
    name: 'studio-api',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        if (!req.url?.startsWith('/api/')) return next()
        const started = Date.now()
        const path = req.url.split('?')[0].slice(0, 160)
        res.once('finish', () =>
          console.log(
            'STUDIO_API ' +
              JSON.stringify({
                method: req.method,
                path,
                status: res.statusCode,
                ms: Date.now() - started,
              }),
          ),
        )
        res.setHeader('content-type', 'application/json')
        res.setHeader('cache-control', 'no-store')
        res.setHeader('x-content-type-options', 'nosniff')
        const fail = (status: number, error: string) => {
          res.statusCode = status
          res.end(JSON.stringify({ error }))
        }
        const host = req.headers.host
        if (
          !host?.match(/^127\.0\.0\.1:\d+$/) ||
          (req.headers.origin && req.headers.origin !== 'http://' + host) ||
          req.headers['sec-fetch-site'] === 'cross-site'
        )
          return fail(403, 'Invalid origin')
        if (!existsSync(join(root, 'api/index.ts'))) return fail(404, 'No local API')
        if (active >= 6) return fail(429, 'Too many concurrent requests')
        active++
        try {
          const method = req.method || 'GET'
          if (method !== 'GET' && !req.headers['content-type']?.startsWith('application/json'))
            return fail(415, 'Expected JSON')
          let raw = ''
          req.setEncoding('utf8')
          for await (const chunk of req) {
            raw += chunk
            if (raw.length > 64000) return fail(413, 'Request too large')
          }
          let body: unknown = null
          try {
            if (raw) body = JSON.parse(raw)
          } catch {
            return fail(400, 'Invalid JSON')
          }
          const reply = await invoke(root, data, { method, path: req.url, body })
          res.statusCode = reply.status
          res.end(reply.result)
        } catch (e) {
          fail(500, e instanceof Error ? e.message.slice(0, 250) : 'API failed')
        } finally {
          active--
        }
      })
    },
  }
}
