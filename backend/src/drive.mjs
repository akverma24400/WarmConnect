import { randomInt } from 'node:crypto'
import { DatabaseSync } from 'node:sqlite'

// These are fictional demo profiles. The browser chooses a profile per tab.
export const people = [
  { id: 'ravi', name: 'Ravi Singh' },
  { id: 'neha', name: 'Neha Sharma' },
  { id: 'asha', name: 'Asha Rao' },
]
export const shelters = [
  { id: 'asha-home', name: 'Asha Night Shelter', area: 'Rajpur Road' },
  { id: 'haven', name: 'Haven House', area: 'Prem Nagar' },
  { id: 'sunrise', name: 'Sunrise Shelter', area: 'Clement Town' },
]
const categories = ['Blankets', 'Jackets', 'Winter kits']
const samples = [
  [
    'Blankets',
    8,
    'Community Hall, Rajpur Road',
    'asha-home',
    'Eight folded wool blankets in two bags. Meet at the main entrance.',
    1,
  ],
  [
    'Jackets',
    5,
    'Clock Tower, Paltan Bazaar',
    'haven',
    'Clean adult jackets in assorted sizes. Ask for the collection desk.',
    0,
  ],
  [
    'Winter kits',
    12,
    'Student Centre, Clement Town',
    'sunrise',
    'Each kit contains a woollen cap, a scarf and a pair of gloves.',
    1,
  ],
  [
    'Jackets',
    4,
    'Library Gate, Dalanwala',
    'asha-home',
    'Four children’s jackets. Collect the sealed box at reception.',
    0,
  ],
  [
    'Blankets',
    10,
    'Community Park, Ballupur',
    'haven',
    'Two cartons of fleece blankets. A car would be helpful.',
    1,
  ],
  [
    'Winter kits',
    6,
    'Market Square, Patel Nagar',
    'sunrise',
    'Six sets of caps, gloves and scarves. Meet by the bookshop.',
    0,
  ],
]

export class AppError extends Error {
  constructor(status, message) {
    super(message)
    this.status = status
  }
}

function clean(value, min, max, field) {
  if (typeof value !== 'string' || value.trim().length < min || value.trim().length > max) {
    throw new AppError(400, field + ' must be ' + min + '–' + max + ' characters.')
  }
  return value.trim()
}

