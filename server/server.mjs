/* =========================================================
   QUEEN BURGER — ORDER SERVER
   Plain Node.js + SQLite (node:sqlite, no npm packages).

   Start:   node server/server.mjs    (or: npm start)
   Config:  .env in the project root (see .env.example)

   Routes:
     GET    /api/health
     POST   /api/orders                 create an order (public)
     POST   /api/admin/login            admin login (sets HttpOnly cookie)
     POST   /api/admin/logout
     GET    /api/admin/session
     GET    /api/admin/orders           list orders + counts (admin)
     PATCH  /api/admin/orders/:id       change status (admin)
   Static website files are served from public/.
   ========================================================= */

import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";
import { DatabaseSync } from "node:sqlite";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
/* Public website files live in public/. Private files (server, data, .env) stay in ROOT. */
const PUBLIC_DIR = path.join(ROOT, "public");

/* ---------- Environment ---------- */
function loadEnvFile(file) {
  if (!fs.existsSync(file)) return;
  const lines = fs.readFileSync(file, "utf8").split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq < 1) continue;
    const key = trimmed.slice(0, eq).trim();
    let value = trimmed.slice(eq + 1).trim();
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1);
    }
    if (process.env[key] === undefined) process.env[key] = value;
  }
}
loadEnvFile(path.join(ROOT, ".env"));

const HOST = process.env.HOST || "127.0.0.1";
const PORT = Number(process.env.PORT) || 4173;
const ADMIN_PASSWORD = String(process.env.ADMIN_PASSWORD || "");
const SESSION_TTL_MS = 12 * 60 * 60 * 1000;
const COOKIE_NAME = "queen_admin";
/* Set TRUST_PROXY=1 only when a trusted reverse proxy (hosting platform) sits in front.
   Then HTTPS detection and the client IP come from X-Forwarded-Proto / X-Forwarded-For. */
const TRUST_PROXY = process.env.TRUST_PROXY === "1";
const FORCE_SECURE_COOKIE = process.env.COOKIE_SECURE === "1" || process.env.COOKIE_SECURE === "true";
function requestIsHttps(req) {
  if (req.socket && req.socket.encrypted) return true;
  if (!TRUST_PROXY) return false;
  const proto = String(req.headers["x-forwarded-proto"] || "").split(",")[0].trim().toLowerCase();
  return proto === "https";
}

/* ---------- Catalog (single source of truth: js/data.js) ---------- */
function loadCatalog() {
  const file = path.join(PUBLIC_DIR, "js", "data.js");
  const sandbox = { window: {} };
  vm.runInNewContext(fs.readFileSync(file, "utf8"), sandbox, { filename: "js/data.js", timeout: 1000 });
  const win = sandbox.window || {};
  const config = win.QUEEN_CONFIG || {};
  const items = new Map();
  for (const item of [...(win.QUEEN_MENU || []), ...(win.QUEEN_OFFERS || [])]) {
    if (!item || typeof item.id !== "string" || !Number.isFinite(Number(item.price))) continue;
    items.set(item.id, {
      id: item.id,
      name: String(item.name || item.id),
      price: Math.round(Number(item.price))
    });
  }
  const whatsappNumber = String(process.env.WHATSAPP_NUMBER || config.whatsappNumber || "").replace(/\D/g, "");
  return {
    items,
    currency: String(config.currency || "ETB"),
    brand: String(config.brand || "QUEEN BURGER"),
    whatsappNumber
  };
}

