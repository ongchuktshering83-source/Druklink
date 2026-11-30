// Connects to PostgreSQL (Neon), creates the tables, and fills them with demo data when the database is empty.
import path from 'node:path'
import { sequelize, User, Job, Application, Message, Notification, Activity } from './models/index.js'
import { seed } from './seed-data.js'
import { hash } from './auth.js'

// only the session-signing secret is kept on disk (when SECRET isn't set); all app data lives in Postgres
export const DATA_DIR = process.env.DATA_DIR || path.resolve(import.meta.dirname, '../data')
export const DEMO_PASSWORD = 'Druk@2026', DEMO_PASSKEY = 'DL-7KQ4-M2XP-9RTA'

export async function connect() {
  await sequelize.authenticate()
  await sequelize.sync() // creates any missing tables; never drops data
  if (!(await User.count())) { await fillDemo(); console.log('Database was empty: loaded the demo data') }
}

async function fillDemo(transaction) {
  const d = seed(), o = { transaction }
  await User.bulkCreate(d.users.map(({ pw, ...u }) => ({ ...u, password: hash(DEMO_PASSWORD), passkey: u.passkey ? hash(DEMO_PASSKEY) : null })), o)
  await Job.bulkCreate(d.jobs, o)
  await Application.bulkCreate(d.apps, o)
  await Message.bulkCreate(d.msgs, o)
  await Notification.bulkCreate(d.notes, o)
  await Activity.bulkCreate(d.log, o)
}

// Profile > Reset demo data: empty every table and load the demo data again, all or nothing
export async function resetDemo() {
  await sequelize.transaction(async transaction => {
    await sequelize.query('TRUNCATE users, jobs, applications, messages, notifications, activity, chat_seen RESTART IDENTITY CASCADE', { transaction })
    await fillDemo(transaction)
  })
}