export function openDrive({ file = ':memory:', holdMinutes = 15, now = Date.now } = {}) {
  const db = new DatabaseSync(file)
  db.exec(`
    CREATE TABLE IF NOT EXISTS donations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      category TEXT NOT NULL,
      quantity INTEGER NOT NULL CHECK(quantity BETWEEN 1 AND 100),
      pickup TEXT NOT NULL,
      shelter TEXT NOT NULL,
      note TEXT NOT NULL,
      urgent INTEGER NOT NULL,
      donor TEXT NOT NULL,
      status TEXT DEFAULT 'available' CHECK(status IN ('available','reserved','transit','delivered')),
      volunteer TEXT, code TEXT, expires INTEGER
    );
    CREATE TABLE IF NOT EXISTS saved (
      person TEXT NOT NULL,
      donation INTEGER NOT NULL REFERENCES donations(id) ON DELETE CASCADE,
      PRIMARY KEY(person, donation)
    );
  `)
  const insert = db.prepare(`INSERT INTO donations
    (category, quantity, pickup, shelter, note, urgent, donor) VALUES (?,?,?,?,?,?,?)`)

  // A removed last donation must not cause the sample drive to reappear.
  if (db.prepare('PRAGMA user_version').get().user_version === 0) {
    db.exec('BEGIN')
    for (const sample of [...samples].reverse()) insert.run(...sample, 'neha')
    db.exec('PRAGMA user_version = 1; COMMIT')
  }

  const clearHold = "UPDATE donations SET status='available', volunteer=NULL, code=NULL, expires=NULL"
  function board(person, time) {
    const donations = db
      .prepare(
        `
      SELECT d.*, EXISTS(SELECT 1 FROM saved WHERE person=? AND donation=d.id) AS saved
      FROM donations d ORDER BY d.id DESC
    `,
      )
      .all(person)
    for (const item of donations) {
      item.urgent = Boolean(item.urgent)
      item.saved = Boolean(item.saved)
      if (person !== item.volunteer) delete item.code
    }
    return { people, shelters, categories, donations, holdMinutes, serverTime: time }
  }

  function post(person, body) {
    const { category, quantity, shelter, urgent = false } = body
    if (!categories.includes(category) || !shelters.some((s) => s.id === shelter)) {
      throw new AppError(400, 'Choose a category and a shelter from the list.')
    }
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > 100 || typeof urgent !== 'boolean') {
      throw new AppError(400, 'Use a whole quantity between 1 and 100 and a valid priority.')
    }
    insert.run(
      category,
      quantity,
      clean(body.pickup, 3, 80, 'Pickup location'),
      shelter,
      clean(body.note ?? '', 0, 240, 'Note'),
      Number(urgent),
      person,
    )
  }

  function change(person, id, action, body, time) {
    const item = db.prepare('SELECT * FROM donations WHERE id=?').get(id)
    if (!item) throw new AppError(404, 'This donation has been removed.')
    const owns = item.donor === person
    const requireUser = (allowed) => {
      if (!allowed) throw new AppError(403, 'This action is unavailable for your profile.')
    }
    const requireStatus = (expected) => {
      if (item.status !== expected)
        throw new AppError(409, 'The pickup status has changed. Check the board and try again.')
    }
    switch (action) {
      case 'save':
        db.prepare('INSERT OR IGNORE INTO saved VALUES (?,?)').run(person, id)
        break
      case 'unsave':
        db.prepare('DELETE FROM saved WHERE person=? AND donation=?').run(person, id)
        break
      case 'reserve':
        requireUser(!owns)
        requireStatus('available')
        db.prepare("UPDATE donations SET status='reserved', volunteer=?, code=?, expires=? WHERE id=?").run(
          person,
          String(randomInt(100000, 1000000)),
          time + holdMinutes * 60000,
          id,
        )
        break
      case 'release':
        requireStatus('reserved')
        requireUser(item.volunteer === person)
        db.prepare(clearHold + ' WHERE id=?').run(id)
        break
      case 'handoff':
        requireUser(owns)
        requireStatus('reserved')
        if (typeof body.code !== 'string' || body.code !== item.code) {
          throw new AppError(400, 'Incorrect pickup code. Ask the volunteer for their six digits.')
        }
        db.prepare("UPDATE donations SET status='transit', code=NULL, expires=NULL WHERE id=?").run(id)
        break
      case 'deliver':
        requireUser(owns)
        requireStatus('transit')
        db.prepare("UPDATE donations SET status='delivered' WHERE id=?").run(id)
        break
      case 'remove':
        requireUser(owns)
        requireStatus('available')
        db.prepare('DELETE FROM donations WHERE id=?').run(id)
        break
      default:
        throw new AppError(404, 'Unknown donation action.')
    }
  }

  // Expiry, status checks and updates share a write lock so two volunteers
  // cannot both reserve a donation. Each request returns the latest board.
  function run(person, action = 'board', id, body = {}) {
    if (!people.some((p) => p.id === person)) throw new AppError(400, 'Choose a demo profile.')
    db.exec('BEGIN IMMEDIATE')
    try {
      const time = now()
      db.prepare(clearHold + " WHERE status='reserved' AND expires<=?").run(time)
      if (action === 'post') post(person, body)
      else if (action !== 'board') change(person, id, action, body, time)
      const data = board(person, time)
      db.exec('COMMIT')
      return data
    } catch (error) {
      db.exec('ROLLBACK')
      throw error
    }
  }
  return { run, close: () => db.close() }
}