/* ---------- Database ---------- */
/* DATA_DIR holds the database and uploaded promo videos. Point it at a mounted persistent disk in production. */
const DATA_DIR = path.resolve(process.env.DATA_DIR || path.join(ROOT, "data"));
fs.mkdirSync(DATA_DIR, { recursive: true });
const DB_PATH = process.env.DB_PATH || path.join(DATA_DIR, "orders.db");
const db = new DatabaseSync(DB_PATH);
db.exec(`
  PRAGMA journal_mode = WAL;
  PRAGMA foreign_keys = ON;
  CREATE TABLE IF NOT EXISTS orders (
    id TEXT PRIMARY KEY,
    customer_name TEXT NOT NULL,
    customer_phone TEXT NOT NULL,
    customer_address TEXT NOT NULL,
    notes TEXT NOT NULL DEFAULT '',
    subtotal INTEGER NOT NULL,
    total INTEGER NOT NULL,
    currency TEXT NOT NULL DEFAULT 'ETB',
    status TEXT NOT NULL DEFAULT 'pending',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS order_items (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    order_id TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
    item_id TEXT NOT NULL,
    name TEXT NOT NULL,
    unit_price INTEGER NOT NULL,
    qty INTEGER NOT NULL,
    line_total INTEGER NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_order_items_order ON order_items(order_id);
  CREATE INDEX IF NOT EXISTS idx_orders_created ON orders(created_at);
  CREATE TABLE IF NOT EXISTS admin_sessions (
    token_hash TEXT PRIMARY KEY,
    created_at TEXT NOT NULL,
    expires_at TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );
`);

/* ---------- Promotional video ---------- */
const PROMO_DIR = path.join(DATA_DIR, "promo");
fs.mkdirSync(PROMO_DIR, { recursive: true });
const DEFAULT_PROMO_URL = "/assets/videos/queen-burger-promo.mp4";
const PROMO_MAX_BYTES = 80 * 1024 * 1024;

function getSetting(key) {
  const row = db.prepare("SELECT value FROM settings WHERE key = ?").get(key);
  return row ? row.value : null;
}

function setSetting(key, value) {
  db.prepare(
    "INSERT INTO settings (key, value, updated_at) VALUES (?, ?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at"
  ).run(key, value, new Date().toISOString());
}

function getPromo() {
  const custom = getSetting("promo_video");
  const url = custom || DEFAULT_PROMO_URL;
  return {
    url,
    isDefault: !custom,
    fileName: url.split("/").pop(),
    updatedAt: getSetting("promo_updated_at") || null
  };
}

const STATUSES = ["pending", "confirmed", "preparing", "ready", "delivered"];
const STATUS_LABELS = {
  pending: "Pending",
  confirmed: "Confirmed",
  preparing: "Preparing",
  ready: "Ready",
  delivered: "Delivered"
};

/* ---------- Helpers ---------- */
function sendJson(res, status, data, extraHeaders) {
  const body = JSON.stringify(data);
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "DENY",
    "Referrer-Policy": "same-origin",
    ...(extraHeaders || {})
  });
  res.end(body);
}

function readBody(req, limit) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on("data", (chunk) => {
      size += chunk.length;
      if (size > limit) {
        reject(Object.assign(new Error("Payload too large"), { status: 413 }));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
    req.on("error", reject);
  });
}

async function readJson(req) {
  const raw = await readBody(req, 32 * 1024);
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {};
  } catch (e) {
    throw Object.assign(new Error("Invalid JSON body"), { status: 400 });
  }
}

function readBuffer(req, limit) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    let tooLarge = false;
    req.on("data", (chunk) => {
      size += chunk.length;
      if (size > limit) { tooLarge = true; return; }
      chunks.push(chunk);
    });
    req.on("end", () => {
      if (tooLarge) reject(Object.assign(new Error("The file is too large. The maximum size is 80 MB."), { status: 413 }));
      else resolve(Buffer.concat(chunks));
    });
    req.on("error", reject);
  });
}

/* Reads the container type from the first bytes of an uploaded video. */
function videoFormat(buf) {
  if (buf.length >= 12 && buf.toString("latin1", 4, 8) === "ftyp") return { ext: "mp4", mime: "video/mp4" };
  if (buf.length >= 4 && buf[0] === 0x1a && buf[1] === 0x45 && buf[2] === 0xdf && buf[3] === 0xa3) return { ext: "webm", mime: "video/webm" };
  return null;
}

function parseCookies(req) {
  const out = {};
  const header = req.headers.cookie || "";
  for (const part of header.split(";")) {
    const eq = part.indexOf("=");
    if (eq < 1) continue;
    out[part.slice(0, eq).trim()] = decodeURIComponent(part.slice(eq + 1).trim());
  }
  return out;
}

