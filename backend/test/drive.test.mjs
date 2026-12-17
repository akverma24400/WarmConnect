import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { openDrive } from '../src/drive.mjs'
import { createApp } from '../src/server.mjs'

const example = { category: 'Jackets', quantity: 3, pickup: 'North gate', shelter: 'haven' }

async function setup(t) {
  let time = 1000
  const drive = openDrive({ now: () => time, holdMinutes: 1 })
  const server = createApp(drive)
  await new Promise((done) => server.listen(0, '127.0.0.1', done))
  t.after(async () => {
    await new Promise((done) => server.close(done))
    drive.close()
  })
  const url = 'http://127.0.0.1:' + server.address().port
  async function api(user, path = 'board', data = {}, status = 200) {
    const res = await fetch(url + '/api/' + path, {
      headers: { 'X-Profile': user, 'Content-Type': 'application/json' },
      ...(path !== 'board' && { method: 'POST', body: JSON.stringify(data) }),
    })
    const body = await res.json()
    assert.equal(res.status, status, body.error || path)
    return body.donations
  }
  return {
    api,
    url,
    advance: (ms) => {
      time += ms
    },
  }
}

test('post, reserve, check code, hand over and deliver only once', async (t) => {
  const { api } = await setup(t)
  const [donation] = await api('asha', 'donations', example)
  const path = 'donations/' + donation.id + '/'
  await api('asha', path + 'reserve', {}, 403)
  const [reserved] = await api('ravi', path + 'reserve')
  assert.match(reserved.code, /^\d{6}$/)
  assert.equal((await api('asha'))[0].code, undefined)
  assert.equal((await api('neha'))[0].code, undefined)
  await api('asha', path + 'remove', {}, 409)
  await api('neha', path + 'release', {}, 403)
  await api('neha', path + 'handoff', { code: reserved.code }, 403)
  await api('asha', path + 'deliver', {}, 409)
  await api('asha', path + 'handoff', { code: '000000' }, 400)
  const [moving] = await api('asha', path + 'handoff', { code: reserved.code })
  assert.equal(moving.status, 'transit')
  await api('ravi', path + 'deliver', {}, 403)
  const [done] = await api('asha', path + 'deliver')
  assert.equal(done.status, 'delivered')
  await api('asha', path + 'deliver', {}, 409)
  await api('neha', path + 'reserve', {}, 409)
})

test('concurrent claims have one winner, release and timeout free the item', async (t) => {
  const { api, url, advance } = await setup(t)
  const results = await Promise.all(
    ['ravi', 'asha'].map((person) =>
      fetch(url + '/api/donations/6/reserve', {
        method: 'POST',
        headers: { 'X-Profile': person, 'Content-Type': 'application/json' },
        body: '{}',
      }),
    ),
  )
  assert.deepEqual(results.map((r) => r.status).sort(), [200, 409])
  const [item] = await api('neha')
  await api(item.volunteer, 'donations/6/release')
  const [reserved] = await api('ravi', 'donations/6/reserve')
  advance(60000)
  await api('neha', 'donations/6/handoff', { code: reserved.code }, 409)
  assert.equal((await api('neha'))[0].status, 'available')
  assert.equal((await api('asha', 'donations/6/reserve'))[0].volunteer, 'asha')
})

test('save per profile and remove an available listing', async (t) => {
  const { api } = await setup(t)
  assert.equal((await api('asha', 'donations/6/save'))[0].saved, true)
  assert.equal((await api('ravi'))[0].saved, false)
  assert.equal((await api('asha', 'donations/6/unsave'))[0].saved, false)
  await api('asha', 'donations/6/remove', {}, 403)
  assert.equal((await api('neha', 'donations/6/remove')).length, 5)
})

test('reject bad fields and unknown profiles, keep source and settings private', async (t) => {
  const { api, url } = await setup(t)
  for (const patch of [
    { quantity: 0 },
    { quantity: 2.5 },
    { pickup: '  ' },
    { category: 'bad' },
    { shelter: 'missing' },
    { note: 'x'.repeat(241) },
  ]) {
    await api('ravi', 'donations', { ...example, ...patch }, 400)
  }
  await api('invalid', 'board', {}, 400)
  for (const path of ['/backend/.env', '/.env', '/src/server.mjs', '/assets/%2f..%2f.env']) {
    assert.equal((await fetch(url + path)).status, 404)
  }
})

test('database survives restart without adding duplicate sample items', (t) => {
  const folder = mkdtempSync(join(tmpdir(), 'warmconnect-'))
  t.after(() => rmSync(folder, { force: true, recursive: true }))
  const file = join(folder, 'test.sqlite')
  const first = openDrive({ file })
  const before = first.run('asha', 'post', null, example)
  first.close()
  const next = openDrive({ file })
  assert.deepEqual(next.run('asha').donations, before.donations)
  next.close()
})
