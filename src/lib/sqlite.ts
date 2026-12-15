// Banco SQLite em um único arquivo (.data/loja.db). Cada gravação é atômica: ou entra inteira, ou não entra.
// Na primeira abertura importa os arquivos JSON da versão antiga e os guarda em .data/legado/.
import Database from 'better-sqlite3';
import fs from 'node:fs';
import path from 'node:path';

export const DATA_DIR = process.env.DATA_DIR || path.join(/* turbopackIgnore: true */ process.cwd(), '.data');
export const DB_FILE = path.join(DATA_DIR, 'loja.db');

const SCHEMA = `
CREATE TABLE IF NOT EXISTS kv (k TEXT PRIMARY KEY, v TEXT NOT NULL, updated_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS orders (id TEXT PRIMARY KEY, tracking TEXT UNIQUE, created_at TEXT NOT NULL, status TEXT NOT NULL, doc TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS orders_created ON orders(created_at DESC);
CREATE INDEX IF NOT EXISTS orders_status ON orders(status);
CREATE TABLE IF NOT EXISTS sessions (hash TEXT PRIMARY KEY, created_at INTEGER NOT NULL, expires_at INTEGER NOT NULL, last_seen INTEGER NOT NULL, ip TEXT, ua TEXT);
CREATE TABLE IF NOT EXISTS audit (id INTEGER PRIMARY KEY AUTOINCREMENT, at INTEGER NOT NULL, kind TEXT NOT NULL, detail TEXT, ip TEXT, n INTEGER NOT NULL DEFAULT 1);
`;

const OLD_PROMO = '🔥 12.12 EXCLUSIVO — PRORROGAÇÃO BLACK FRIDAY · CUPOM JÁ APLICADO · FRETE COM DESCONTO';

function importLegacy(db: Database.Database) {
  const done = db.prepare("SELECT 1 FROM kv WHERE k = 'migrated'").get();
  if (done) return;
  const load = (name: string) => {
    const p = path.join(DATA_DIR, name + '.json');
    if (!fs.existsSync(p)) return null;
    // arquivo corrompido interrompe a importação em vez de virar "lista vazia" e perder os pedidos
    try { return JSON.parse(fs.readFileSync(p, 'utf8')); } catch { throw new Error(`O arquivo ${p} está corrompido. Corrija ou restaure antes de iniciar a loja.`); }
  };
  const orders = load('orders');
  const config = load('config');
  const reviews = load('reviews');
  const put = db.prepare('INSERT OR REPLACE INTO kv (k, v, updated_at) VALUES (?, ?, ?)');
  const add = db.prepare('INSERT OR IGNORE INTO orders (id, tracking, created_at, status, doc) VALUES (?, ?, ?, ?, ?)');
  for (const o of Array.isArray(orders) ? orders : []) add.run(o.id, o.trackingCode || null, o.createdAt, o.status, JSON.stringify(o));
  if (config) {
    if (config.store?.promoText === OLD_PROMO) delete config.store.promoText; // campanha encerrada
    put.run('config', JSON.stringify(config), Date.now());
  }
  if (reviews) put.run('reviews', JSON.stringify(reviews), Date.now());
  put.run('migrated', 'true', Date.now());
}

function archiveLegacy() {
  const dir = path.join(DATA_DIR, 'legado');
  for (const f of ['orders.json', 'config.json', 'reviews.json']) {
    const from = path.join(/*turbopackIgnore: true*/ DATA_DIR, f);
    if (!fs.existsSync(from)) continue;
    fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
    try { fs.renameSync(from, path.join(dir, f)); fs.chmodSync(path.join(dir, f), 0o600); } catch { /* outro processo já moveu */ }
  }
}

const g = globalThis as unknown as { __lojaDb?: Database.Database };

export function sql(): Database.Database {
  if (g.__lojaDb?.open) return g.__lojaDb;
  fs.mkdirSync(DATA_DIR, { recursive: true, mode: 0o700 });
  const db = new Database(DB_FILE, { timeout: 8000 });
  try { fs.chmodSync(DATA_DIR, 0o700); fs.chmodSync(DB_FILE, 0o600); } catch { /* sistemas sem permissões POSIX */ }
  db.pragma('journal_mode = WAL');
  db.pragma('synchronous = FULL');
  db.exec(SCHEMA);
  db.transaction(() => importLegacy(db)).immediate();
  archiveLegacy();
  g.__lojaDb = db;
  return db;
}

export const kvGet = <T>(k: string): T | null => {
  const r = sql().prepare('SELECT v FROM kv WHERE k = ?').get(k) as { v: string } | undefined;
  return r ? (JSON.parse(r.v) as T) : null;
};
export const kvSet = (k: string, v: unknown) => {
  sql().prepare('INSERT INTO kv (k, v, updated_at) VALUES (?, ?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v, updated_at = excluded.updated_at').run(k, JSON.stringify(v), Date.now());
};
