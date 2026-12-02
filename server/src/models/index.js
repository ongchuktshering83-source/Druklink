// FILE: server/src/models/index.js
// PURPOSE: describes every database table: which columns it has and what kind of data goes in each.
// Column names here are written likeThis (camelCase), the same as in the React app;
// `underscored: true` saves them in the database like_this instead, e.g. providerId becomes provider_id.

// DataTypes = the list of column types Sequelize knows
import { DataTypes } from 'sequelize'
// the shared database connection
import { sequelize } from '../config/db.js'

// take out the types we use, so we can write STRING instead of DataTypes.STRING
// STRING(n) = short text up to n letters, TEXT = long text, INTEGER/BIGINT = whole numbers (BIGINT for very big ones like times),
// BOOLEAN = true or false, DATEONLY = a date with no time, JSONB = a list or group of values, ENUM = one word from a fixed list
const { STRING, TEXT, INTEGER, BIGINT, BOOLEAN, DATEONLY, JSONB, ENUM } = DataTypes
// shortcut meaning 'this column holds an id from the users table' (a link to another table, called a foreign key)
const userRef = { model: 'users', key: 'id' }

// ---------- users: job seekers and hiring accounts ----------
export const User = sequelize.define('User', {
  // the person's unique id, e.g. "u1"; primaryKey = the main id, no two rows can have the same one
  id: { type: STRING(40), primaryKey: true },
  // "seeker" (looking for work) or "provider" (hiring); allowNull: false = it must always have a value
  role: { type: ENUM('seeker', 'provider'), allowNull: false },
  kind: { type: STRING(20) }, // hiring accounts: company, business or guest
  // person's or company's name
  name: { type: STRING(80), allowNull: false },
  // login email: required, no two accounts may share it (unique), and it must look like an email
  email: { type: STRING(120), allowNull: false, unique: true, validate: { isEmail: true } },
  password: { type: STRING(200), allowNull: false }, // scrypt hash, never the password itself
  passkey: { type: STRING(200) }, // scrypt hash of a guest's plan passkey
  // job seekers: their college
  college: { type: STRING(120) },
  // short line under the name, e.g. "UI Designer · 3 yrs experience"; defaultValue = the value used when none is given
  headline: { type: STRING(120), defaultValue: '' },
  // dzongkhag (district) they're in
  location: { type: STRING(40), defaultValue: 'Thimphu' },
  // longer "about me" text
  about: { type: TEXT, defaultValue: '' },
  // list of skills, e.g. ["Figma", "React"]
  skills: { type: JSONB, defaultValue: [] },
  // file name of their uploaded CV
  resumeName: { type: STRING(120), defaultValue: '' },
  saved: { type: JSONB, defaultValue: [] }, // saved job ids
  // how often they want job alert emails
  alerts: { type: STRING(10), defaultValue: 'Daily' },
  // hiring accounts: their industry and team size
  industry: { type: STRING(40), defaultValue: 'Technology' },
  teamSize: { type: STRING(60), defaultValue: '' },
  regNo: { type: STRING(20) }, // company registration or trade licence number
  // Taxpayer Number (optional)
  tpn: { type: STRING(12) },
  plan: { type: JSONB }, // guest hiring plan: { id, name, price, per, paidWith, ref, at }
// tableName = the table's real name in the database; underscored = save column names like resume_name
}, { tableName: 'users', underscored: true })

// ---------- jobs: job posts ----------
export const Job = sequelize.define('Job', {
  // job id, e.g. "j1"
  id: { type: STRING(40), primaryKey: true },
  // job title and company name
  title: { type: STRING(80), allowNull: false },
  company: { type: STRING(80), allowNull: false },
  // null for sample listings from companies that have no DrukLink account
  // which hiring account posted it; onDelete CASCADE = if that user is deleted, their jobs are deleted too
  providerId: { type: STRING(40), references: userRef, onDelete: 'CASCADE' },
  // where the job is, e.g. "Paro" or "Remote"
  location: { type: STRING(40), allowNull: false },
  // Full-time, Part-time, Contract, Freelance...
  type: { type: STRING(20), allowNull: false },
  // pay as text, e.g. "Nu 45–60k"
  salary: { type: STRING(40), allowNull: false },
  // Design, Engineering, Tourism...
  category: { type: STRING(20), allowNull: false },
  // last date to apply
  applyBy: { type: DATEONLY, allowNull: false },
  // full job description
  description: { type: TEXT, allowNull: false },
  // list of requirements (bullet points)
  requirements: { type: JSONB, defaultValue: [] },
  // "Live" (open) or "Closed"
  status: { type: STRING(10), defaultValue: 'Live' },
  // how many times the job was viewed
  views: { type: INTEGER, defaultValue: 0 },
}, { tableName: 'jobs', underscored: true })

