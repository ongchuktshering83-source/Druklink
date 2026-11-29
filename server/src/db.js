// A small JSON-file database. Everything is kept in memory and written to disk shortly after each change.
// Fine for a class project or a small pilot; swap these functions for MySQL/Postgres when it needs to grow.
import fs from 'node:fs'
import path from 'node:path'
import { seed } from './seed-data.js'
import { hash } from './auth.js'

export const DATA_DIR = process.env.DATA_DIR || path.resolve(import.meta.dirname, '../data')
const FILE = path.join(DATA_DIR, 'db.json')
export const DEMO_PASSWORD = 'Druk@2026', DEMO_PASSKEY = 'DL-7KQ4-M2XP-9RTA'

// fresh demo data with real password hashes
export function fresh() {
  const d = seed()
  d.users = d.users.map(u => ({ ...u, pw: hash(DEMO_PASSWORD), ...(u.passkey && { passkey: hash(DEMO_PASSKEY) }) }))
  return { ...d, seen: {}, centre: [], epoch: Date.now() }
}

let data
export function load() {
  fs.mkdirSync(DATA_DIR, { recursive: true })
  try { data = JSON.parse(fs.readFileSync(FILE, 'utf8')) } catch { data = fresh(); write(); console.log('Created a new database with demo data at ' + FILE) }
  data.seen ||= {}
  data.centre ||= [] // Independent Access sign-ups sent to the DrukLink centre
  return data
}
export const db = () => data
export function replace(d) { data = d; save() }

let timer
// write to a temp file, then rename, so a crash mid-write never leaves a half-written database
function write() { const tmp = FILE + '.tmp'; fs.writeFileSync(tmp, JSON.stringify(data)); fs.renameSync(tmp, FILE) }
export function save() { clearTimeout(timer); timer = setTimeout(() => { try { write() } catch (e) { console.error('Could not save the database:', e.message) } }, 50) }
export function flush() { clearTimeout(timer); write() }
