// WarmConnect local launcher for Node 22+.
// Only the compiled frontend is served. Never log a URL that can contain an OAuth code.
import { createServer } from 'node:http'
import { readFileSync, readdirSync } from 'node:fs'
import { extname } from 'node:path'
import { parseEnv } from 'node:util'

const base = new URL('./frontend/dist-cloud/', import.meta.url)
const settings = parseEnv(readFileSync(new URL('./frontend/.env.cloud', import.meta.url), 'utf8'))
const hosts = [settings.VITE_API_URL, settings.VITE_AUTH_URL]
if (!hosts.every(host => /^https:\/\/[a-z0-9.-]+$/.test(host))) {
  throw new Error('Check the public URLs in frontend/.env.cloud.')
}
const mime = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css',
  '.js': 'text/javascript',
  '.woff2': 'font/woff2',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
  '.txt': 'text/plain; charset=utf-8',
}
const files = new Map()
for (const prefix of ['', 'assets/']) {
  for (const file of readdirSync(new URL(prefix, base), { withFileTypes: true })) {
    const type = mime[extname(file.name)]
    if (!file.isFile() || !type || !/^[a-zA-Z0-9._-]+$/.test(file.name)) continue
    const name = prefix + file.name
    files.set('/' + name, { type, body: readFileSync(new URL(name, base)) })
  }
}
if (!files.has('/index.html')) throw new Error('Please extract the complete ZIP before starting WarmConnect.')
files.set('/', files.get('/index.html'))
const server = createServer((req, res) => {
  res.setHeader('Cache-Control', 'no-store')
  res.setHeader('Referrer-Policy', 'no-referrer')
  res.setHeader('X-Content-Type-Options', 'nosniff')
  res.setHeader('X-Frame-Options', 'DENY')
  res.setHeader('Content-Security-Policy', [
    "default-src 'self'", "base-uri 'none'", "form-action 'none'", "frame-ancestors 'none'",
    "object-src 'none'", "img-src 'self' data:", "style-src 'self' 'unsafe-inline'",
    'connect-src ' + hosts.join(' '),
  ].join('; '))
  if (req.headers.host !== 'localhost:5173')
    return res.writeHead(403).end('Use http://localhost:5173/ in your browser.')
  if (!['GET', 'HEAD'].includes(req.method)) return res.writeHead(405).end()
  const file = files.get(req.url.split('?')[0])
  if (!file) return res.writeHead(404).end()
  res.writeHead(200, { 'Content-Type': file.type, 'Content-Length': file.body.length })
  res.end(req.method === 'GET' ? file.body : undefined)
})
server.on('error', (error) => {
  console.error(error.code === 'EADDRINUSE'
    ? 'Port 5173 is busy. Stop the other local preview first, then run node start.mjs again.'
    : 'WarmConnect could not start. ' + error.code)
  process.exitCode = 1
})
server.listen(5173, '127.0.0.1', () => {
  console.log('WarmConnect  |  Open http://localhost:5173/ on this computer.')
  console.log('This frontend connects to your live AWS development stack. Press Ctrl+C to stop.')
})
