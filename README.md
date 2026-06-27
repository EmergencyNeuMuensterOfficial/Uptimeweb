# Status Page

A self-hosted Better Stack / Better Uptime style status page.
Next.js + Firebase (Firestore via Admin SDK) + Vercel Cron.

## Features
- Add any number of monitors (URL + HTTP method + expected status code(s))
- Background checker hits each URL and marks it **up** / **down**
- Configurable expected status code (e.g. `200`, or `200,301` for multiple)
- Maintenance windows: schedule a start/end time, optionally scoped to specific
  monitors — affected monitors show **maintenance** instead of down during that window
- Public status page with live uptime %, color history bar (like Better Stack),
  and an overall "all systems operational" banner
- Discord webhook alerts whenever a monitor's status changes (up → down, down → up,
  or into/out of maintenance) — set a default webhook for all monitors, or give an
  individual monitor its own webhook to override it
- Simple password-protected `/admin` page to manage everything, no extra auth setup needed

## 1. Firebase setup
1. Create a Firebase project at https://console.firebase.google.com
2. Enable **Firestore Database** (production mode is fine — we never touch it from the browser)
3. Go to Project Settings → Service Accounts → **Generate new private key**, download the JSON
4. From that JSON, copy `project_id`, `client_email`, and `private_key` into your env vars (see `.env.example`)

## 2. Configure environment variables
Copy `.env.example` to `.env.local` and fill in:
- `FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL`, `FIREBASE_PRIVATE_KEY`
- `ADMIN_TOKEN` — the password you'll type into `/admin`
- `CRON_SECRET` — only needed if using an external pinger (see below)

## 3. Run locally
```bash
npm install
npm run dev
```
Visit `http://localhost:3000` for the public page, `http://localhost:3000/admin` to add monitors.

## 4. Deploy to Vercel
1. Push this repo to GitHub and import it in Vercel
2. Add the same environment variables in Vercel → Project → Settings → Environment Variables
3. Deploy

`vercel.json` already defines a cron job hitting `/api/cron` every 5 minutes.
**Note:** Vercel's free Hobby plan limits cron jobs to once per day. If you're on
Hobby and want frequent checks, use a free external scheduler instead — e.g.
[cron-job.org](https://cron-job.org) hitting:
```
https://your-domain.vercel.app/api/cron?secret=YOUR_CRON_SECRET
```
every 1–5 minutes. This works on any plan and replaces (or supplements) the built-in Vercel cron.

## 5. Discord alerts (optional)
1. In your Discord server: Server Settings → Integrations → Webhooks → New Webhook → copy the URL
2. Set `DISCORD_WEBHOOK_URL` as an env var for a server-wide default, and/or paste a webhook URL
   into the "Discord webhook URL" field when adding a monitor in `/admin` to send that monitor's
   alerts to a different channel
3. Alerts only fire when a monitor's status actually *changes* (e.g. up → down), not on every check,
   so you won't get spammed every 5 minutes

## How "up/down/maintenance" is decided
- Each check fetches the monitor's URL with a 10s timeout
- If the returned status code matches `expectedStatus` → **up**, otherwise **down**
- If the current time falls inside an active maintenance window covering that monitor → **maintenance** (overrides down)
- The last 50 check results per monitor are stored and rendered as the history bar + uptime %

## Migrating from Better Uptime
Just re-add each of your existing monitors (name + URL + expected status) in `/admin` —
there's nothing to import, Firestore starts empty and fills in as checks run.
