// Node.js 24 Lambda. API Gateway validates the Cognito access token before invocation.
// The local SQLite server stays independent. Only this file is bundled into Lambda.
const { randomInt, randomUUID, createHash } = require('node:crypto')
const {
  DynamoDBClient,
  PutItemCommand,
  DeleteItemCommand,
  GetItemCommand,
  QueryCommand,
} = require('@aws-sdk/client-dynamodb')

const categories = ['Blankets', 'Jackets', 'Winter kits']
const shelters = [
  { id: 'asha-home', name: 'Asha Night Shelter', area: 'Rajpur Road' },
  { id: 'haven', name: 'Haven House', area: 'Prem Nagar' },
  { id: 'sunrise', name: 'Sunrise Shelter', area: 'Clement Town' },
]
const holdMinutes = 15
class Problem extends Error {
  constructor(status, message) {
    super(message)
    this.status = status
  }
}

function requireThat(ok, status, message) {
  if (!ok) throw new Problem(status, message)
}

function identity(event) {
  const claims = event.requestContext?.authorizer?.jwt?.claims
  requireThat(
    claims?.token_use === 'access' && typeof claims.sub === 'string' && claims.sub.length > 0,
    401,
    'Please sign in again.',
  )
  // Never trust a caller-supplied X-Profile, donor or volunteer field.
  return createHash('sha256').update(claims.sub).digest('hex').slice(0, 32)
}

function parseBody(event) {
  requireThat(event.headers?.['content-type']?.split(';')[0] === 'application/json', 415, 'Send JSON.')
  const text = event.isBase64Encoded ? Buffer.from(event.body || '', 'base64').toString() : event.body || ''
  requireThat(Buffer.byteLength(text) < 4096, 413, 'Request too large.')
  let body
  try {
    body = JSON.parse(text)
  } catch {
    throw new Problem(400, 'Invalid JSON.')
  }
  requireThat(body && typeof body === 'object' && !Array.isArray(body), 400, 'Send a JSON object.')
  return body
}

function donation(body, person, now) {
  const { category, quantity, shelter, urgent = false, pickup, note = '' } = body
  requireThat(
    categories.includes(category) && shelters.some((s) => s.id === shelter),
    400,
    'Choose a category and a shelter.',
  )
  requireThat(
    Number.isInteger(quantity) && quantity >= 1 && quantity <= 100 && typeof urgent === 'boolean',
    400,
    'Choose 1 to 100 items and a valid priority.',
  )
  requireThat(
    typeof pickup === 'string' && pickup.trim().length >= 3 && pickup.trim().length <= 80,
    400,
    'Use 3 to 80 characters for the pickup location.',
  )
  requireThat(
    typeof note === 'string' && note.trim().length <= 240,
    400,
    'Pickup notes can have up to 240 characters.',
  )
  return {
    id: randomUUID(),
    created: now,
    category,
    quantity,
    shelter,
    urgent,
    pickup: pickup.trim(),
    note: note.trim(),
    status: 'available',
    donor: person,
    savedBy: [],
  }
}

function release(d) {
  d.status = 'available'
  delete d.volunteer
  delete d.expires
  delete d.code
  delete d.failures
}

// Expiry is checked on reads AND writes. DynamoDB TTL never deletes a donation.
function unpack(row, now) {
  const item = JSON.parse(row.record.S)
  if (item.status === 'reserved' && item.expires <= now) release(item)
  return item
}

function publicItem(item, person) {
  const { savedBy, code, failures, ...view } = item
  view.saved = savedBy.includes(person)
  if (item.status === 'reserved' && person === item.volunteer) view.code = code
  return view
}

