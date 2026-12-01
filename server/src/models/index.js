// Database tables. Attribute names match what the React app uses (camelCase);
// `underscored: true` stores them as snake_case columns, e.g. providerId -> provider_id.
import { DataTypes } from 'sequelize'
import { sequelize } from '../config/db.js'

const { STRING, TEXT, INTEGER, BIGINT, BOOLEAN, DATEONLY, JSONB, ENUM } = DataTypes
const userRef = { model: 'users', key: 'id' }

export const User = sequelize.define('User', {
  id: { type: STRING(40), primaryKey: true },
  role: { type: ENUM('seeker', 'provider'), allowNull: false },
  kind: { type: STRING(20) }, // hiring accounts: company, business or guest
  name: { type: STRING(80), allowNull: false },
  email: { type: STRING(120), allowNull: false, unique: true, validate: { isEmail: true } },
  password: { type: STRING(200), allowNull: false }, // scrypt hash, never the password itself
  passkey: { type: STRING(200) }, // scrypt hash of a guest's plan passkey
  college: { type: STRING(120) },
  headline: { type: STRING(120), defaultValue: '' },
  location: { type: STRING(40), defaultValue: 'Thimphu' },
  about: { type: TEXT, defaultValue: '' },
  skills: { type: JSONB, defaultValue: [] },
  resumeName: { type: STRING(120), defaultValue: '' },
  saved: { type: JSONB, defaultValue: [] }, // saved job ids
  alerts: { type: STRING(10), defaultValue: 'Daily' },
  industry: { type: STRING(40), defaultValue: 'Technology' },
  teamSize: { type: STRING(60), defaultValue: '' },
  regNo: { type: STRING(20) }, // company registration or trade licence number
  tpn: { type: STRING(12) },
  plan: { type: JSONB }, // guest hiring plan: { id, name, price, per, paidWith, ref, at }
}, { tableName: 'users', underscored: true })

export const Job = sequelize.define('Job', {
  id: { type: STRING(40), primaryKey: true },
  title: { type: STRING(80), allowNull: false },
  company: { type: STRING(80), allowNull: false },
  // null for sample listings from companies that have no DrukLink account
  providerId: { type: STRING(40), references: userRef, onDelete: 'CASCADE' },
  location: { type: STRING(40), allowNull: false },
  type: { type: STRING(20), allowNull: false },
  salary: { type: STRING(40), allowNull: false },
  category: { type: STRING(20), allowNull: false },
  applyBy: { type: DATEONLY, allowNull: false },
  description: { type: TEXT, allowNull: false },
  requirements: { type: JSONB, defaultValue: [] },
  status: { type: STRING(10), defaultValue: 'Live' },
  views: { type: INTEGER, defaultValue: 0 },
}, { tableName: 'jobs', underscored: true })

export const Application = sequelize.define('Application', {
  id: { type: STRING(40), primaryKey: true },
  jobId: { type: STRING(40), allowNull: false, references: { model: 'jobs', key: 'id' }, onDelete: 'CASCADE' },
  seekerId: { type: STRING(40), allowNull: false, references: userRef, onDelete: 'CASCADE' },
  // a copy of the applicant's profile when they applied
  name: { type: STRING(80) }, email: { type: STRING(120) }, loc: { type: STRING(40) }, exp: { type: STRING(120) },
  skills: { type: JSONB, defaultValue: [] }, note: { type: TEXT, defaultValue: '' }, resume: { type: STRING(120), defaultValue: '' },
  status: { type: STRING(20), defaultValue: 'New' },
  at: { type: BIGINT },
}, { tableName: 'applications', underscored: true, indexes: [{ unique: true, fields: ['job_id', 'seeker_id'] }] })

export const Message = sequelize.define('Message', {
  id: { type: STRING(40), primaryKey: true },
  from: { type: STRING(40), allowNull: false, field: 'from_id', references: userRef, onDelete: 'CASCADE' },
  to: { type: STRING(120), allowNull: false, field: 'to_id' }, // a user id, or co:<company> for sample employers
  fromName: { type: STRING(80) }, toName: { type: STRING(80) },
  subject: { type: STRING(120), defaultValue: '' }, body: { type: TEXT, defaultValue: '' },
  img: { type: TEXT }, // photo as a data URL (shrunk in the browser first)
  jobId: { type: STRING(40) },
  date: { type: STRING(10) },
  ts: { type: BIGINT },
}, { tableName: 'messages', underscored: true, timestamps: false, indexes: [{ fields: ['from_id'] }, { fields: ['to_id'] }] })

export const Notification = sequelize.define('Notification', {
  id: { type: STRING(40), primaryKey: true },
  to: { type: STRING(40), allowNull: false, field: 'to_id', references: userRef, onDelete: 'CASCADE' },
  text: { type: STRING(200), allowNull: false },
  when: { type: STRING(30), defaultValue: 'Just now' },
  read: { type: BOOLEAN, defaultValue: false },
  href: { type: STRING(200) },
  chat: { type: STRING(40) }, // set for "new message" notes: who wrote
}, { tableName: 'notifications', underscored: true })

// what people do, for the activity charts: k = view | save | apply
export const Activity = sequelize.define('Activity', {
  id: { type: INTEGER, primaryKey: true, autoIncrement: true },
  u: { type: STRING(40), allowNull: false, field: 'user_id', references: userRef, onDelete: 'CASCADE' },
  k: { type: STRING(10), allowNull: false, field: 'kind' },
  job: { type: STRING(40), field: 'job_id' },
  at: { type: BIGINT, allowNull: false },
}, { tableName: 'activity', underscored: true, timestamps: false, indexes: [{ fields: ['user_id'] }] })

// the last time each person opened each chat (for unread badges)
export const ChatSeen = sequelize.define('ChatSeen', {
  userId: { type: STRING(40), primaryKey: true, references: userRef, onDelete: 'CASCADE' },
  otherId: { type: STRING(120), primaryKey: true },
  at: { type: BIGINT, allowNull: false },
}, { tableName: 'chat_seen', underscored: true, timestamps: false })

// "Forgot password" codes: one open 6-digit code per account, stored as a salted scrypt hash like passwords.
// A separate table (not columns on users) so sequelize.sync() can add it to databases that already exist.
export const ResetCode = sequelize.define('ResetCode', {
  userId: { type: STRING(40), primaryKey: true, references: userRef, onDelete: 'CASCADE' },
  codeHash: { type: STRING(200), allowNull: false },
  expiresAt: { type: BIGINT, allowNull: false },
  createdAt: { type: BIGINT, allowNull: false },
  tries: { type: INTEGER, defaultValue: 0 }, // wrong guesses; the code is thrown away after 5
}, { tableName: 'reset_codes', underscored: true, timestamps: false })

// relationships (the foreign keys above enforce them in Postgres; these let Sequelize know about them)
User.hasMany(Job, { foreignKey: 'providerId', constraints: false })
Job.hasMany(Application, { foreignKey: 'jobId', constraints: false })
User.hasMany(Application, { foreignKey: 'seekerId', constraints: false })

export { sequelize }