function sha256(value) {
  return crypto.createHash("sha256").update(String(value)).digest("hex");
}

function safeEqual(a, b) {
  const ha = crypto.createHash("sha256").update(String(a)).digest();
  const hb = crypto.createHash("sha256").update(String(b)).digest();
  return crypto.timingSafeEqual(ha, hb);
}

function clientIp(req) {
  if (TRUST_PROXY) {
    const forwarded = String(req.headers["x-forwarded-for"] || "").split(",")[0].trim();
    if (forwarded && forwarded.length <= 64) return forwarded;
  }
  return (req.socket && req.socket.remoteAddress) || "unknown";
}

const rateBuckets = new Map();
function rateLimit(key, max, windowMs) {
  const now = Date.now();
  if (rateBuckets.size > 5000) {
    for (const [k, b] of rateBuckets) {
      if (b.resetAt <= now) rateBuckets.delete(k);
    }
  }
  let bucket = rateBuckets.get(key);
  if (!bucket || bucket.resetAt <= now) {
    bucket = { count: 0, resetAt: now + windowMs };
    rateBuckets.set(key, bucket);
  }
  bucket.count += 1;
  return bucket.count <= max;
}

function sameOrigin(req) {
  const origin = req.headers.origin;
  if (!origin) return true; /* non-browser clients (curl, tests) */
  try {
    return new URL(origin).host === req.headers.host;
  } catch (e) {
    return false;
  }
}

function moneyText(amount, currency) {
  return `${currency} ${Math.round(Number(amount) || 0).toLocaleString("en-US")}`;
}

function cleanText(value, maxLen) {
  return String(value == null ? "" : value).replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim().slice(0, maxLen + 1);
}

/* ---------- Order validation ---------- */
function validateOrder(payload, catalog) {
  const errors = {};
  const customer = payload.customer && typeof payload.customer === "object" ? payload.customer : {};

  const name = cleanText(customer.name, 80);
  if (name.length < 2) errors.name = "Enter your full name (at least 2 characters).";
  else if (name.length > 80) errors.name = "Name must be 80 characters or less.";

  const phone = cleanText(customer.phone, 20);
  const phoneDigits = phone.replace(/\D/g, "");
  if (!phone) errors.phone = "Enter your phone number.";
  else if (!/^[0-9+()\-\s]+$/.test(phone)) errors.phone = "Phone number can contain only digits, spaces, +, -, ( and ).";
  else if (phoneDigits.length < 7 || phoneDigits.length > 15) errors.phone = "Enter a valid phone number (7 to 15 digits).";

  const address = cleanText(customer.address, 300);
  if (address.length < 5) errors.address = "Enter your delivery address (at least 5 characters).";
  else if (address.length > 300) errors.address = "Address must be 300 characters or less.";

  let notes = cleanText(customer.notes, 500);
  if (notes.length > 500) errors.notes = "Notes must be 500 characters or less.";
  if (notes.length > 500) notes = notes.slice(0, 500);

  if (!Array.isArray(payload.items) || payload.items.length === 0) {
    errors.items = "Your cart is empty. Add at least one item.";
  } else if (payload.items.length > 40) {
    errors.items = "Too many different items in one order. Please place a smaller order or call the restaurant.";
  }

  const merged = new Map();
  if (!errors.items) {
    for (const raw of payload.items) {
      if (!raw || typeof raw !== "object") { errors.items = "One of the cart items is not valid."; break; }
      const id = String(raw.id || "");
      const qty = Number(raw.qty);
      const item = catalog.items.get(id);
      if (!item) { errors.items = "One of the cart items is not on the menu anymore. Refresh the page and check your cart."; break; }
      if (!Number.isInteger(qty) || qty < 1) { errors.items = "Each item must have a quantity of at least 1."; break; }
      if (qty > 99) { errors.items = "The maximum quantity for one item is 99."; break; }
      merged.set(id, Math.min(99, (merged.get(id) || 0) + qty));
    }
  }

  if (Object.keys(errors).length) return { ok: false, errors };

  const items = [];
  let subtotal = 0;
  for (const [id, qty] of merged) {
    const item = catalog.items.get(id);
    const lineTotal = item.price * qty;
    subtotal += lineTotal;
    items.push({ id: item.id, name: item.name, unitPrice: item.price, qty, lineTotal });
  }

  return {
    ok: true,
    data: {
      customer: { name, phone, address, notes },
      items,
      subtotal,
      total: subtotal
    }
  };
}

