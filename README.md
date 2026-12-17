# Office Room Booking (test application)

A small full-stack app for booking a meeting room in the office.

- **server/** – Node.js + Express, all data kept **in memory** (resets on restart)
- **client/** – React + TypeScript (Vite), **shadcn/ui** + Tailwind, **axios**

## Run

```bash
npm run install:all   # installs root, server and client dependencies
npm run dev           # API on http://localhost:4000, UI on http://localhost:5173
npm test              # API flow tests (node:test)
```

The Vite dev server proxies `/api` to the API, so open http://localhost:5173.

### Docker Compose

```bash
docker compose up -d --build   # http://localhost:8088
docker compose down
```

- `api` – Node server (internal only, port 4000, health-checked)
- `web` – nginx serving the built React app; proxies `/api/` to `api`, falls back to `index.html` for client routes

Change the published port with `WEB_PORT=9000 docker compose up -d`.

Demo accounts: `demo@office.test / demo123`, `alice@office.test / alice123`.

## Flows

1. **Authentication** – sign in, get a bearer token (stored in `localStorage`, attached by an axios interceptor; a 401 logs you out).
2. **Load available rooms** – pick date, start time, duration and minimum capacity; each room shows whether it is free for that slot.
3. **Add booking** – choosing a room places a 15-minute **hold** on the slot so nobody else can take it while you finish.
4. **Submit booking details** – name, email, phone, company, attendees, notes (validated on the server; attendees ≤ room capacity).
5. **Pay** – card payment through the mock gateway. On success the booking is confirmed and mock email + SMS confirmations are sent.

Unfinished bookings can be continued or cancelled from **My bookings**. Holds that are not paid in time expire and free the slot.

## Mocked third-party services (`server/src/mocks/`)

| Service | Stands in for | Behaviour |
| --- | --- | --- |
| `identityProvider.js` | SSO / OAuth provider | Checks seeded users, issues opaque tokens |
| `paymentGateway.js` | Stripe / Adyen etc. | Luhn + expiry + CVC checks, simulated latency, test cards below |
| `notificationService.js` | SendGrid / Twilio | Logs messages and keeps them in an in-memory outbox |

Test cards (any future expiry `MM/YY`, any 3-digit CVC):

| Card | Result |
| --- | --- |
| `4242 4242 4242 4242` | Approved |
| `4000 0000 0000 0002` | Declined |
| `4000 0000 0000 9995` | Insufficient funds |

Dev helpers: `GET /api/dev/outbox` (sent mock emails/SMS), `GET /api/dev/test-cards`.

## API

All endpoints except login need `Authorization: Bearer <token>`.

| Method | Path | Purpose |
| --- | --- | --- |
| POST | `/api/auth/login` | `{ email, password }` → `{ token, user }` |
| GET | `/api/auth/me` | Current user |
| POST | `/api/auth/logout` | Invalidate token |
| GET | `/api/rooms?date=&startTime=&endTime=&capacity=` | Rooms with `available` for the slot |
| POST | `/api/bookings` | `{ roomId, date, startTime, endTime }` → booking with status `held` |
| GET | `/api/bookings` | My bookings |
| GET | `/api/bookings/:id` | One booking |
| PUT | `/api/bookings/:id/details` | Contact details → status `awaiting_payment` |
| POST | `/api/bookings/:id/pay` | `{ card: { number, expiry, cvc, holder } }` → status `confirmed` |
| POST | `/api/bookings/:id/cancel` | Release an unpaid hold |

Booking statuses: `held` → `awaiting_payment` → `confirmed`, or `cancelled` / `expired`.
