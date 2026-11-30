// One shared Sequelize connection to PostgreSQL (Neon in production).
// The connection string comes from DATABASE_URL, set in server/.env locally or in Render's environment settings.
import 'dotenv/config'
import pg from 'pg'
import { Sequelize } from 'sequelize'

// Postgres sends BIGINT columns (our millisecond timestamps) as strings; turn them back into numbers
pg.types.setTypeParser(20, v => (v === null ? null : Number(v)))

if (!process.env.DATABASE_URL) {
  console.error('DATABASE_URL is not set. Copy server/.env.example to server/.env and paste your Neon connection string.')
  process.exit(1)
}

// Neon (and most cloud Postgres) require SSL; a local Postgres on localhost usually doesn't.
// SSL is set below (with full certificate checks), so the sslmode in Neon's string is dropped to avoid pg's warning.
const url = new URL(process.env.DATABASE_URL)
const local = ['localhost', '127.0.0.1'].includes(url.hostname)
url.searchParams.delete('sslmode')

export const sequelize = new Sequelize(url.toString(), {
  dialect: 'postgres',
  dialectModule: pg,
  dialectOptions: local ? {} : { ssl: { rejectUnauthorized: true } },
  logging: false,
  pool: { max: 10, idle: 10000 }, // a page load runs ~7 queries at once
})
