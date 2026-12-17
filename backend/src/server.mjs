import { createServer } from 'node:http'
import { existsSync, mkdirSync, readFileSync } from 'node:fs'
import { dirname, extname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { AppError, openDrive } from './drive.mjs'

const backend = fileURLToPath(new URL('../', import.meta.url))
const dist = resolve(backend, '../frontend/dist')
const types = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
}

async function readJson(request) {
  if (request.headers['content-type']?.split(';')[0] !== 'application/json') {
    throw new AppError(415, 'Use application/json.')
  }
  let input = ''
  request.setEncoding('utf8')
  for await (const chunk of request) {
    input += chunk
    if (input.length > 4096) throw new AppError(413, 'Request is too large.')
  }
  try {
    const data = JSON.parse(input)
    if (data && typeof data === 'object' && !Array.isArray(data)) return data
  } catch {
    /* All invalid payloads return the same message. */
  }
  throw new AppError(400, 'Send a valid JSON object.')
}

async function api(request, path, drive) {
  const person = request.headers['x-profile']
  if (request.method === 'GET' && path === '/api/board') return drive.run(person)
  if (request.method === 'POST') {
    const data = await readJson(request)
    if (path === '/api/donations') return drive.run(person, 'post', null, data)
    const match = path.match(
      /^\/api\/donations\/(\d{1,12})\/(save|unsave|reserve|release|handoff|deliver|remove)$/,
    )
    if (match) return drive.run(person, match[2], Number(match[1]), data)
  }
  throw new AppError(404, 'Unknown endpoint.')
}

export function createApp(drive) {
  return createServer(async (request, response) => {
    function json(status, data) {
      response.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' })
      response.end(JSON.stringify(data))
    }
    response.setHeader('Cache-Control', 'no-store')
    response.setHeader('X-Content-Type-Options', 'nosniff')
    try {
      const path = request.url.split('?')[0]
      if (path.startsWith('/api/')) return json(200, await api(request, path, drive))

      // Serve only compiled frontend files, never the database, sources or .env.
      const asset = path === '/' ? 'index.html' : path.slice(1)
      const type = types[extname(asset)]
      if (request.method !== 'GET' || !/^(assets\/)?[a-zA-Z0-9_-]+\.[a-z0-9]+$/.test(asset) || !type) {
        throw new AppError(404, 'Page not found.')
      }
      const file = resolve(dist, asset)
      if (!existsSync(file)) throw new AppError(404, 'Missing frontend file. Run npm run build.')
      const content = readFileSync(file)
      response.writeHead(200, { 'Content-Type': type })
      response.end(content)
    } catch (error) {
      if (error instanceof AppError) return json(error.status, { error: error.message })
      console.error(error)
      json(500, { error: 'Something went wrong. Please try again.' })
    }
  })
}

function integer(value, max, name) {
  const n = Number(value)
  if (!Number.isInteger(n) || n < 1 || n > max) throw new Error(name + ' must be between 1 and ' + max)
  return n
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const env = resolve(backend, '.env')
  if (existsSync(env)) process.loadEnvFile(env)
  const port = integer(process.env.PORT ?? 4000, 65535, 'PORT')
  const holdMinutes = integer(process.env.HOLD_MINUTES ?? 15, 1440, 'HOLD_MINUTES')
  const dbFile = process.env.DB_FILE || 'data/warmconnect.sqlite'
  const file = dbFile === ':memory:' ? dbFile : resolve(backend, dbFile)
  if (file !== ':memory:') mkdirSync(dirname(file), { recursive: true })
  const server = createApp(openDrive({ file, holdMinutes }))
  server.on('error', (error) => {
    console.error(
      error.code === 'EADDRINUSE'
        ? 'Port ' + port + ' is busy. Set PORT in backend/.env or close the other server.'
        : error.message,
    )
    process.exitCode = 1
  })
  server.listen(port, '127.0.0.1', () => console.log('WarmConnect is ready at http://127.0.0.1:' + port))
}
