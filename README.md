# 🎬 FilmFlex: Movie Ticket Booking

FilmFlex is a full-stack movie ticket booking app (MongoDB, Express, React, Node.js). Users browse movies, pick a showtime, hold seats for 5 minutes, pay with Stripe Checkout (test mode), and get a confirmation they can print, share or cancel. Admins manage movies, theaters and showtimes and see dashboards built from real bookings.

Everything here runs on free tiers. Nothing needs a credit card.

---

## Contents

1. [Features](#features)
2. [How booking and payment work](#how-booking-and-payment-work)
3. [Setup](#setup)
4. [Environment variables](#environment-variables)
5. [Stripe: local testing](#stripe-local-testing)
6. [Running the tests](#running-the-tests)
7. [Docker](#docker)
8. [Continuous integration](#continuous-integration)
9. [API reference](#api-reference)
10. [Scaling beyond one server](#scaling-beyond-one-server)
11. [Project structure](#project-structure)
12. [Known limitations](#known-limitations)

---

## Features

**Customers**
- Register, log in, reset a forgotten password by email, change password (this logs out other sessions).
- Browse movies by genre, see theaters and showtimes by date.
- Live updates over Socket.IO, with no page reloads:
  - the seat map shows seats others are holding or have booked;
  - seat counts on showtime lists change as people book;
  - new or edited movies, theaters and shows appear by themselves;
  - shows that have started disappear from the listings.
- A realistic, always-current schedule: the server keeps 7 days of shows generated for every active theater, with matinee, evening and weekend prices, and rolls the schedule forward each day.
- Seats are held for **5 minutes**, all or nothing. If two people pick the same seat at once, exactly one gets it; the other sees which seats were taken.
- Promo codes from the Offers page, checked and applied on the server.
- Price = ticket price × seats + **5% convenience fee** − promo discount. The server computes every amount; the browser only displays it.
- Pay on Stripe's hosted Checkout page (test mode, cards only).
- Confirmation page with a QR code, print and share; booking history in the profile.
- Cancel a booking up to **2 hours before the show** for a full refund.
- Confirmation, cancellation and password-reset emails (free Ethereal test inbox by default, or Gmail).

**Admins**
- Import real now-playing and upcoming movies (posters, cast, trailers) from TMDB with one click, and refresh daily (optional, free API key).
- Manage movies, theaters and showtimes. Shows an admin creates are never touched by the automatic schedule. The server refuses changes that would break existing bookings, such as deleting a movie that has bookings, rescheduling a showtime with sold seats, or overlapping showtimes on one screen.
- Cancelling a showtime refunds every booking for it automatically.
- Dashboard and analytics that update live as bookings and cancellations happen, from confirmed bookings: revenue, tickets, occupancy, top movies, demographics (from optional dates of birth), daily, weekly and monthly trends.
- Site settings, feature toggles (for example, turning online booking off), notification settings.

**Not included:** SMS notifications, saved cards, ticket types (child, premium), loyalty points, and the guest checkout UI (all pages require login).

---

## How booking and payment work

```text
Select seats ──► lock (5 min hold) ──► Checkout page (server quote)
     ──► "Pay with Stripe": pending booking + Stripe Checkout session
     ──► customer pays on Stripe ──► Stripe calls our signed webhook
     ──► server verifies, books the seats atomically ──► confirmed
     ──► /booking/return page sees "confirmed" ──► /confirmation/FLX-XXXXXXXX
```

**Seat locks are atomic.** Seat state lives on the showtime document. One conditional MongoDB update locks, or books, all requested seats or none. Expired locks count as free, and a sweeper clears them every 30 seconds.

**Only the webhook confirms a booking.** The redirect back from Stripe proves nothing. `POST /api/payments/stripe/webhook` checks the `Stripe-Signature` header against `STRIPE_WEBHOOK_SECRET`. Before confirming, it also checks:
- the session is this booking's current session;
- the session is complete and paid;
- the amount matches the booking's total in paise;
- the currency is INR;
- the event is not live mode.

**Duplicate events are safe.** Stripe can deliver an event more than once. Each event id is stored once, so a repeat gets `200 {"duplicate": true}` and does nothing. A booking can also only be claimed by one payment, so two concurrent deliveries can't both confirm or refund.

**The 5-minute hold and the 30-minute Stripe minimum.** Stripe won't create a Checkout session that expires in less than 30 minutes. FilmFlex handles this as follows:
1. Clicking Pay renews the seat hold once, to a fresh 5 minutes.
2. The Stripe session is created with a 31-minute lifetime.
3. When the 5-minute hold ends, the server's sweeper closes the Stripe session early (Stripe's expire API), so it can't be paid any more.
4. If a payment completes in the last instant and someone else has taken a seat by the time the webhook arrives, the booking is cancelled and the payment refunded in full. If the seats are still free, the booking is confirmed.

**Refunds** go through Stripe in full: customer cancellations (2-hour rule), lost seats, cancelled showtimes, and payments that arrive for a booking the customer had already cancelled. Each refund request carries an idempotency key, so a retry never refunds twice. `refund.*` webhooks keep the refund status up to date.

**Test mode only.** The server refuses to start with `sk_live_`, `rk_live_` or `pk_live_` keys, and ignores live-mode events. There is no payment mock.

### Data consistency without transactions

FilmFlex does not use MongoDB multi-document transactions. They need a replica set, and the default setup is a single local `mongod` (a standalone server, where transactions are unavailable). Running a one-node replica set just for this would complicate setup for every contributor. Consistency comes from three rules instead:

1. **Each decision is one atomic, conditional write on one document.**
   - Locking or booking seats is a single `updateOne` on the showtime, which succeeds only if every requested seat is still free (or held by the same customer). It books all the seats or none.
   - Claiming a booking for a payment succeeds only if no payment has claimed it yet.
   - Confirming succeeds only if the booking is still pending.
   - Cancelling succeeds only once.
2. **Every later step is idempotent.**
   - Booking seats recognises seats already booked by the same booking, and does not count them twice.
   - Refunds carry a Stripe idempotency key (`refund-<booking>-<paymentIntent>`), so a repeated refund returns the first one.
   - Confirming twice sends one email.
3. **An unfinished run is finished by the next delivery.** A payment touches two documents (booking, then showtime, then booking), so a crash or a lost database connection can stop it in the middle.
   - If the handler fails with an error, it deletes the event's record, so Stripe's retry runs it again.
   - If the process dies, its record stays `processing`. After a 2-minute lease, the next delivery takes the record over.
   - Either way, the retry sees that this same payment already claimed the booking but did not finish. It resumes: it books the seats (or confirms they are already booked by this booking), confirms, or completes the refund.
   - Stripe retries failed webhooks for up to 3 days.

The tests simulate each of these interruptions (`backend/test/bookings.test.js`): a failure right after booking the seats, a run that died and left its record `processing`, and a refund that failed halfway.

**What a transaction would add.** No reader ever sees an in-between state, for example a showtime whose seats are booked while the booking still says pending. Here that state lasts until Stripe's retry, usually seconds. The seats are already taken by the right customer in that time, so nobody can double-book them. If you deploy on a replica set (MongoDB Atlas, including the free tier, always is one), you could wrap the confirmation in `session.withTransaction()`. The rules above would still be needed for Stripe's at-least-once delivery.

---

## Setup

You need **Node.js 20 or newer** (built and tested with Node 24) and **git**. Every service below has a free tier with no card.

### 1. Install

```bash
git clone https://github.com/nandanbhatkal03/flimflex.git
cd flimflex
npm install            # root helper scripts (concurrently)
npm run install-deps   # backend/ and frontend/
```

From the root, `npm run dev` starts the API and the web app together, `npm run check` runs lint, type checks, all unit and API tests and the production build. The steps below run each part separately.

### 2. Create the free accounts

| What | Where | Cost |
|---|---|---|
| MongoDB database | Either [MongoDB Community Server](https://www.mongodb.com/try/download/community) on your machine (Compass is its free GUI), or [MongoDB Atlas](https://www.mongodb.com/cloud/atlas/register) with a free **M0** cluster | Free, no card |
| Payments (test mode) | [Stripe](https://dashboard.stripe.com/register): sign up, stay in **Test mode** | Free, no card |
| Stripe CLI (local webhooks) | [GitHub releases](https://github.com/stripe/stripe-cli/releases/latest): download `stripe_<version>_windows_x86_64.zip` (or the build for your OS) and unzip `stripe.exe` | Free |
| Real movies (optional) | [TMDB](https://www.themoviedb.org/signup): sign up, then **Settings → API** and request a free developer key | Free, no card |
| Email (optional) | Nothing to sign up for: [Ethereal](https://ethereal.email) test inboxes are created automatically. For real delivery, use a Gmail account with an App Password. | Free |

### 3. Configure the backend

```bash
cd backend
cp .env.example .env      # on Windows: copy .env.example .env
```

Fill in `backend/.env` (each variable is described [below](#environment-variables)). At minimum, set:
- `MONGODB_URI`
- `JWT_SECRET`
- `ADMIN_EMAIL` and `ADMIN_PASSWORD`
- `STRIPE_SECRET_KEY` and `STRIPE_WEBHOOK_SECRET`

### 4. Seed the database

```bash
cd backend
npm run seed              # adds 24 movies, 6 theaters, 7 days of showtimes, 6 promos and the admin
```

`npm run seed` is safe to run again: it only adds what's missing. If a user with `ADMIN_EMAIL` already exists, it's promoted to admin. `npm run seed -- --reset` first deletes all movies, theaters, showtimes, **bookings** and promos (users are kept).

Showtimes are generated for the 7 days starting today. You don't need to re-run the seed later: the running server adds each new day by itself (see `AUTO_SCHEDULE_DAYS`).

To show real current releases instead of (or next to) the sample films, set `TMDB_API_KEY` and restart the server, or click **Import from TMDB** on the admin Movies page. Imported movies get shows straight away. Only automatic shows that nobody has booked are reshuffled to make room for them.

### 5. Run it (three terminals)

```bash
# Terminal 1: API on http://localhost:5000
cd backend
npm run dev

# Terminal 2: Stripe webhooks → API (see "Stripe: local testing")
stripe listen --events checkout.session.completed,checkout.session.expired,checkout.session.async_payment_succeeded,checkout.session.async_payment_failed,refund.created,refund.updated,refund.failed --forward-to localhost:5000/api/payments/stripe/webhook

# Terminal 3: React app on http://localhost:8080
cd frontend
npm run dev
```

Open http://localhost:8080 and register. To use the admin dashboard, open http://localhost:8080/admin and log in with `ADMIN_EMAIL` and `ADMIN_PASSWORD`.

Check http://localhost:5000/api/health. It should say `"db": "connected"` and `"stripe": "configured (test mode)"`. If a setting is missing, the server prints a warning at startup that names it.

### 6. Make a test payment

On Stripe's page, use the test card **4242 4242 4242 4242** with any future expiry date, any CVC and any name. For a card that asks for 3-D Secure, use `4000 0027 6000 3184`. Stripe's [testing docs](https://docs.stripe.com/testing) list more test cards.

After paying, you land on a "Confirming your payment" page, which moves to the confirmation within a few seconds, once the webhook arrives. If it stays there, Terminal 2 (`stripe listen`) isn't running or `STRIPE_WEBHOOK_SECRET` doesn't match.

---

## Environment variables

All of these go in `backend/.env`. The file is git-ignored; `backend/.env.example` lists them all. Never commit real keys.

| Variable | Required | What it is and where to get it (free) |
|---|---|---|
| `MONGODB_URI` | Yes | Local MongoDB: `mongodb://127.0.0.1:27017/flimflex` (the database is created on first use). Atlas: the connection string. In Atlas: **Database → Connect → Drivers**, copy the `mongodb+srv://...` string and put your database user's password in it. Add a database name before the `?`, e.g. `...mongodb.net/flimflex?retryWrites=true&w=majority`. Under **Network Access**, allow your IP (or `0.0.0.0/0` for development). |
| `JWT_SECRET` | Yes | At least 32 random characters, used to sign login tokens. Generate one with `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"`. Changing it logs everyone out. |
| `JWT_EXPIRES_IN` | No | Token lifetime. Default `7d`. |
| `COOKIE_SECURE` | No | Send the session cookies over HTTPS only. Default `true` in production, `false` otherwise; production refuses `false`. |
| `COOKIE_SAMESITE` | No | `lax` (default), `strict` or `none`. Keep `lax` when the frontend and API share a site (same domain, any port). Use `none` only if the frontend is on another site; it requires `COOKIE_SECURE=true`. |
| `ADMIN_EMAIL` | For seeding | Email of the admin account `npm run seed` creates or promotes. Users can never register as admins themselves. |
| `ADMIN_PASSWORD` | For seeding | At least 8 characters. Used only when the admin is first created. |
| `ADMIN_NAME` | No | Display name for the admin. Default `FilmFlex Admin`. |
| `STRIPE_SECRET_KEY` | For payments | Stripe dashboard in **Test mode** → **Developers → API keys** → **Secret key** (starts with `sk_test_`). Without it, checkout returns 503 and says why. |
| `STRIPE_WEBHOOK_SECRET` | For payments | Signing secret for the webhook (starts with `whsec_`). Locally it's printed by `stripe listen` (see below). For a deployed server, create an endpoint under **Developers → Webhooks** pointing to `https://<your-api>/api/payments/stripe/webhook` and copy its signing secret. Without it, payments are disabled, because nothing could confirm them. |
| `STRIPE_PUBLISHABLE_KEY` | No | Not used: the app redirects to Stripe's hosted page, so the browser needs no Stripe key. If present, it's only checked to make sure it isn't a live key. |
| `PORT` | No | API port. Default `5000`. |
| `NODE_ENV` | No | `development` (default) or `production`. |
| `LOG_LEVEL` | No | `info` (default), `debug`, `warn`, `error`, `fatal` or `silent`. Tests are silent unless you set it. |
| `LOG_FORMAT` | No | `json` prints JSON lines in development too. Production always prints JSON; development prints readable colored lines. |
| `FRONTEND_URL` | No | Where the React app runs. Default `http://localhost:8080`. Used for CORS and for Stripe's return links. Separate several origins with commas; the first one is used for return links. |
| `EMAIL_PROVIDER` | No | `ethereal` (default): free fake inbox. Nothing is delivered, and the server log prints a preview link for each email. `gmail`: real delivery via Gmail (see below). `smtp`: any SMTP server. `none`: no email (password-reset links are printed to the server log). |
| `EMAIL_USER` / `EMAIL_PASSWORD` | For gmail/smtp | For Gmail: your address and a 16-character **App Password**. Turn on 2-Step Verification, then visit [myaccount.google.com/apppasswords](https://myaccount.google.com/apppasswords). Your normal password won't work. |
| `EMAIL_HOST` / `EMAIL_PORT` | For smtp | SMTP server and port (default 587). |
| `EMAIL_FROM` | No | Sender shown on emails. Default `FilmFlex <no-reply@flimflex.local>`. |
| `RATE_LIMIT` | No | `false` turns off API rate limiting (on by default; always off in tests). |
| `SWEEP_INTERVAL_MS` | No | How often expired holds are cleaned up and their Stripe sessions closed, and show statuses (scheduled → ongoing → completed) are updated. Default `30000`. |
| `AUTO_SCHEDULE_DAYS` | No | Days of shows the server keeps generated ahead, today included. Default `7`. Checked at start-up and every hour. `0` turns the automatic schedule off (only admin-created shows). |
| `TMDB_API_KEY` | No | Imports real movies from [TMDB](https://www.themoviedb.org). Free: create an account, open **Settings → API**, request a developer key, and paste either the **API Key** or the **API Read Access Token**. Without it, the app uses the movies in the database. |
| `TMDB_REGION` | No | Country whose now-playing and upcoming lists are imported (ISO code). Default `IN`. |
| `TMDB_SYNC_HOURS` | No | How often the server re-imports from TMDB. Default `24`. `0` = only when an admin clicks **Import from TMDB**. Restarts don't re-import if the last import is more recent than this. |

The frontend reads one optional variable, `VITE_API_URL`, from `frontend/.env`. It defaults to `http://localhost:5000/api`. The Docker image builds with `/api` (same origin, through nginx).

---

## Stripe: local testing

Stripe can't reach `localhost`, so the Stripe CLI forwards test-mode events to your machine.

1. Get the CLI from the [releases page](https://github.com/stripe/stripe-cli/releases/latest). On Windows, unzip `stripe.exe` somewhere on your PATH, or run it from its folder as `.\stripe.exe`.
2. Log in once with `stripe login` (it opens the browser). Alternatively, set the environment variable `STRIPE_API_KEY` to your `sk_test_...` key for the session.
3. Start forwarding. Recent CLI versions require the `--events` list:
   ```bash
   stripe listen --events checkout.session.completed,checkout.session.expired,checkout.session.async_payment_succeeded,checkout.session.async_payment_failed,refund.created,refund.updated,refund.failed --forward-to localhost:5000/api/payments/stripe/webhook
   ```
4. It prints `Ready! Your webhook signing secret is whsec_...`. Copy that into `STRIPE_WEBHOOK_SECRET` and restart the backend. The secret stays the same across `stripe listen` runs on the same machine and account. To print it without forwarding, run `stripe listen --print-secret`.

Each forwarded event and our response (`200`, or `400` for a bad signature) appears in the CLI window. The backend logs one line per event with its outcome, e.g. `checkout.session.completed evt_... : confirmed`.

If you use the same Stripe account for other projects, `stripe listen` forwards their events too. FilmFlex ignores sessions it didn't create (no FilmFlex booking id) and never refunds them.

---

## Running the tests

```bash
cd backend
npm test
```

The tests start a throwaway MongoDB in memory (`mongodb-memory-server` downloads a MongoDB binary on first run, which takes a minute) and use an in-memory fake of the Stripe API. Webhook signatures are created and checked with the real Stripe library. No keys or network access are needed.

The tests cover:
- two users racing for the same seat, and 20 concurrent lockers;
- expired holds and the sweeper;
- the Stripe flow end to end:
  - the session amount comes from the server, in INR, cards only, with a 31-minute session and a 5-minute hold;
  - bad, missing or tampered signatures are rejected;
  - duplicate and concurrent events are processed once;
  - amount mismatches are refunded;
  - live-mode and foreign events are ignored;
  - the hold ending closes the Stripe session (with a retry when Stripe is unreachable);
  - a payment that arrives after the seats were taken is refunded;
  - a confirmation or refund interrupted halfway (an error, or a crashed process) is finished by the next delivery, with seats counted and refunds made once;
- cancel-pending, the 2-hour cancellation rule, and refund-failure updates;
- promo codes;
- pagination (headers, links, clamped limits, no repeats across pages), server-side search, and health returning 503 when the database is down;
- request ids (kept from a well-formed `X-Request-Id`, otherwise generated), 5xx errors logged with the request id returned to the caller, liveness and readiness probes;
- non-admins calling admin routes (401/403);
- admin catalog rules and dashboard revenue;
- the automatic schedule (every active screen filled once, admin shows untouched, booked shows kept on rebuild, statuses, pricing) and hiding started shows;
- real-time events over a real Socket.IO connection (catalog changes, seat counts, admin-only booking news that non-admins never receive);
- TMDB import against a fake TMDB (field mapping, re-imports keep admin choices, duplicates adopted, bad keys);
- API contracts: every route's success response is checked against its strict schema (a missing, renamed, mistyped or leaked field fails), error bodies share one shape, every route in `src/routes` has a contract, and the frontend's generated types are up to date.

Frontend checks (TypeScript strict mode; `any` is a lint error) and unit tests ([Vitest](https://vitest.dev), no server needed):

```bash
cd frontend
npm run typecheck && npm run lint && npm test && npm run build
```

The unit tests cover the API client (CSRF token handling, admin scope, expired sessions, pagination headers, error messages, all against a fake server), the booking rules (the 2-hour cancellation cutoff, the result of a Stripe checkout), the per-tab booking session, the price preview and page flattening.

**Browser end-to-end test** (`e2e/`, [Playwright](https://playwright.dev)). It drives your installed Chrome, headless, through the real app and Stripe's real test-mode Checkout page:
1. Register, log in, open a movie, pick a showtime and two seats.
2. Check the total (tickets + 5% fee), pay on Stripe with the test card `4242 4242 4242 4242`, and wait for the webhook to confirm.
3. Check the confirmation page, then cancel from the profile and wait for the full refund.

Meanwhile, a second customer's browser checks that the seats show as held, booked and freed again live. The test also fails on any JavaScript error. Start the backend (`RATE_LIMIT=false npm run dev`, because each run registers two users), the frontend and `stripe listen`, then:

```bash
cd e2e
npm install
npm test        # PW_CHANNEL=chromium uses Playwright's own browser (npx playwright install chromium)
npm run report  # the HTML report, with a trace and screenshot of any failure
```

Each of the 16 checks is a named step in the output. The test is local-only: it needs `stripe listen` and makes real test-mode payments, so CI does not run it.

It creates real test-mode payments and refunds in your Stripe sandbox, and two `e2e_`/`watch_` users in your database per run.

**Accessibility and mobile scan** (`e2e/tests/a11y.spec.ts`). It opens 22 pages as a guest, a customer and the admin, and runs [axe-core](https://github.com/dequelabs/axe-core) (WCAG 2.1 A and AA rules) on each, one test per page. A serious or critical violation fails the page; the inside of the embedded YouTube trailer player is YouTube's markup and is left out. It also fails a page that scrolls sideways on a 375 px phone screen or throws a JavaScript error. It needs the backend, the frontend and the admin account from `backend/.env`:

```bash
cd e2e
npm run a11y
```

---

## Docker

Free images only (`node:24-slim`, `nginxinc/nginx-unprivileged`, `mongo:7`). `docker-compose.yml` runs three containers:
- **mongo**: MongoDB with a named volume (`mongo-data`), so data survives restarts.
- **api**: the backend in production mode, as the non-root `node` user, with production dependencies only. It is not published on the host.
- **web**: nginx serving the built frontend on http://localhost:8080. It proxies `/api` and `/socket.io` to the API, so the browser sees one origin (session cookies stay `SameSite=Lax`, no CORS). It sends a Content-Security-Policy and the other security headers, caches hashed assets for a year and serves `index.html` for client-side routes.

```bash
cp backend/.env.example backend/.env     # set JWT_SECRET, ADMIN_EMAIL, ADMIN_PASSWORD, Stripe test keys
docker compose up -d --build --wait
docker compose run --rm api npm run seed
```

Compose replaces `MONGODB_URI`, `NODE_ENV` and `FRONTEND_URL` from `backend/.env`; everything else comes from that file. Production mode requires secure cookies, which browsers accept on `http://localhost`; anywhere else, put HTTPS in front of the web container. For payments, run `stripe listen --forward-to localhost:8080/api/payments/stripe/webhook`.

Each container has a health check (the API's is `/api/health/live`), and `--wait` returns once all of them are healthy. Logs are JSON lines: `docker compose logs -f api`.

## Continuous integration

`.github/workflows/ci.yml` runs on GitHub Actions on every push to `main` or `audit-fixes` and on pull requests. It is free for public repositories and needs no secrets.

| Job | What it runs |
|---|---|
| Backend | lint, all API tests (includes contracts and the generated-types check) |
| Frontend | lint, `tsc` strict type check, Vitest unit tests, production build |
| Docker | builds both images, starts the stack with Compose, seeds it, smoke-tests through nginx (SPA fallback, health probes, security headers, request ids, pagination headers, a Socket.IO handshake), then runs the Playwright accessibility scan of 22 pages against it |

The Docker job makes throwaway values (JWT secret, admin password) for its one run. Stripe is left unconfigured there, so the booking flow test with real Stripe Checkout runs only locally (see [Running the tests](#running-the-tests)). On failure, the job uploads the Playwright report and prints the container logs.

---

## API reference

Base URL `http://localhost:5000/api`.

**Contracts and types.** `backend/src/contracts` describes every response body as a zod schema, and `backend/src/validators` every request. The frontend's TypeScript types (`frontend/src/types/api.generated.ts`) are generated from both, so the two sides cannot drift apart. After changing a contract or a validator:

```bash
cd backend
npm run types   # regenerates frontend/src/types/api.generated.ts; commit it
```

`npm test` fails while the generated file is out of date, or when a response stops matching its contract.

**Pagination.** List endpoints take `page` (from 1) and `limit`, and return a plain JSON array. The paging metadata comes in headers, readable cross-origin:
- `X-Total-Count`, `X-Page`, `X-Per-Page` and `X-Total-Pages`;
- a `Link` header with `first`, `prev`, `next` and `last` URLs.

A `limit` above the maximum is reduced to it, so no request returns an unbounded list.

| List | Default `limit` | Maximum |
|---|---|---|
| `GET /movies` | 100 | 100 |
| `GET /theaters` | 100 | 100 |
| `GET /showtimes`, `GET /showtimes/date-range` | 100 | 500 |
| `GET /bookings` | 50 | 100 |

`GET /showtimes?grouped=true` is nested by theater, so it is bounded by day instead: the given `date`, or today. `GET /movies?search=` matches title or genre. `GET /showtimes?search=` matches movie title or theater name.

**Health.**
- `GET /health`: a summary for people and uptime monitors (database, Stripe and email status). `200` while MongoDB is connected, `503 {"status": "unavailable"}` while it is not.
- `GET /health/live`: liveness. Always `200` while the process serves requests; a container platform restarts the process when it stops answering.
- `GET /health/ready`: readiness. `200` when MongoDB is reachable, `503` otherwise, so a load balancer stops sending traffic to that instance until it recovers.

**Logs and request ids.** The API logs with [pino](https://getpino.io): one line per request (method, path, status, time) plus application events (payments, refunds, emails, schedule), each tagged with an `area`. Production prints JSON lines that any log collector can read; development prints readable lines. Cookies, CSRF tokens and passwords are never logged. Every response carries `X-Request-Id` (a caller's well-formed id is kept, otherwise one is generated), and every log line written during that request carries the same id. A `500` body includes `requestId`, so a user's error report leads straight to the log line. Health probes are not logged.

**Monitoring (free).** Point a free uptime monitor, such as UptimeRobot's free plan (no card) or a scheduled GitHub Actions workflow, at `https://<your-api>/api/health`. It alerts on `503` (database down) or no answer (process down).

**Sessions.** Login, register and admin login set an HttpOnly session cookie (`ff_user` for customers, `ff_admin` for admins); the token is never in a response body, so page scripts cannot read it. Send requests with credentials (`withCredentials: true` / `credentials: 'include'`). Requests that should use the admin session add the header `X-Auth-Scope: admin`, which lets one browser be logged in as a customer and an admin at once. `GET /users/session` returns the logged-in user; `POST /users/logout` clears the cookie of the request's scope.

**CSRF.** Unsafe requests (POST, PUT, PATCH, DELETE) that carry a session cookie must send `X-CSRF-Token`, matching the `ff_csrf` cookie (double submit). The token comes back in the login, register and session responses (`csrfToken`), and from `GET /csrf`. Without it the API answers `403`.

Request bodies and query strings may not contain keys that start with `$` or contain `.` (MongoDB operators); such requests get `400`.

| Area | Endpoints |
|---|---|
| Health | `GET /health` · `GET /health/live` · `GET /health/ready` |
| Users | `POST /users` (register) · `POST /users/login` · `POST /users/admin/login` · `GET /users/session` · `POST /users/logout` · `GET /csrf` · `GET/PUT /users/profile` · `PUT /users/profile/password` |
| Password reset | `POST /password/forgot` · `GET /password/validate/:token` · `POST /password/reset` |
| Movies | `GET /movies` · `GET /movies/genres` · `GET /movies/:id` · admin: `POST /movies`, `PUT/DELETE /movies/:id` |
| Theaters | `GET /theaters` · `GET /theaters/:id` · `GET /theaters/:id/showtimes` · admin: `POST`, `PUT/DELETE /theaters/:id` |
| Showtimes | `GET /showtimes` (`?movieId`, `theaterId`, `date`, `grouped`, `all`) · `GET /showtimes/available-dates` · `GET /showtimes/date-range` · `GET /showtimes/:id` · admin: `POST`, `PUT/DELETE /showtimes/:id` |
| Seats | `GET /showtimes/:id/seats` · `POST /showtimes/:id/lock-seats` · `POST /showtimes/:id/release-seats` · `POST /showtimes/:id/reserve-seats` |
| Bookings | `GET /bookings` (my paid bookings) · `POST /bookings/quote` · `POST /bookings/pending` · `GET /bookings/:id` · `PUT /bookings/:id/cancel-pending` · `PUT /bookings/:id/cancel` · `GET /bookings/confirmation/:code` |
| Payments | `POST /payments/checkout-session` (`{ bookingId }` → `{ url, sessionId, holdExpiresAt }`) · `POST /payments/stripe/webhook` (Stripe only; signed, raw body) |
| Home | `GET /home` · `/home/featured` · `/home/now-playing` · `/home/genres` · `/home/promos` |
| Admin dashboard | `GET /admin/dashboard/` + `stats`, `revenue`, `genres`, `theater-occupancy`, `top-movies`, `monthly-revenue`, `demographics`, `weekly-trends`, `daily-ticket-sales`, `movie-revenue`, `showtime-revenue`, `historical-revenue` |
| Catalog (admin) | `GET /admin/catalog/status` · `POST /admin/catalog/import-tmdb` · `POST /admin/catalog/rebuild-schedule` |
| Settings (admin) | `GET /settings` · `PUT /settings/general` · `/features` · `/notifications` · `/payment` · `POST /settings/reset` |

Errors are JSON: `{ "message": "...", ... }`. Status codes:
- `400`: invalid input;
- `401`: not logged in;
- `403`: not allowed, or a missing/wrong CSRF token;
- `404`: not found, or not yours;
- `409`: conflict, e.g. a seat is taken (the body lists `unavailableSeats`);
- `500`: a server fault. The body has `requestId`, which matches the `X-Request-Id` header and the server log;
- `503`: payments not configured, or (on `/health` and `/health/ready`) the database is unreachable.

**Socket.IO** (same origin as the API). Sockets only receive events; every change goes through the REST API.
- To everyone: `catalog_changed` `{ entity: movie|theater|showtime|promo, action, id? }` and `showtime_availability` `{ showtimeId, availableSeats, totalSeats }`.
- To a showtime's room (the client emits `join_showtime` / `leave_showtime` with `{ showtimeId }`): `seat_locked`, `seat_unlocked` and `seat_booked` with `{ showtimeId, seats }`.
- To admins only: `admin_stats_changed` `{ reason, showtimeId? }`. The server reads the `ff_admin` cookie at the handshake, so connect with `io(url, { withCredentials: true })` after an admin login (and reconnect after logging in or out).

---

## Scaling beyond one server

FilmFlex is built and deployed as **one API instance**. For this app that is enough: one Node process handles the traffic of a cinema chain's booking site, and MongoDB does the heavy lifting. The audit item "stateless backend, Redis, CDN" is **not applicable** to the single-instance setup. Here is what is already stateless and what would change with more instances.

Already safe with several instances:
- **Sessions** are signed cookies (JWT). No session is stored in server memory, so any instance can serve any request.
- **Seat locks, bookings and webhook processing** live in MongoDB, as single atomic updates and a leased event log. Two instances can never sell the same seat or confirm a payment twice.
- **Uploads**: there are none. Images are URLs.

What would need Redis (or similar) with more than one instance:
- **Socket.IO**: each instance only reaches the browsers connected to it. The free, MIT-licensed `@socket.io/redis-adapter` with a Redis server (self-hosted, free) shares events across instances. Sticky sessions are needed for the polling transport.
- **Rate limiting** counts requests per instance in memory. `rate-limit-redis` shares the counters.
- **Background jobs** run in every instance. The expiry sweeper and the show-status update are conditional updates, safe to repeat. The rolling schedule and the TMDB import are not: two instances filling the same day at once could create duplicate shows (there is no unique index on a screen's time slot). Run these jobs in one instance only, e.g. behind an env flag, or take a lock in MongoDB first.

CDN: the built frontend is static files with hashed names, already served with `Cache-Control: immutable` by nginx, so any CDN can cache it as is. Movie images come from TMDB, Wikimedia and similar hosts, which have their own CDNs. Free options include Cloudflare's free plan and GitHub Pages or Netlify's free tier for the static frontend.

---

## Project structure

```text
backend/
  server.js               starts the API, Socket.IO, the sweeper, the rolling schedule and the TMDB sync
  scripts/seed.js         sample data + admin from .env
  scripts/generate-api-types.js   frontend types from the contracts and validators (npm run types)
  seedData.js             the sample movies and theaters
  src/
    app.js                Express app (webhook route gets the raw body)
    config/               env loading and validation, MongoDB connection
    models/               User, Movie, Theater, Showtime (embedded seat map), Booking, Promo, Settings, WebhookEvent
    services/             seatService (atomic locks), bookingService (checkout, webhook, refunds),
                          paymentService (Stripe), pricingService, emailService, analyticsService, socketService,
                          scheduleService (rolling schedule, statuses), tmdbService (movie import)
    contracts/            response schemas for every route (checked by test/contracts.test.js)
    controllers/ routes/ validators/ middleware/
  test/                   node:test + supertest + mongodb-memory-server
frontend/
  src/pages/              Index, movies (MovieDetails, SeatSelection, Checkout, BookingReturn, Confirmation),
                          theaters, showtimes, offers, profile, auth, admin/*
  src/components/         booking (SeatGrid, ShowtimeSelector), admin forms, layout, shadcn/ui
  src/types/              api.generated.ts (API types generated from the backend contracts; do not edit)
  src/utils/              api.ts (all API calls, typed), socket.ts (live updates), pricing.ts
  src/hooks/              queries.ts (TanStack Query hooks for every read), query-keys.ts
  src/components/LiveQuerySync.tsx   invalidates cached queries when the server reports a change
  src/lib/                query-client.ts, booking-session.ts (seat hold and checkout handoff between pages)
docker-compose.yml        MongoDB + API + nginx web app (see Docker)
backend/Dockerfile, frontend/Dockerfile, frontend/nginx.conf
.github/workflows/ci.yml  GitHub Actions: lint, tests, build, Docker smoke test, accessibility scan
e2e/tests/                Playwright: booking-flow.spec.ts (browser + Stripe test), a11y.spec.ts (axe-core and mobile scan)
```

---

## Known limitations

- **Stripe in India:** new Indian businesses are invite-only on Stripe. Accounts registered elsewhere can take INR in test mode, which is what this project uses.
- **Webhook required:** if `stripe listen` (or a deployed webhook) isn't running, paid bookings stay pending. `stripe listen` only forwards events while it's running. To replay a missed one, run `stripe events resend <evt_id>` while it's running. A deployed endpoint gets automatic retries: up to 3 days in live mode, a few times over a few hours in test mode. When a late event arrives, the booking is confirmed if its seats are still free, and refunded otherwise.
- **Prices are fixed per showtime.** There are no ticket types or seat categories.
- **Guest checkout:** the backend supports it, but it's off by default and the UI requires login.
- **Loyalty points** aren't credited.
- **Emails** go to an Ethereal test inbox unless you configure Gmail or SMTP.
- **Showtime times are India Standard Time.**
- **The automatic schedule is simple:** each screen shows one movie per day, rotating so every active movie gets shows during the week. Fine-tune it by adding shows by hand. A screen-day with any admin-made show is left entirely to the admin.
- **TMDB data:** some films lack a synopsis or poster in English and are skipped. Runtimes missing for upcoming films are assumed to be 2 hours. TMDB is free for non-commercial use; a commercial launch needs a TMDB commercial agreement.
- **Sample posters** for the films added in 2026 load from Wikipedia (upload.wikimedia.org). Kantara has no trailer link.
