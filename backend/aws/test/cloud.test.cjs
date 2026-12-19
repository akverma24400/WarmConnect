const test = require('node:test')
const assert = require('node:assert/strict')
const { DynamoDBClient, CreateTableCommand } = require('@aws-sdk/client-dynamodb')
const dynalite = require('dynalite')
const { createHandler } = require('../handler.cjs')

const listing = {
  category: 'Blankets',
  quantity: 8,
  pickup: 'Town Hall',
  shelter: 'asha-home',
  donor: 'faked',
  status: 'delivered',
}
const post = '/api/donations'
async function setup(t) {
  const db = dynalite({ createTableMs: 0 })
  await new Promise((done) => db.listen(0, '127.0.0.1', done))
  const conn = new DynamoDBClient({
    endpoint: 'http://127.0.0.1:' + db.address().port,
    region: 'ap-south-1',
    credentials: { accessKeyId: 'offline', secretAccessKey: 'offline' },
  })
  t.after(async () => {
    conn.destroy()
    await new Promise((done) => db.close(done))
  })
  await conn.send(
    new CreateTableCommand({
      TableName: 'test-drive',
      KeySchema: [
        { AttributeName: 'pk', KeyType: 'HASH' },
        { AttributeName: 'sk', KeyType: 'RANGE' },
      ],
      AttributeDefinitions: ['pk', 'sk'].map((AttributeName) => ({ AttributeName, AttributeType: 'S' })),
      ProvisionedThroughput: { ReadCapacityUnits: 10, WriteCapacityUnits: 10 },
    }),
  )
  let now = 1770000000000
  const run = createHandler(conn, 'test-drive', () => now)
  async function request(user, path = '/api/board', body = {}, token = 'access') {
    const r = await run({
      rawPath: path,
      headers: { 'content-type': 'application/json', 'x-profile': 'donor' },
      requestContext: {
        http: { method: path === '/api/board' ? 'GET' : 'POST' },
        authorizer: { jwt: { claims: { sub: user, token_use: token } } },
      },
      body: JSON.stringify(body),
    })
    return { status: r.statusCode, ...JSON.parse(r.body) }
  }
  async function api(user, path, body, expected = 200, token) {
    const res = await request(user, path, body, token)
    assert.equal(res.status, expected, JSON.stringify(res))
    return res
  }
  async function add() {
    const r = await api('donor', post, listing)
    assert.equal(r.donations[0].donor, r.me)
    assert.equal(r.donations[0].status, 'available')
    return post + '/' + r.donations[0].id + '/'
  }
  return { api, request, add, advance: (ms) => (now += ms) }
}

test('JWT identity only, forged profile rejected, validation enforced', async (t) => {
  const { api } = await setup(t)
  await api(undefined, undefined, {}, 401)
  await api('donor', undefined, {}, 401, 'id')
  for (const patch of [
    { shelter: 'bad' },
    { pickup: '' },
    { quantity: 0 },
    { urgent: 12 },
    { note: 'z'.repeat(241) },
  ]) {
    await api('donor', post, { ...listing, ...patch }, 400)
  }
  assert.deepEqual((await api('volunteer')).donations, [])
})
test('private bookmarks and handoff, confirmed receipt only once', async (t) => {
  const { api, add } = await setup(t)
  const p = await add()
  assert.equal((await api('second', p + 'save')).donations[0].saved, true)
  assert.equal((await api('donor')).donations[0].saved, false)
  await api('donor', p + 'reserve', {}, 403)
  const { code } = (await api('second', p + 'reserve')).donations[0]
  assert.match(code, /^\d{6}$/)
  for (const user of ['donor', 'stranger']) {
    const d = (await api(user)).donations[0]
    assert.equal(d.code, undefined)
    assert.equal(d.savedBy, undefined)
  }
  await api('donor', p + 'deliver', {}, 409)
  await api('donor', p + 'handoff', { code: '000000' }, 400)
  await api('stranger', p + 'handoff', { code }, 403)
  await api('donor', p + 'handoff', { code })
  assert.equal((await api('second')).donations[0].code, undefined)
  await api('second', p + 'deliver', {}, 403)
  assert.equal((await api('donor', p + 'deliver')).donations[0].status, 'delivered')
  await api('donor', p + 'deliver', {}, 409)
})
test('two simultaneous claims have just one winner and stale holds release', async (t) => {
  const { api, add, request, advance } = await setup(t)
  const p = await add()
  const results = await Promise.all(['A', 'B'].map((user) => request(user, p + 'reserve')))
  assert.deepEqual(results.map((x) => x.status).sort(), [200, 409])
  const code = results.find((x) => x.status === 200).donations[0].code
  await api('donor', p + 'remove', {}, 409)
  advance(900000)
  await api('donor', p + 'handoff', { code }, 409)
  assert.equal((await api('donor')).donations[0].status, 'available')
  await api('other', p + 'reserve')
  await api('stranger', p + 'release', {}, 403)
  await api('other', p + 'release')
  await api('other', p + 'remove', {}, 403)
  assert.deepEqual((await api('donor', p + 'remove')).donations, [])
})
test('five failed codes lock only the current reservation', async (t) => {
  const { api, add } = await setup(t)
  const p = await add()
  const { code } = (await api('other', p + 'reserve')).donations[0]
  for (let i = 0; i < 5; i++) await api('donor', p + 'handoff', { code: '000000' }, 400)
  await api('donor', p + 'handoff', { code }, 429)
  await api('other', p + 'release')
  const next = (await api('other', p + 'reserve')).donations[0].code
  await api('donor', p + 'handoff', { code: next })
})
