// Run from the project folder after building the cloud frontend.
import { copyFileSync, existsSync } from 'node:fs'
const dest = new URL('../frontend/dist-cloud/', import.meta.url)
if (!existsSync(new URL('index.html', dest))) throw new Error('Run npm --prefix frontend run build:cloud first.')
for (const file of ['amplify.jsonc', 'build.mjs']) {
  copyFileSync(new URL(file, import.meta.url), new URL(file, dest))
}
console.log('Ready to ZIP the contents of frontend/dist-cloud/.')