/* ---------- Orders ---------- */
const ID_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

function newOrderId() {
  const now = new Date();
  const yy = String(now.getFullYear()).slice(-2);
  const mm = String(now.getMonth() + 1).padStart(2, "0");
  const dd = String(now.getDate()).padStart(2, "0");
  const bytes = crypto.randomBytes(6);
  let code = "";
  for (let i = 0; i < 6; i++) code += ID_ALPHABET[bytes[i] % ID_ALPHABET.length];
  return `QUE-${yy}${mm}${dd}-${code}`;
}

function orderExists(id) {
  return !!db.prepare("SELECT 1 AS x FROM orders WHERE id = ?").get(id);
}

function insertOrder(data, catalog) {
  let id = "";
  for (let attempt = 0; attempt < 12; attempt++) {
    const candidate = newOrderId();
    if (!orderExists(candidate)) { id = candidate; break; }
  }
  if (!id) throw new Error("Could not generate a unique order ID");

  const now = new Date().toISOString();
  const insertOrderStmt = db.prepare(
    `INSERT INTO orders (id, customer_name, customer_phone, customer_address, notes, subtotal, total, currency, status, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?)`
  );
  const insertItemStmt = db.prepare(
    `INSERT INTO order_items (order_id, item_id, name, unit_price, qty, line_total) VALUES (?, ?, ?, ?, ?, ?)`
  );

  db.exec("BEGIN IMMEDIATE");
  try {
    insertOrderStmt.run(
      id,
      data.customer.name,
      data.customer.phone,
      data.customer.address,
      data.customer.notes,
      data.subtotal,
      data.total,
      catalog.currency,
      now,
      now
    );
    for (const item of data.items) {
      insertItemStmt.run(id, item.id, item.name, item.unitPrice, item.qty, item.lineTotal);
    }
    db.exec("COMMIT");
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  }
  return getOrder(id);
}

function rowToItem(row) {
  return {
    id: row.item_id,
    name: row.name,
    unitPrice: row.unit_price,
    qty: row.qty,
    lineTotal: row.line_total
  };
}

function getOrder(id) {
  const row = db.prepare("SELECT * FROM orders WHERE id = ?").get(id);
  if (!row) return null;
  const items = db.prepare("SELECT * FROM order_items WHERE order_id = ? ORDER BY id").all(id).map(rowToItem);
  return {
    id: row.id,
    status: row.status,
    statusLabel: STATUS_LABELS[row.status] || row.status,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    customer: {
      name: row.customer_name,
      phone: row.customer_phone,
      address: row.customer_address,
      notes: row.notes
    },
    items,
    subtotal: row.subtotal,
    total: row.total,
    currency: row.currency
  };
}

function buildWhatsappMessage(order) {
  const cur = order.currency;
  const lines = [
    `*${order.brand || "QUEEN BURGER"} — New Order*`,
    `Order ID: ${order.id}`,
    `Status: ${STATUS_LABELS[order.status] || order.status}`,
    "",
    "*Customer*",
    `Name: ${order.customer.name}`,
    `Phone: ${order.customer.phone}`,
    `Delivery address: ${order.customer.address}`,
    `Notes: ${order.customer.notes || "None"}`,
    "",
    `*Items (${order.items.reduce((sum, i) => sum + i.qty, 0)})*`
  ];
  for (const item of order.items) {
    const each = item.qty > 1 ? ` (${moneyText(item.unitPrice, cur)} each)` : "";
    lines.push(`• ${item.qty} × ${item.name} — ${moneyText(item.lineTotal, cur)}${each}`);
  }
  lines.push("", `*Total: ${moneyText(order.total, cur)}*`, `All prices in ${cur} (Ethiopian Birr).`);
  lines.push("", "Please confirm my order.");
  return lines.join("\n");
}