const key = (id) => ({ pk: { S: 'DRIVE' }, sk: { S: id } })
const conflict = 'The pickup changed. Refresh and try again.'
function createHandler(client, table, clock = Date.now) {
  const send = (Cmd, input) => client.send(new Cmd({ TableName: table, ...input }))

  async function board(person) {
    const rows = []
    let cursor
    do {
      const result = await send(QueryCommand, {
        KeyConditionExpression: 'pk = :p',
        ExpressionAttributeValues: { ':p': { S: 'DRIVE' } },
        ExclusiveStartKey: cursor,
        ConsistentRead: true,
      })
      rows.push(...result.Items)
      cursor = result.LastEvaluatedKey
    } while (cursor)
    const serverTime = clock()
    const ids = new Set([person])
    const donations = rows
      .map((row) => {
        const d = unpack(row, serverTime)
        ids.add(d.donor)
        if (d.volunteer) ids.add(d.volunteer)
        return publicItem(d, person)
      })
      .sort((a, b) => b.created - a.created || a.id.localeCompare(b.id))
    const people = [...ids].map((id) => ({ id, name: 'Member ' + id.slice(0, 5).toUpperCase() }))
    return { me: person, people, shelters, categories, holdMinutes, serverTime, donations }
  }

  // Compare the version that was read. A second simultaneous reservation fails
  // with 409 instead of overwriting the volunteer who won the first write.
  async function write(item, version, remove = false) {
    const check = version
      ? {
          ConditionExpression: 'revision = :old',
          ExpressionAttributeValues: { ':old': { N: String(version) } },
        }
      : { ConditionExpression: 'attribute_not_exists(pk)' }
    if (remove) return send(DeleteItemCommand, { Key: key(item.id), ...check })
    const Item = {
      ...key(item.id),
      revision: { N: String(version + 1) },
      record: { S: JSON.stringify(item) },
    }
    return send(PutItemCommand, { Item, ...check })
  }

  async function change(person, id, action, body) {
    const { Item } = await send(GetItemCommand, { Key: key(id), ConsistentRead: true })
    requireThat(Item, 404, 'Donation not found.')
    const version = Number(Item.revision.N)
    const now = clock()
    const d = unpack(Item, now)
    const owner = d.donor === person
    const own = (ok) => requireThat(ok, 403, 'You cannot perform this action.')
    const status = (s) => requireThat(d.status === s, 409, conflict)
    switch (action) {
      case 'save':
        if (!d.savedBy.includes(person)) d.savedBy.push(person)
        break
      case 'unsave':
        d.savedBy = d.savedBy.filter((x) => x !== person)
        break
      case 'reserve':
        own(!owner)
        status('available')
        Object.assign(d, {
          status: 'reserved',
          volunteer: person,
          expires: now + holdMinutes * 60000,
          code: String(randomInt(100000, 1000000)),
          failures: 0,
        })
        break
      case 'release':
        status('reserved')
        own(person === d.volunteer)
        release(d)
        break
      case 'handoff':
        own(owner)
        status('reserved')
        requireThat(d.failures < 5, 429, 'Too many attempts. Release the pickup or wait for it to expire.')
        if (body.code !== d.code) {
          d.failures++
          await write(d, version)
          throw new Problem(400, 'Incorrect pickup code. Ask the volunteer for their six digits.')
        }
        d.status = 'transit'
        delete d.expires
        delete d.code
        delete d.failures
        break
      case 'deliver':
        own(owner)
        status('transit')
        d.status = 'delivered'
        break
      case 'remove':
        own(owner)
        status('available')
        return write(d, version, true)
      default:
        throw new Problem(404, 'Unknown action.')
    }
    await write(d, version)
  }

  return async function handle(event) {
    const response = (statusCode, body) => ({
      statusCode,
      headers: { 'content-type': 'application/json', 'cache-control': 'no-store' },
      body: JSON.stringify(body),
    })
    try {
      const person = identity(event)
      const path = event.rawPath
      const method = event.requestContext.http.method
      if (method === 'POST') {
        const data = parseBody(event)
        if (path === '/api/donations') await write(donation(data, person, clock()), 0)
        else {
          const match = path.match(
            /^\/api\/donations\/([a-f0-9-]{36})\/(save|unsave|reserve|release|handoff|deliver|remove)$/,
          )
          requireThat(match, 404, 'Unknown action.')
          await change(person, match[1], match[2], data)
        }
      } else requireThat(method === 'GET' && path === '/api/board', 404, 'Unknown endpoint.')
      return response(200, await board(person))
    } catch (error) {
      if (error instanceof Problem) return response(error.status, { error: error.message })
      if (error.name === 'ConditionalCheckFailedException') return response(409, { error: conflict })
      // Log the error class only, never the request, token, verification code or record.
      console.error(JSON.stringify({ requestId: event.requestContext?.requestId, kind: error.name }))
      return response(500, { error: 'The board is unavailable. Refresh and try again.' })
    }
  }
}
exports.createHandler = createHandler
exports.handler = createHandler(new DynamoDBClient({ maxAttempts: 2 }), process.env.TABLE_NAME)
