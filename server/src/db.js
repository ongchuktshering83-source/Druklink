// FILE: server/src/db.js
// PURPOSE: connects to PostgreSQL (Neon), creates the tables, and fills them with demo data when the database is empty.
// It also has the "Reset demo data" function used from the Profile page.

// Node's helper for building folder paths that work on Windows and Linux
import path from 'node:path'
// the database connection and the table definitions (from models/index.js)
import { sequelize, User, Job, Application, Message, Notification, Activity } from './models/index.js'
// seed() returns the sample users, jobs, applications, messages, etc. (in seed-data.js)
import { seed } from './seed-data.js'
// hash() turns a plain password into a scrambled code (from auth.js)
import { hash } from './auth.js'

// the only thing saved as a file is the cookie secret (when SECRET isn't set); everything else is in the database
// DATA_DIR = the folder for that file: from the DATA_DIR setting, or server/data next to this code
export const DATA_DIR = process.env.DATA_DIR || path.resolve(import.meta.dirname, '../data')
// the password every demo account uses, and the passkey of the demo guest that has a plan
export const DEMO_PASSWORD = 'Druk@2026', DEMO_PASSKEY = 'DL-7KQ4-M2XP-9RTA'

// Called once when the server starts (from index.js)
export async function connect() {
  // check we can log in to the database; stops with an error if we can't
  await sequelize.authenticate()
  // create any table that doesn't exist yet; tables and data that already exist are kept
  await sequelize.sync() // creates any missing tables; never drops data
  // if there are no users at all, it's a brand-new database: load the demo data and say so in the log
  if (!(await User.count())) { await fillDemo(); console.log('Database was empty: loaded the demo data') }
}

// Puts all the demo data in. `transaction` is optional: if given, everything is saved together, or nothing is (no half-finished saves).
async function fillDemo(transaction) {
  // d = the demo data; o = extra options given to every save (so they all belong to the same transaction)
  const d = seed(), o = { transaction }
  // save all users at once. For each user: remove the `pw` field and save a scrambled password instead,
  // and a scrambled passkey only for users that have one (empty for everyone else)
  await User.bulkCreate(d.users.map(({ pw, ...u }) => ({ ...u, password: hash(DEMO_PASSWORD), passkey: u.passkey ? hash(DEMO_PASSKEY) : null })), o)
  // then the rows that belong to users: jobs, applications, messages, notifications, activity
  // (users must be saved first, because these other tables point to them)
  await Job.bulkCreate(d.jobs, o)
  await Application.bulkCreate(d.apps, o)
  await Message.bulkCreate(d.msgs, o)
  await Notification.bulkCreate(d.notes, o)
  await Activity.bulkCreate(d.log, o)
}

// Profile > Reset demo data: empty every table and load the demo data again, all or nothing
export async function resetDemo() {
  // a transaction: if any step fails, the database is put back exactly as it was before
  await sequelize.transaction(async transaction => {
    // TRUNCATE quickly empties the tables; RESTART IDENTITY restarts automatic numbering; CASCADE also empties tables that point to these ones
    await sequelize.query('TRUNCATE users, jobs, applications, messages, notifications, activity, chat_seen RESTART IDENTITY CASCADE', { transaction })
    // put the demo data back in, as part of the same transaction
    await fillDemo(transaction)
  })
}
