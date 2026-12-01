# DrukLink

Jobs, internships and freelance work across all twenty dzongkhags of Bhutan.
College students find work and chat with employers; companies, businesses and guests post jobs and hire.

- **Front end:** React 19 + Vite, Three.js (3D map of Bhutan), lucide icons
- **Back end:** Node.js + Express, Sequelize on PostgreSQL ([Neon](https://neon.tech)), live updates with Server-Sent Events

## Run it

Needs Node.js 20.11 or newer and a PostgreSQL database (a free Neon project works).

1. Copy `server/.env.example` to `server/.env` and paste your Neon connection string as `DATABASE_URL`
   (Neon dashboard → your project → **Connect** → copy the connection string).
2. Install and start:

```bash
npm install
npm run dev
```

Open http://localhost:5200. This starts two processes together:

| Process | Port | What it does |
|---|---|---|
| `server` (Node.js API) | 5300 | `/api/*`, reads and writes the Postgres database |
| `client` (Vite) | 5200 | the React app; forwards `/api` to the server |

On start the server creates any missing tables (`sequelize.sync()`), and loads the demo data if the database is empty.

### Production

```bash
npm run build   # builds the React app into client/dist
npm start       # one Node process serves the site and the API on PORT (default 5300)
```

## Deploy on Render

The repo includes `render.yaml`, so Render can set everything up:

1. Push this repo to GitHub.
2. In Render, choose **New → Blueprint**, connect the repo. When Render asks for **`DATABASE_URL`**, paste the Neon connection string, then confirm. Render runs `npm ci && npm run build`, then `npm start`.
3. Open the `.onrender.com` address Render gives you.

Or set it up by hand as a **Web Service**: Runtime Node, Build Command `npm ci && npm run build`, Start Command `npm start`, Health Check Path `/api/health`, and environment variables `NODE_VERSION=22`, `DATABASE_URL` (Neon connection string), `SECRET` (any long random text), and for password reset emails `GMAIL_RELAY_URL` and `GMAIL_RELAY_SECRET` (see [Forgot password](#forgot-password)).

**About saved data:** everything is stored in Neon, so sign-ups, jobs and chats survive deploys and restarts, even on Render's free plan. Free Render services sleep after about 15 minutes idle, so the first visit after a break takes up to a minute.

## Forgot password

Log in → **Forgot password?** → enter the email → type the **6-digit code** from the email → choose a new password.

- The code expires in 10 minutes, works once, and is thrown away after 5 wrong tries.
- It's stored as a salted scrypt hash (table `reset_codes`), like passwords.
- The answer is the same whether or not the email has an account, and each account gets at most one email a minute.

Emails are sent from your own Gmail through a small **Google Apps Script relay** ([`server/gmail-relay.gs`](server/gmail-relay.gs)).
The server calls it over HTTPS, which works on Render's free plan (Render blocks normal SMTP email). A normal Gmail account can send about 100 emails a day.

1. Go to [script.google.com](https://script.google.com) → **New project**, name it `DrukLink relay`, and replace the code with `server/gmail-relay.gs`. Save.
2. **Project Settings** (gear) → **Script Properties** → add `RELAY_SECRET` with the same value as `GMAIL_RELAY_SECRET` in `server/.env`.
3. Back in the editor, pick `testSend` → **Run** → allow the permissions. You get a test email.
4. **Deploy → New deployment** → type **Web app**, *Execute as* **Me**, *Who has access* **Anyone** → **Deploy** → copy the URL ending in `/exec`.
5. Put it in `server/.env` as `GMAIL_RELAY_URL`. On Render, add `GMAIL_RELAY_URL` and `GMAIL_RELAY_SECRET` under your service → **Environment**.

Changed the script later? **Deploy → Manage deployments → edit → Version: New version**, so the same URL runs the new code.
Without the relay set up, the server prints the code in its console (or in Render's **Logs**) instead of emailing it.

## Demo accounts

Every demo account uses the password **`Druk@2026`**.

| Account | Email | Notes |
|---|---|---|
| Job seeker | `tenzin@email.bt` | College of Science and Technology; has an application and a chat |
| Job seeker | `ugyen@gmail.com` | Royal Thimphu College |
| Company | `hr@thimphutech.bt` | Thimphu Tech Hub, reg. no. C20190123, TPN TTH10234 |
| Business | `owner@parovalleycafe.bt` | Paro Valley Cafe, trade licence 1012345 |
| Guest (no plan) | `dechen.guest@gmail.com` | Can browse only |
| Guest (Pro plan) | `kinley.pro@gmail.com` | Also needs passkey `DL-7KQ4-M2XP-9RTA` |
| Sample applicants | `karma@email.bt`, `pema@email.bt`, `sonam@email.bt`, `jigme@email.bt` | Job seekers who applied to Thimphu Tech Hub |

Profile → **Reset demo data** puts everything back. Set `ALLOW_RESET=false` to turn that off on a real server.

All names, registration numbers and payments are made up. Payment is simulated: no money moves.

## Database

| Table | Holds | Foreign keys |
|---|---|---|
| `users` | job seekers and hiring accounts (password and passkey stored as scrypt hashes) | |
| `jobs` | job posts | `provider_id` → users |
| `applications` | applications and their stage | `job_id` → jobs, `seeker_id` → users |
| `messages` | chat messages and photos | `from_id` → users |
| `notifications` | the bell list | `to_id` → users |
| `activity` | job views, saves and applies (for the charts) | `user_id` → users |
| `chat_seen` | when each person last opened each chat | `user_id` → users |
| `reset_codes` | open "forgot password" codes (hashed code, expiry, wrong tries) | `user_id` → users |

All foreign keys use `ON DELETE CASCADE`, so deleting a job also deletes its applications.

## Project layout

```
client/            React app (Vite)
  src/pages/       Landing, Auth, Portal, Seeker, Provider, Profile, Plans, Shared (Inbox, Help)
  src/store.jsx    talks to the API, keeps the data this person may see, live updates
  src/scene.js     3D map (border: Natural Earth, public domain; terrain is stylised)
server/
  src/index.js     Express routes
  src/config/db.js Sequelize connection (DATABASE_URL, SSL for Neon)
  src/models/      tables: users, jobs, applications, messages, notifications, activity, chat_seen
  src/db.js        connect, create tables, load or reset demo data
  src/auth.js      scrypt password/passkey hashing, signed HttpOnly session cookie
  src/seed-data.js demo jobs, people and messages
shared/            used by both: colleges, plans, dzongkhags, chat rules
```

## Features

- **Sign-up:** job seekers pick their college (Royal University of Bhutan colleges, other public institutes, private colleges). Hiring accounts choose Company (registration no.), Business (trade licence) or Guest. All sign-ups confirm the password.
- **Guests and plans:** guests can browse; posting jobs, moving applicants and messaging need a plan (Starter, Pro, Pro yearly). Subscribing gives a one-time passkey, needed at every login after that. The server enforces this, not just the UI.
- **Chat (Inbox):** seekers can message an employer once they apply; employers can message their applicants. Unread badges, search, day dividers, photo messages (shrunk in the browser), live delivery.
- **Contact sections** on job details, the job list, applications, the employer's job cards and the applicant panel.
- **Seekers:** swipe Discover deck, search and filters, saved jobs, application tracking, activity chart, profile with résumé.
- **Employers:** post jobs in three steps, manage and close jobs, drag applicants through stages.

## API

All routes are under `/api`. Logged-in requests use the `dl` cookie (HttpOnly, SameSite=Lax).

| Method | Path | |
|---|---|---|
| POST | `/auth/signup`, `/auth/login`, `/auth/logout` | login answers `{ need: "passkey" }` when a passkey is required |
| GET | `/state` | everything the current person may see (never password hashes) |
| GET | `/events` | Server-Sent Events: `change` whenever data changes |
| PATCH | `/me` | update profile |
| POST | `/me/saved/:jobId`, `/jobs/:id/view` | save a job, record a view |
| POST, PATCH, DELETE | `/jobs`, `/jobs/:id` | employers' jobs |
| POST, DELETE, PATCH | `/apps`, `/apps/:id` | apply, withdraw, move stage |
| POST | `/messages`, `/seen`, `/notes/read` | chat and notifications |
| POST | `/subscribe` | guest picks a plan, returns the passkey once |
| POST | `/reset` | restore demo data |

## Settings (environment variables)

| Name | Default | |
|---|---|---|
| `DATABASE_URL` | (required) | PostgreSQL connection string, e.g. from Neon |
| `PORT` | 5300 | server port in production |
| `DATA_DIR` | `server/data` | where the session secret is kept when `SECRET` isn't set |
| `SECRET` | generated once | signs session cookies; set it on a real server |
| `ALLOW_RESET` | `true` | `false` disables Reset demo data |

## Limits

- Photos are stored inside the database as text; large volumes need file storage (e.g. Cloudinary or S3).
- Payments are simulated; connect a real gateway in the `/subscribe` route.