// ---------- applications: a job seeker applying to a job ----------
export const Application = sequelize.define('Application', {
  // application id, e.g. "a1"
  id: { type: STRING(40), primaryKey: true },
  // which job (an id from the jobs table); if the job is deleted, its applications are deleted too
  jobId: { type: STRING(40), allowNull: false, references: { model: 'jobs', key: 'id' }, onDelete: 'CASCADE' },
  // which job seeker applied
  seekerId: { type: STRING(40), allowNull: false, references: userRef, onDelete: 'CASCADE' },
  // a copy of the applicant's profile when they applied
  name: { type: STRING(80) }, email: { type: STRING(120) }, loc: { type: STRING(40) }, exp: { type: STRING(120) },
  // their skills, their cover note to the employer, and their CV file name
  skills: { type: JSONB, defaultValue: [] }, note: { type: TEXT, defaultValue: '' }, resume: { type: STRING(120), defaultValue: '' },
  // stage in hiring: New, Shortlisted, Interview, ...
  status: { type: STRING(20), defaultValue: 'New' },
  // when they applied (as milliseconds since 1 January 1970, the usual way computers store times)
  at: { type: BIGINT },
// this rule stops the same person applying to the same job twice
}, { tableName: 'applications', underscored: true, indexes: [{ unique: true, fields: ['job_id', 'seeker_id'] }] })

// ---------- messages: chat messages ----------
export const Message = sequelize.define('Message', {
  // message id
  id: { type: STRING(40), primaryKey: true },
  // who sent it (stored in the column from_id)
  from: { type: STRING(40), allowNull: false, field: 'from_id', references: userRef, onDelete: 'CASCADE' },
  to: { type: STRING(120), allowNull: false, field: 'to_id' }, // a user id, or co:<company> for sample employers
  // names of sender and receiver (saved so the chat list can show them quickly)
  fromName: { type: STRING(80) }, toName: { type: STRING(80) },
  // optional subject, and the message text
  subject: { type: STRING(120), defaultValue: '' }, body: { type: TEXT, defaultValue: '' },
  img: { type: TEXT }, // photo as a data URL (shrunk in the browser first)
  // the job this chat is about (optional)
  jobId: { type: STRING(40) },
  // date as text (YYYY-MM-DD), and exact time in milliseconds (for sorting)
  date: { type: STRING(10) },
  ts: { type: BIGINT },
// timestamps: false = don't add automatic 'created'/'updated' time columns; indexes make finding messages by sender/receiver fast
}, { tableName: 'messages', underscored: true, timestamps: false, indexes: [{ fields: ['from_id'] }, { fields: ['to_id'] }] })

// ---------- notifications: the bell list ----------
export const Notification = sequelize.define('Notification', {
  // notification id
  id: { type: STRING(40), primaryKey: true },
  // who it's for
  to: { type: STRING(40), allowNull: false, field: 'to_id', references: userRef, onDelete: 'CASCADE' },
  // the message shown, e.g. "Pema Lhamo applied for Frontend Developer"
  text: { type: STRING(200), allowNull: false },
  // how long ago, as text
  when: { type: STRING(30), defaultValue: 'Just now' },
  // has the person seen it yet?
  read: { type: BOOLEAN, defaultValue: false },
  // page to open when it's clicked
  href: { type: STRING(200) },
  chat: { type: STRING(40) }, // set for "new message" notes: who wrote
}, { tableName: 'notifications', underscored: true })

// what people do, for the activity charts: k = view | save | apply
export const Activity = sequelize.define('Activity', {
  // a number that goes up by itself for each new row (1, 2, 3...)
  id: { type: INTEGER, primaryKey: true, autoIncrement: true },
  // who did it (column user_id)
  u: { type: STRING(40), allowNull: false, field: 'user_id', references: userRef, onDelete: 'CASCADE' },
  // what they did: view, save or apply (column kind)
  k: { type: STRING(10), allowNull: false, field: 'kind' },
  // which job (column job_id)
  job: { type: STRING(40), field: 'job_id' },
  // when (milliseconds)
  at: { type: BIGINT, allowNull: false },
}, { tableName: 'activity', underscored: true, timestamps: false, indexes: [{ fields: ['user_id'] }] })

// the last time each person opened each chat (for unread badges)
export const ChatSeen = sequelize.define('ChatSeen', {
  // the person reading; together with otherId it forms the key (one row per person per chat)
  userId: { type: STRING(40), primaryKey: true, references: userRef, onDelete: 'CASCADE' },
  // the person (or company) on the other side of the chat
  otherId: { type: STRING(120), primaryKey: true },
  // when they last opened that chat; messages newer than this count as unread
  at: { type: BIGINT, allowNull: false },
}, { tableName: 'chat_seen', underscored: true, timestamps: false })

// 'Forgot password' codes: one open 6-digit code per account, saved scrambled (like passwords), never as plain digits.
// It's its own table (not extra columns on users) so it can be added to databases that already exist.
export const ResetCode = sequelize.define('ResetCode', {
  // whose code it is; because it's the main id, each account can only have one open code
  userId: { type: STRING(40), primaryKey: true, references: userRef, onDelete: 'CASCADE' },
  // the code, scrambled
  codeHash: { type: STRING(200), allowNull: false },
  // when the code stops working, and when it was made (milliseconds)
  expiresAt: { type: BIGINT, allowNull: false },
  createdAt: { type: BIGINT, allowNull: false },
  tries: { type: INTEGER, defaultValue: 0 }, // wrong guesses; the code is thrown away after 5
}, { tableName: 'reset_codes', underscored: true, timestamps: false })

// how the tables are linked (the database already enforces this; these lines tell Sequelize too)
// a user has many jobs; a job has many applications; a user (seeker) has many applications
// constraints: false = don't create the links a second time (they're already set on the columns)
User.hasMany(Job, { foreignKey: 'providerId', constraints: false })
Job.hasMany(Application, { foreignKey: 'jobId', constraints: false })
User.hasMany(Application, { foreignKey: 'seekerId', constraints: false })

// also share the connection, so other files can import models and connection from one place
export { sequelize }
