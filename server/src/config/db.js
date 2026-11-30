// One shared Sequelize connection to PostgreSQL (Neon in production).
// The connection string comes from DATABASE_URL, set in server/.env locally or in Render's environment settings.
import 'dotenv/config'
import pg from 'pg'
import { Sequelize } from 'sequelize'

// Postgres sends BIGINT columns (our millisecond timestamps) as strings; turn them back into numbers
pg.types.setTypeParser(20, v => (v === null ? null : Number(v)))

const url = process.env.DATABASE_URL
if (!url) {
  console.error('DATABASE_URL is not set. Copy server/.env.example to server/.env and paste your Neon connection string.')
  process.exit(1)
}

// Neon (and most cloud Postgres) require SSL. A local Postgres on localhost usually doesn't.
const local = /@(localhost|127\.0\.0\.1)[:/]/.test(url)

export const sequelize = new Sequelize(url, {
  dialect: 'postgres',
  dialectModule: pg,
  dialectOptions: local ? {} : { ssl: { require: true, rejectUnauthorized: false } },
  logging: false,
  pool: { max: 5, idle: 10000 },
})
