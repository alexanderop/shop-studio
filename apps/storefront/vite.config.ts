import { mkdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import type { Plugin } from 'vite'
import vue from '@vitejs/plugin-vue'
import { apiPlugin } from '../server/api.ts'
import { suggestChange } from '../server/suggest.ts'

const path = (to: string) => fileURLToPath(new URL(to, import.meta.url))
const data = path('../../.studio/data/shop')
mkdirSync(data, { recursive: true, mode: 0o700 })
// The API only answers on 127.0.0.1.
const redirect: Plugin = {
  name: 'one-address',
  configureServer(server) {
    server.middlewares.use((req, res, next) => {
      if (req.url !== '/' || !req.headers.host?.startsWith('localhost:')) return next()
      res
        .writeHead(302, { Location: 'http://' + req.headers.host.replace('localhost', '127.0.0.1') })
        .end()
    })
  },
}
export default {
  plugins: [
    redirect,
    vue(),
    apiPlugin(path('.'), data),
    suggestChange(process.env.STUDIO_PORT && 'http://127.0.0.1:' + process.env.STUDIO_PORT),
  ],
  server: { host: '127.0.0.1', port: 4178, strictPort: true },
}