/* ---------- Admin sessions ---------- */
function createSession() {
  const token = crypto.randomBytes(32).toString("hex");
  const now = Date.now();
  db.prepare("DELETE FROM admin_sessions WHERE expires_at <= ?").run(new Date(now).toISOString());
  db.prepare("INSERT INTO admin_sessions (token_hash, created_at, expires_at) VALUES (?, ?, ?)").run(
    sha256(token),
    new Date(now).toISOString(),
    new Date(now + SESSION_TTL_MS).toISOString()
  );
  return token;
}

function isAdmin(req) {
  const token = parseCookies(req)[COOKIE_NAME];
  if (!token) return false;
  const row = db.prepare("SELECT expires_at FROM admin_sessions WHERE token_hash = ?").get(sha256(token));
  return !!row && row.expires_at > new Date().toISOString();
}

function sessionCookie(req, token, maxAgeSeconds) {
  const secure = FORCE_SECURE_COOKIE || requestIsHttps(req) ? "; Secure" : "";
  return `${COOKIE_NAME}=${token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${maxAgeSeconds}${secure}`;
}

/* ---------- API ---------- */
async function handleApi(req, res, url) {
  const method = req.method || "GET";
  const pathname = url.pathname;

  if (method === "GET" && pathname === "/api/health") {
    const catalog = loadCatalog();
    return sendJson(res, 200, {
      ok: true,
      ordering: catalog.whatsappNumber.length >= 8,
      adminConfigured: ADMIN_PASSWORD.length >= 8
    });
  }

  if (method === "GET" && pathname === "/api/promo") {
    return sendJson(res, 200, { promo: getPromo() });
  }

  if (method === "POST" && pathname === "/api/orders") {
    if (!sameOrigin(req)) return sendJson(res, 403, { error: "Request blocked (origin check)." });
    if (!rateLimit(`order:${clientIp(req)}`, 30, 10 * 60 * 1000)) {
      return sendJson(res, 429, { error: "Too many orders from this device. Please wait a few minutes and try again." });
    }
    const catalog = loadCatalog();
    if (catalog.whatsappNumber.length < 8) {
      return sendJson(res, 503, { error: "Online ordering is not configured yet. Please call the restaurant to order." });
    }
    const payload = await readJson(req);
    const validation = validateOrder(payload, catalog);
    if (!validation.ok) {
      return sendJson(res, 422, { error: "Please check the highlighted details and try again.", errors: validation.errors });
    }
    const order = insertOrder(validation.data, catalog);
    const message = buildWhatsappMessage({ ...order, brand: catalog.brand });
    const whatsappUrl = `https://wa.me/${catalog.whatsappNumber}?text=${encodeURIComponent(message)}`;
    console.log(`[order] ${order.id} | ${order.customer.name} | ${moneyText(order.total, order.currency)} | ${order.items.length} lines`);
    return sendJson(res, 201, {
      order: {
        id: order.id,
        status: order.status,
        statusLabel: order.statusLabel,
        createdAt: order.createdAt,
        customer: order.customer,
        items: order.items,
        subtotal: order.subtotal,
        total: order.total,
        currency: order.currency
      },
      whatsappUrl
    });
  }

  /* ----- Admin ----- */
  if (method === "POST" && pathname === "/api/admin/login") {
    if (!sameOrigin(req)) return sendJson(res, 403, { error: "Request blocked (origin check)." });
    if (ADMIN_PASSWORD.length < 8) {
      return sendJson(res, 503, { error: "Admin access is not configured. Set ADMIN_PASSWORD in the server .env file." });
    }
    if (!rateLimit(`login:${clientIp(req)}`, 8, 10 * 60 * 1000)) {
      return sendJson(res, 429, { error: "Too many login attempts. Wait 10 minutes and try again." });
    }
    const payload = await readJson(req);
    const password = typeof payload.password === "string" ? payload.password : "";
    if (!password || !safeEqual(password, ADMIN_PASSWORD)) {
      return sendJson(res, 401, { error: "Incorrect password." });
    }
    const token = createSession();
    return sendJson(res, 200, { ok: true }, { "Set-Cookie": sessionCookie(req, token, Math.floor(SESSION_TTL_MS / 1000)) });
  }

  if (method === "POST" && pathname === "/api/admin/logout") {
    if (!sameOrigin(req)) return sendJson(res, 403, { error: "Request blocked (origin check)." });
    const token = parseCookies(req)[COOKIE_NAME];
    if (token) db.prepare("DELETE FROM admin_sessions WHERE token_hash = ?").run(sha256(token));
    return sendJson(res, 200, { ok: true }, { "Set-Cookie": sessionCookie(req, "", 0) });
  }

  if (method === "POST" && pathname === "/api/admin/promo") {
    if (!sameOrigin(req)) return sendJson(res, 403, { error: "Request blocked (origin check)." });
    if (!isAdmin(req)) return sendJson(res, 401, { error: "Please log in to change the promotional video." });
    const contentType = String(req.headers["content-type"] || "").split(";")[0].trim().toLowerCase();
    if (contentType && contentType !== "application/octet-stream" && !contentType.startsWith("video/")) {
      return sendJson(res, 415, { error: "Send an MP4 or WebM video file." });
    }
    const buf = await readBuffer(req, PROMO_MAX_BYTES);
    if (!buf.length) return sendJson(res, 400, { error: "No video file was received." });
    const fmt = videoFormat(buf);
    if (!fmt) return sendJson(res, 415, { error: "This file is not an MP4 or WebM video." });
    const name = `promo-${Date.now()}.${fmt.ext}`;
    const target = path.join(PROMO_DIR, name);
    fs.writeFileSync(target, buf);
    for (const old of fs.readdirSync(PROMO_DIR)) {
      if (old !== name) {
        try { fs.unlinkSync(path.join(PROMO_DIR, old)); } catch (e) { /* ignore */ }
      }
    }
    setSetting("promo_video", `/media/promo/${name}`);
    setSetting("promo_updated_at", new Date().toISOString());
    console.log(`[promo] video updated: ${name} (${buf.length} bytes)`);
    return sendJson(res, 200, { ok: true, promo: getPromo() });
  }

  if (method === "GET" && pathname === "/api/admin/session") {
    return sendJson(res, 200, { authenticated: isAdmin(req) });
  }

  if (method === "GET" && pathname === "/api/admin/orders") {
    if (!isAdmin(req)) return sendJson(res, 401, { error: "Please log in to view orders." });
    const status = url.searchParams.get("status") || "";
    if (status && !STATUSES.includes(status)) return sendJson(res, 400, { error: "Unknown status filter." });
    const rows = status
      ? db.prepare("SELECT * FROM orders WHERE status = ? ORDER BY created_at DESC, id DESC LIMIT 500").all(status)
      : db.prepare("SELECT * FROM orders ORDER BY created_at DESC, id DESC LIMIT 500").all();
    const itemsByOrder = new Map();
    for (const row of rows) {
      itemsByOrder.set(row.id, db.prepare("SELECT * FROM order_items WHERE order_id = ? ORDER BY id").all(row.id).map(rowToItem));
    }
    const orders = rows.map((row) => ({
      id: row.id,
      status: row.status,
      statusLabel: STATUS_LABELS[row.status] || row.status,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
      customer: {
        name: row.customer_name,
        phone: row.customer_phone,
        address: row.customer_address,
        notes: row.notes
      },
      items: itemsByOrder.get(row.id) || [],
      subtotal: row.subtotal,
      total: row.total,
      currency: row.currency
    }));
    const counts = { pending: 0, confirmed: 0, preparing: 0, ready: 0, delivered: 0 };
    for (const c of db.prepare("SELECT status, COUNT(*) AS n FROM orders GROUP BY status").all()) {
      if (counts[c.status] !== undefined) counts[c.status] = c.n;
    }
    return sendJson(res, 200, { orders, counts, statuses: STATUSES.map((s) => ({ id: s, label: STATUS_LABELS[s] })) });
  }

  const statusMatch = pathname.match(/^\/api\/admin\/orders\/([A-Za-z0-9\-]+)$/);
  if (method === "PATCH" && statusMatch) {
    if (!sameOrigin(req)) return sendJson(res, 403, { error: "Request blocked (origin check)." });
    if (!isAdmin(req)) return sendJson(res, 401, { error: "Please log in to update orders." });
    const id = statusMatch[1];
    const payload = await readJson(req);
    const status = String(payload.status || "");
    if (!STATUSES.includes(status)) return sendJson(res, 400, { error: "Unknown order status." });
    const exists = db.prepare("SELECT 1 AS x FROM orders WHERE id = ?").get(id);
    if (!exists) return sendJson(res, 404, { error: "Order not found." });
    db.prepare("UPDATE orders SET status = ?, updated_at = ? WHERE id = ?").run(status, new Date().toISOString(), id);
    return sendJson(res, 200, { order: getOrder(id) });
  }

  return sendJson(res, 404, { error: "API route not found." });
}

