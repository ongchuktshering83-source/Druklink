// FILE: server/src/config/db.js
// PURPOSE: connects our server to the database (PostgreSQL, stored online on Neon). Made once and shared.
// Every other server file uses this one connection (`sequelize`) instead of making its own.
// The database address comes from DATABASE_URL, set in server/.env on your computer or in Render's settings.

// Reads the server/.env file and makes its lines (like DATABASE_URL=...) available as process.env settings
import 'dotenv/config'
// `pg` is the tool that actually talks to the PostgreSQL database over the internet
import pg from 'pg'
// Sequelize lets us use tables like JavaScript objects (for example User.findAll()) instead of writing database commands (SQL) by hand
import { Sequelize } from 'sequelize'

// The database sends very big whole numbers (BIGINT, we use them for times) back as text; turn them back into numbers
// 20 is the database's own code number for the BIGINT type
pg.types.setTypeParser(20, v => (v === null ? null : Number(v)))

// Stop early with a clear message if the database address is missing (otherwise the error later is confusing)
if (!process.env.DATABASE_URL) {
  // console.error prints a red message in the terminal (or Render's logs)
  console.error('DATABASE_URL is not set. Copy server/.env.example to server/.env and paste your Neon connection string.')
  // exit code 1 means 'stopped because something went wrong'
  process.exit(1)
}

// Neon needs an encrypted (scrambled) connection, called SSL, so nobody can read the data on the way. A database on your own computer doesn't.
// We switch SSL on ourselves below, so we remove the 'sslmode' part from Neon's address to avoid a warning
// Turn the address text into a URL object so we can read and change its parts
const url = new URL(process.env.DATABASE_URL)
// true when the database is on this same computer (then no encryption is needed)
const local = ['localhost', '127.0.0.1'].includes(url.hostname)
// remove '?sslmode=require' from the address
url.searchParams.delete('sslmode')

// Make the connection. `export` lets other files use it with: import { sequelize } from './config/db.js'
export const sequelize = new Sequelize(url.toString(), {
  // which kind of database we use
  dialect: 'postgres',
  // use the pg tool we loaded above
  dialectModule: pg,
  // for Neon: encrypt the connection and check it really is Neon's server (so nobody can pretend to be the database)
  dialectOptions: local ? {} : { ssl: { rejectUnauthorized: true } },
  // don't print every database command in the terminal
  logging: false,
  // keep up to 10 connections open and reuse them (faster); close ones not used for 10 seconds
  pool: { max: 10, idle: 10000 }, // a page load runs ~7 queries at once
})
