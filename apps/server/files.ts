import { readdirSync, lstatSync, readFileSync, mkdirSync, writeFileSync, unlinkSync } from 'node:fs'
import { join, dirname } from 'node:path'
export function allowed(name: string) {
  return (
    name.length <= 240 &&
    name.split('/').every((part) => /^[a-zA-Z0-9_][a-zA-Z0-9_. -]*$/.test(part)) &&
    /\.(?:vue|ts|tsx|js|jsx|mjs|css|html|json|svg|md|txt)$/.test(name) &&
    !/(^|\/)(?:node_modules|dist|package\.json|tsconfig.*\.json|[^/]*\.config\..*|[^/]*\.pem)(?:\/|$)/i.test(
      name,
    )
  )
}
export function sources(root: string, worktree = false) {
  const files = new Map<string, Buffer>()
  let total = 0
  function visit(rel: string) {
    for (const part of readdirSync(join(root, rel))) {
      const name = rel ? rel + '/' + part : part
      if (worktree && name === 'vite.config.ts') continue
      const path = join(root, name)
      const stat = lstatSync(path)
      if (stat.isDirectory() && !part.startsWith('.') && part !== 'node_modules' && name.length < 240) {
        visit(name)
        continue
      }
      if (
        !stat.isFile() ||
        stat.nlink !== 1 ||
        !allowed(name) ||
        stat.size > 256000 ||
        files.size >= 250 ||
        (total += stat.size) > 750000
      )
        throw Error('Unsupported or oversized source: ' + name)
      const bytes = readFileSync(path)
      if (bytes.includes(0) || !Buffer.from(bytes.toString()).equals(bytes))
        throw Error('Expected UTF-8 text: ' + name)
      files.set(name, bytes)
    }
  }
  visit('')
  if (!files.has('index.html')) throw Error('The preview needs index.html.')
  return files
}
export function syncTree(target: string, files: Map<string, Buffer>, worktree = false) {
  const current = sources(target, worktree)
  for (const name of current.keys()) if (!files.has(name)) unlinkSync(join(target, name))
  for (const [name, bytes] of files) {
    if (current.get(name)?.equals(bytes)) continue
    mkdirSync(dirname(join(target, name)), { recursive: true })
    writeFileSync(join(target, name), bytes)
  }
}