/* ---------- Static files ---------- */
const MIME = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".mp4": "video/mp4",
  ".webm": "video/webm",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
  ".txt": "text/plain; charset=utf-8"
};
const BLOCKED_PREFIXES = ["server/", "data/", "node_modules/", "freebuff-sites-build/", ".git/"];

function resolveStatic(urlPath) {
  let rel;
  try {
    rel = decodeURIComponent(urlPath);
  } catch (e) {
    return null;
  }
  if (!rel.startsWith("/") || rel.includes("\0") || rel.includes("\\")) return null;
  if (rel === "/") rel = "/index.html";
  if (rel === "/admin" || rel === "/admin/") rel = "/admin.html";
  const filePath = path.resolve(PUBLIC_DIR, "." + rel);
  if (filePath !== PUBLIC_DIR && !filePath.startsWith(PUBLIC_DIR + path.sep)) return null;
  const relFromRoot = path.relative(PUBLIC_DIR, filePath).split(path.sep).join("/");
  if (!relFromRoot) return null;
  if (BLOCKED_PREFIXES.some((p) => relFromRoot === p.slice(0, -1) || relFromRoot.startsWith(p))) return null;
  const segments = relFromRoot.split("/");
  if (segments.some((s) => s.startsWith("."))) return null;
  const ext = path.extname(filePath).toLowerCase();
  if (!MIME[ext]) return null;
  return filePath;
}

