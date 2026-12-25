# QUEEN BURGER — Online Ordering Setup

The website now has a small Node.js order server. It stores orders in a SQLite
database, serves the website files, and sends the full order to WhatsApp.

## Start the site

```bash
npm start
```

This runs `node server/server.mjs`. The site is at http://127.0.0.1:4173
(Node 22.5+ is needed for the built-in `node:sqlite` module).

Website files (HTML, CSS, JS, images, videos) are in `public/`. The server,
database and `.env` stay in the project root. `freebuff-site.json` tells
Freebuff Sites to publish only `public/` and `worker.js`, so the order server
and its data are never uploaded.

## Settings (`.env` in the project root)

| Name | Meaning |
| --- | --- |
| `PORT` | Server port. Default `4173`. |
| `HOST` | Listen address. Default `127.0.0.1`. Use `0.0.0.0` in a container or on a hosting platform. |
| `WHATSAPP_NUMBER` | Restaurant WhatsApp number in international format, digits only: `251976101058`. |
| `ADMIN_PASSWORD` | Password for the admin dashboard. Use 12+ characters. Keep `.env` private. |
| `DATA_DIR` | Folder for the SQLite database and uploaded promo videos. Default `data/`. In production, set it to the mounted persistent disk, for example `/data`. |
| `DB_PATH` | Database file (optional). Default `<DATA_DIR>/orders.db`. |
| `TRUST_PROXY` | Set to `1` only when the hosting platform's proxy sits in front of the server. The server then reads HTTPS and the real visitor IP from `X-Forwarded-Proto` and `X-Forwarded-For`. |
| `COOKIE_SECURE` | Set to `1` to force `Secure` on the admin cookie. The server also sets it automatically for HTTPS requests. |

The same WhatsApp number is also in `js/data.js` (`whatsappNumber`) for the
"Chat on WhatsApp" links. Keep both values the same.

## Customer flow

1. Customer adds items to the cart and opens `checkout.html`.
2. Customer enters name, phone, delivery address and optional notes.
3. Customer reviews the order and presses **Confirm & Continue to WhatsApp**.
4. The server checks the order, recalculates prices from `js/data.js`, saves the
   order with a unique ID (`QUE-YYMMDD-XXXXXX`), and returns a WhatsApp link.
5. WhatsApp opens with the complete order message. The restaurant receives the
   order only after the customer presses send in WhatsApp.

## Homepage promo video

- The homepage has a "WELCOME TO QUEEN BURGER" video section with Play and Pause controls and an **Explore Our Menu** button.
- The bundled video is `assets/videos/queen-burger-promo.mp4`. The video has no sound on the site. It does not autoplay, loads only when the section is near the screen, and uses `preload="metadata"`.
- The admin dashboard can replace the video. An uploaded video (MP4 or WebM, up to 80 MB) is stored in `data/promo/` and played from `/media/promo/...`.
- `GET /api/promo` returns the current video address. `POST /api/admin/promo` (admin login needed) accepts the new video file.

## Admin dashboard

- URL: http://127.0.0.1:4173/admin.html (the page is not linked publicly and is
  marked `noindex`).
- Log in with `ADMIN_PASSWORD`.
- The dashboard shows incoming orders, customer details, items, quantities and
  totals. It refreshes every 15 seconds.
- Status values: Pending, Confirmed, Preparing, Ready, Delivered.
- Sessions last 12 hours and use an HttpOnly cookie.

## Data

- Database file: `data/orders.db` (tables `orders`, `order_items`, `admin_sessions`, `settings`).
- Back up this file to keep a copy of all orders.
- `server/`, `data/`, `.env` and `package.json` are blocked from public requests.

## Public launch (production hosting)

The local `npm start` setup is not a public server. For the public launch, run the
whole Node.js server (website + order API + admin dashboard + SQLite) on one
hosting service that gives you HTTPS and a persistent disk. A static-only host
(such as Freebuff Sites with `freebuff-site.json`) can show the pages and the
promo video, but checkout and the admin dashboard need this Node.js server.

### What the host must provide

| Requirement | Why |
| --- | --- |
| Node.js 22.5 or newer (or Docker; the included `Dockerfile` uses Node 24) | The server uses the built-in `node:sqlite` module. |
| One always-on web service with HTTPS | The site and the order API share one address, so cookies and origin checks work. |
| A persistent disk mounted at `/data` (at least 1 GB) | Keeps `orders.db` and uploaded promo videos when the service restarts or redeploys. |
| Environment variables set in the host panel (not in Git) | `ADMIN_PASSWORD`, `WHATSAPP_NUMBER`, `DATA_DIR=/data`, `HOST=0.0.0.0`, `TRUST_PROXY=1`, `NODE_ENV=production`. |
| Health check path `/api/health` | The host can check that the server is alive. |
| WebSocket support not needed; plain HTTP port `4173` (or the port the host gives) | The server reads `PORT` from the environment. |

Examples of hosts that support a persistent disk for a Node.js service:
Render (Web Service + Persistent Disk), Railway (Service + Volume), Fly.io
(Volume), or any VPS/server with Docker. The exact menu names differ per host.
Free plans usually have no persistent disk; use a plan with a disk for the database.

### Steps on the host

1. Put the project in a private Git repository (`.env`, `data/`, `node_modules/`
   are already ignored by `.gitignore`). Do not commit secrets.
2. Create a web service from the repository. If the host supports Docker, use the
   included `Dockerfile`. If it runs Node directly, set:
   - Build command: `npm install --omit=dev` (or leave empty; there are no packages)
   - Start command: `npm start`
3. Add a persistent disk and mount it at `/data`.
4. Add these environment variables in the host panel:
   - `NODE_ENV=production`
   - `HOST=0.0.0.0`
   - `DATA_DIR=/data`
   - `TRUST_PROXY=1` (only if the host terminates HTTPS in front of the app)
   - `ADMIN_PASSWORD=<strong password, 12+ characters>`
   - `WHATSAPP_NUMBER=251976101058`
   Do not set `PORT` unless the host requires it; the server uses the host's port.
5. Deploy, then open `https://<your-domain>/api/health`. It should show
   `{"ok":true,"ordering":true,"adminConfigured":true}`.
6. Open the site, add items, place a small test order, and check the admin
   dashboard at `https://<your-domain>/admin.html`. Then delete the test order
   from the database or leave it as a real test record.
7. Set a backup for `/data/orders.db` (host disk snapshots or a scheduled copy).

### Security notes

- `ADMIN_PASSWORD` is read only from the environment. It is never sent to the
  browser and never stored in the database.
- Admin login is rate limited (8 tries per 10 minutes per IP). Sessions are random
  tokens, stored only as SHA-256 hashes, expire after 12 hours, and use an
  `HttpOnly; SameSite=Strict` cookie. The cookie gets `Secure` automatically on
  HTTPS (or set `COOKIE_SECURE=1`).
- The public folder is only `public/`. The server never serves `.env`, `data/`,
  `server/`, the database or the manifest.
- The admin page is marked `noindex`, but anyone who knows `/admin.html` can open
  the login page. The password protects the dashboard.
