import { apiPlugin } from './api.ts'
import { createServer } from 'vite'
import vue from '@vitejs/plugin-vue'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
const [root, cacheDir, data] = process.argv.slice(2)
const inspector = readFileSync(new URL('./inspector.js', import.meta.url), 'utf8')
const vite = await createServer({
  root,
  cacheDir,
  configFile: false,
  envFile: false,
  publicDir: false,
  css: { postcss: { plugins: [] } },
  plugins: [
    apiPlugin(root, data),
    vue(),
    {
      name: 'studio-picker',
      transformIndexHtml() {
        return [{ tag: 'script', children: inspector, injectTo: 'head-prepend' }]
      },
    },
  ],
  server: {
    host: '127.0.0.1',
    port: 5188,
    cors: false,
    headers: {
      'Content-Security-Policy':
        "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self' ws://127.0.0.1:*; object-src 'none'; frame-src 'none'; form-action 'none'; base-uri 'none'",
    },
    fs: {
      strict: true,
      deny: ['**/api/**', '**/*.sqlite*', '**/.env*', '**/.git/**'],
      allow: [root, resolve('node_modules'), cacheDir],
    },
  },
  logLevel: 'error',
})
await vite.listen()
console.log('STUDIO_READY ' + vite.resolvedUrls?.local[0])
process.stdin.resume()
process.stdin.once('end', () => process.exit())