const PROMO_NAME_RE = /^[A-Za-z0-9._-]+\.(mp4|webm)$/i;

function promoFilePath(urlPath) {
  if (!urlPath.startsWith("/media/promo/")) return null;
  let name;
  try { name = decodeURIComponent(urlPath.slice("/media/promo/".length)); } catch (e) { return null; }
  if (!PROMO_NAME_RE.test(name) || name.includes("..")) return null;
  const filePath = path.join(PROMO_DIR, name);
  return filePath.startsWith(PROMO_DIR + path.sep) ? filePath : null;
}

function serveStatic(req, res, url) {
  if (req.method !== "GET" && req.method !== "HEAD") {
    res.writeHead(405, { "Content-Type": "text/plain; charset=utf-8" });
    res.end("Method not allowed");
    return;
  }
  const filePath = promoFilePath(url.pathname) || resolveStatic(url.pathname);
  if (!filePath) {
    res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
    res.end("Not found");
    return;
  }
  fs.stat(filePath, (err, stat) => {
    if (err || !stat.isFile()) {
      res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
      res.end("Not found");
      return;
    }
    const ext = path.extname(filePath).toLowerCase();
    const size = stat.size;
    const headers = {
      "Content-Type": MIME[ext] || "application/octet-stream",
      "Accept-Ranges": "bytes",
      "Cache-Control": "no-cache",
      "X-Content-Type-Options": "nosniff",
      "X-Frame-Options": "SAMEORIGIN",
      "Referrer-Policy": "same-origin",
      "Permissions-Policy": "camera=(), microphone=(), geolocation=()"
    };
    if (requestIsHttps(req) || FORCE_SECURE_COOKIE) {
      headers["Strict-Transport-Security"] = "max-age=31536000; includeSubDomains";
    }
    let status = 200;
    let start = 0;
    let end = size - 1;
    const range = req.headers.range;
    if (range && size > 0) {
      const m = /^bytes=(\d*)-(\d*)$/.exec(String(range).trim());
      if (m && (m[1] || m[2])) {
        if (m[1]) {
          start = parseInt(m[1], 10);
          end = m[2] ? parseInt(m[2], 10) : size - 1;
        } else {
          start = Math.max(0, size - parseInt(m[2], 10));
          end = size - 1;
        }
        if (Number.isNaN(start) || Number.isNaN(end) || start > end || start >= size) {
          res.writeHead(416, { "Content-Range": `bytes */${size}`, "Accept-Ranges": "bytes" });
          res.end();
          return;
        }
        end = Math.min(end, size - 1);
        status = 206;
        headers["Content-Range"] = `bytes ${start}-${end}/${size}`;
      }
    }
    headers["Content-Length"] = size === 0 ? 0 : end - start + 1;
    res.writeHead(status, headers);
    if (req.method === "HEAD" || size === 0) { res.end(); return; }
    const stream = fs.createReadStream(filePath, { start, end });
    stream.on("error", () => { res.end(); });
    stream.pipe(res);
  });
}

