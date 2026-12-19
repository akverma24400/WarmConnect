// This archive already contains the compiled site. Publish only the browser files.
import { copyFileSync, mkdirSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { dirname, extname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = dirname(fileURLToPath(import.meta.url))
const output = join(root, 'dist')
const staticTypes = new Set(['.webp', '.svg', '.png', '.ico', '.jpg', '.jpeg', '.avif', '.woff2'])
const assetTypes = new Set([...staticTypes, '.css', '.js'])
const files = ['index.html', 'THIRD-PARTY.txt']
for (const file of readdirSync(root, {withFileTypes:true})) {
  if (file.isFile() && staticTypes.has(extname(file.name))) files.push(file.name)
}
for (const file of readdirSync(join(root, 'assets'), {withFileTypes:true})) {
  if (file.isFile() && assetTypes.has(extname(file.name))) files.push('assets/' + file.name)
}
const index = readFileSync(join(root, 'index.html'), 'utf8')
for (const [, file] of index.matchAll(/(?:src|href)="\/([^"]+)"/g)) {
  if (!files.includes(file)) throw new Error('Missing frontend file ' + file)
}
if (!files.some(file => file.endsWith('.js')) || !files.some(file => file.endsWith('.css')))
  throw new Error('Expected a compiled JavaScript bundle and stylesheet.')
for (const file of files) {
  const source = join(root, file)
  if (statSync(source).size === 0) throw new Error('Empty file ' + file)
  const target = join(output, file)
  mkdirSync(dirname(target), {recursive:true})
  copyFileSync(source, target)
}
console.log('WarmConnect prepared ' + files.length + ' static files in dist/.')
