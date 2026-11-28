# DrukLink

Jobs, internships and freelance work across all twenty dzongkhags of Bhutan.
College students find work and chat with employers; companies, businesses and guests post jobs and hire.

- **Front end:** React 19 + Vite, Three.js (3D map of Bhutan), lucide icons
- **Back end:** Node.js + Express, JSON file storage, live updates with Server-Sent Events

## Run it

Needs Node.js 20.11 or newer.

```bash
npm install
npm run dev
```

Open http://localhost:5200. This starts two processes together:

| Process | Port | What it does |
|---|---|---|
| `server` (Node.js API) | 5300 | `/api/*`, stores data in `server/data/db.json` |
| `client` (Vite) | 5200 | the React app; forwards `/api` to the server |

The first time the server starts it creates the database with demo data.

### Production

```bash
npm run build   # builds the React app into client/dist
npm start       # one Node process serves the site and the API on PORT (default 5300)
```

## Deploy on Render

The repo includes `render.yaml`, so Render can set everything up:

1. Push this repo to GitHub.
2. In Render, choose **New → Blueprint**, connect the repo and confirm. Render runs `npm ci && npm run build`, then `npm start`.
3. Open the `.onrender.com` address Render gives you.

Or set it up by hand as a **Web Service**: Runtime Node, Build Command `npm ci && npm run build`, Start Command `npm start`, Health Check Path `/api/health`, and environment variables `NODE_VERSION=22` and `SECRET` (any long random text).

**About saved data:** Render's free plan has no permanent disk, so the database resets to the demo data after each deploy or restart (free services also sleep after about 15 minutes idle). That's fine for showing the project. To keep real sign-ups, use a paid plan with a disk (see the commented lines in `render.yaml`) or move `server/src/db.js` to a hosted database.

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

Profile → **Reset demo data** puts everything back. Set `ALLOW_RESET=false` to turn that off on a real server.

All names, registration numbers and payments are made up. Payment is simulated: no money moves.

## Project layout

```
client/            React app (Vite)
  src/pages/       Landing, Auth, Portal, Seeker, Provider, Profile, Plans, Shared (Inbox, Help)
  src/store.jsx    talks to the API, keeps the data this person may see, live updates
  src/scene.js     3D map (border: Natural Earth, public domain; terrain is stylised)
  src/agent.js     Charo, the built-in assistant (rule-based, no API key)
server/
  src/index.js     Express routes
  src/auth.js      scrypt password/passkey hashing, signed HttpOnly session cookie
  src/db.js        JSON file database (writes atomically)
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
| `PORT` | 5300 | server port in production |
| `DATA_DIR` | `server/data` | where `db.json` and the session secret are kept |
| `SECRET` | generated once | signs session cookies; set it on a real server |
| `ALLOW_RESET` | `true` | `false` disables Reset demo data |

## Limits

- The JSON file database suits a class project or small pilot. For more users, move `server/src/db.js` to MySQL or Postgres.
- Photos are stored inside the database as text; large volumes need file storage.
- Payments are simulated; connect a real gateway in the `/subscribe` route.
