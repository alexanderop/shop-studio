import { parentPort, workerData } from 'node:worker_threads'
import { DatabaseSync } from 'node:sqlite'
import { pathToFileURL } from 'node:url'
import { join } from 'node:path'

const { root, data, request } = workerData
const db = new DatabaseSync(join(data, 'app.sqlite'))
try {
  db.exec('PRAGMA foreign_keys=ON; PRAGMA busy_timeout=2000; BEGIN IMMEDIATE')
  const api = await import(pathToFileURL(join(root, 'api/index.ts')).href)
  const response = await api.handle(db, request)
  const result = JSON.stringify(response.body)
  if (
    !result ||
    result.length > 500000 ||
    !Number.isInteger(response.status) ||
    response.status < 200 ||
    response.status > 599
  )
    throw Error('Invalid API response')
  db.exec(response.status < 400 ? 'COMMIT' : 'ROLLBACK')
  parentPort?.postMessage({ status: response.status, result })
} finally {
  db.close()
}