/* ---------- Server ---------- */
const server = http.createServer(async (req, res) => {
  let url;
  try {
    url = new URL(req.url, `http://${req.headers.host || "127.0.0.1"}`);
  } catch (e) {
    res.writeHead(400, { "Content-Type": "text/plain; charset=utf-8" });
    res.end("Bad request");
    return;
  }
  try {
    if (url.pathname.startsWith("/api/")) {
      await handleApi(req, res, url);
    } else {
      serveStatic(req, res, url);
    }
  } catch (e) {
    const status = e && e.status ? e.status : 500;
    if (!res.headersSent) {
      if (url.pathname.startsWith("/api/")) sendJson(res, status, { error: status === 500 ? "Server error. Please try again." : e.message });
      else { res.writeHead(status, { "Content-Type": "text/plain; charset=utf-8" }); res.end(status === 500 ? "Server error" : e.message); }
    } else {
      res.end();
    }
    if (status === 500) console.error("[error]", e);
  }
});

server.listen(PORT, HOST, () => {
  console.log(`QUEEN BURGER server running at http://${HOST}:${PORT}`);
  console.log(`Database: ${DB_PATH}`);
  console.log(`Admin dashboard: http://${HOST}:${PORT}/admin.html (password ${ADMIN_PASSWORD.length >= 8 ? "configured" : "NOT configured — set ADMIN_PASSWORD in .env"})`);
  const catalog = loadCatalog();
  console.log(`WhatsApp orders: ${catalog.whatsappNumber.length >= 8 ? "+" + catalog.whatsappNumber : "NOT configured — set WHATSAPP_NUMBER in .env"}`);
  if (process.env.NODE_ENV === "production" && ADMIN_PASSWORD.length < 12) {
    console.warn("[warning] Use an ADMIN_PASSWORD of 12 or more characters in production.");
  }
});

/* Close the server and database cleanly when the host stops the container. */
function shutdown(signal) {
  console.log(`[server] ${signal} received. Closing.`);
  const force = setTimeout(() => process.exit(1), 8000);
  force.unref();
  server.close(() => {
    try { db.close(); } catch (e) { /* ignore */ }
    process.exit(0);
  });
}
process.on("SIGTERM", () => shutdown("SIGTERM"));
process.on("SIGINT", () => shutdown("SIGINT"));
