// Banco de dados. Dois lugares possíveis, com o mesmo SQL:
// - online (Turso), quando existe TURSO_DATABASE_URL: é o que funciona na Vercel, que não guarda arquivos;
// - arquivo local (.data/loja.db), no seu computador ou em servidor com disco.
import { AsyncLocalStorage } from 'node:async_hooks';
import fs from 'node:fs';
import path from 'node:path';
import type LocalDb from 'better-sqlite3';
import type { Client, InValue } from '@libsql/client/web';

export const DATA_DIR = process.env.DATA_DIR || path.join(/* turbopackIgnore: true */ process.cwd(), '.data');
export const DB_FILE = path.join(DATA_DIR, 'loja.db');

export const SCHEMA = `
CREATE TABLE IF NOT EXISTS kv (k TEXT PRIMARY KEY, v TEXT NOT NULL, updated_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS orders (id TEXT PRIMARY KEY, tracking TEXT UNIQUE, created_at TEXT NOT NULL, status TEXT NOT NULL, doc TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS orders_created ON orders(created_at DESC);
CREATE INDEX IF NOT EXISTS orders_status ON orders(status);
CREATE TABLE IF NOT EXISTS sessions (hash TEXT PRIMARY KEY, created_at INTEGER NOT NULL, expires_at INTEGER NOT NULL, last_seen INTEGER NOT NULL, ip TEXT, ua TEXT);
CREATE TABLE IF NOT EXISTS audit (id INTEGER PRIMARY KEY AUTOINCREMENT, at INTEGER NOT NULL, kind TEXT NOT NULL, detail TEXT, ip TEXT, n INTEGER NOT NULL DEFAULT 1);
CREATE TABLE IF NOT EXISTS limits (k TEXT PRIMARY KEY, n INTEGER NOT NULL, until INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS locks (k TEXT PRIMARY KEY, owner TEXT NOT NULL, until INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS media (name TEXT PRIMARY KEY, data BLOB NOT NULL, at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS tickets (id TEXT PRIMARY KEY, updated_at TEXT NOT NULL, unread INTEGER NOT NULL DEFAULT 0, doc TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS tickets_updated ON tickets(updated_at DESC);
CREATE TABLE IF NOT EXISTS visits (day TEXT NOT NULL, vid TEXT NOT NULL, step INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (day, vid));
CREATE TABLE IF NOT EXISTS backups (name TEXT PRIMARY KEY, at INTEGER NOT NULL, size INTEGER NOT NULL, data BLOB NOT NULL);
`;

type Arg = string | number | null | Uint8Array;
export type Q = {
  get<T>(sql: string, ...args: Arg[]): Promise<T | undefined>;
  all<T>(sql: string, ...args: Arg[]): Promise<T[]>;
  /** Devolve quantas linhas mudaram. */
  run(sql: string, ...args: Arg[]): Promise<number>;
};
type Driver = { q: Q; tx<T>(fn: (q: Q) => Promise<T>): Promise<T>; local?: LocalDb.Database };

/* ───────────── Onde o banco está ───────────── */

/** A Vercel pode pôr um prefixo no nome das variáveis (ex.: LOJA_TURSO_DATABASE_URL). */
function remoteConfig() {
  const names = ['TURSO_DATABASE_URL', ...Object.keys(process.env).filter((k) => k.endsWith('DATABASE_URL'))];
  for (const k of names) {
    const url = process.env[k]?.trim() || '';
    if (/^libsql:\/\//.test(url) || (k.endsWith('TURSO_DATABASE_URL') && /^https?:\/\//.test(url))) {
      return { url: url.replace(/^libsql:/, 'https:'), authToken: process.env[k.replace(/DATABASE_URL$/, 'AUTH_TOKEN')]?.trim() };
    }
  }
  return null;
}
export const dbMode = (): 'remote' | 'local' | 'none' => (remoteConfig() ? 'remote' : process.env.VERCEL ? 'none' : 'local');

/** Publicada na Vercel sem banco ligado: a loja abre com os dados padrão, mas nada pode ser gravado. */
export class DbMissing extends Error {
  constructor() { super('Nenhum banco de dados ligado. Na Vercel, abra Storage, crie o banco Turso e publique de novo.'); }
}

/* ───────────── Arquivo local ───────────── */

/** Na primeira abertura importa os arquivos JSON da versão antiga e os guarda em .data/legado/. */
function importLegacy(db: LocalDb.Database) {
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
  if (config) put.run('config', JSON.stringify(config), Date.now());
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

async function openLocal(): Promise<Driver> {
  const { default: Database } = await import('better-sqlite3');
  fs.mkdirSync(DATA_DIR, { recursive: true, mode: 0o700 });
  const d = new Database(DB_FILE, { timeout: 8000 });
  try { fs.chmodSync(DATA_DIR, 0o700); fs.chmodSync(DB_FILE, 0o600); } catch { /* sistemas sem permissões POSIX */ }
  d.pragma('journal_mode = WAL');
  d.pragma('synchronous = FULL');
  d.exec(SCHEMA);
  d.transaction(() => importLegacy(d)).immediate();
  archiveLegacy();

  const raw: Q = {
    get: async <T>(s: string, ...a: Arg[]) => d.prepare(s).get(...a) as T | undefined,
    all: async <T>(s: string, ...a: Arg[]) => d.prepare(s).all(...a) as T[],
    run: async (s, ...a) => d.prepare(s).run(...a).changes,
  };
  // a conexão é uma só: enquanto uma transação está aberta, o resto espera a vez
  let line: Promise<unknown> = Promise.resolve();
  const turn = <T>(fn: () => Promise<T>): Promise<T> => {
    const r = line.then(fn);
    line = r.catch(() => {});
    return r;
  };
  return {
    local: d,
    q: { get: (s, ...a) => turn(() => raw.get(s, ...a)), all: (s, ...a) => turn(() => raw.all(s, ...a)), run: (s, ...a) => turn(() => raw.run(s, ...a)) },
    tx: (fn) => turn(async () => {
      d.exec('BEGIN IMMEDIATE');
      try { const r = await fn(raw); d.exec('COMMIT'); return r; } catch (e) { if (d.inTransaction) d.exec('ROLLBACK'); throw e; }
    }),
  };
}

/* ───────────── Banco online ───────────── */

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const busy = (e: unknown) => /SQLITE_BUSY|database is locked/i.test(`${(e as { code?: string })?.code ?? ''} ${(e as Error)?.message ?? ''}`);

/** Outra gravação na frente: nada foi executado, então é seguro tentar de novo. */
async function retryBusy<T>(fn: () => Promise<T>): Promise<T> {
  for (let n = 1; ; n++) {
    try { return await fn(); } catch (e) {
      if (!busy(e) || n >= 8) throw e;
      await sleep(40 * n + Math.random() * 120);
    }
  }
}

type Exec = Pick<Client, 'execute'>;
function remoteQ(c: Exec): Q {
  const exec = (sql: string, args: Arg[]) => c.execute({ sql, args: args as InValue[] });
  const rows = async <T>(sql: string, args: Arg[]) => {
    const r = await exec(sql, args);
    return r.rows.map((row) => Object.fromEntries(r.columns.map((k, i) => [k, row[i]])) as T);
  };
  return {
    get: async <T>(s: string, ...a: Arg[]) => (await rows<T>(s, a))[0],
    all: (s, ...a) => rows(s, a),
    run: async (s, ...a) => (await exec(s, a)).rowsAffected,
  };
}

async function openRemote(cfg: { url: string; authToken?: string }): Promise<Driver> {
  const { createClient } = await import('@libsql/client/web');
  const client = createClient({
    ...cfg,
    // sem resposta em 15 s: falha em vez de deixar a página carregando para sempre
    fetch: (input: Request) => fetch(input, { cache: 'no-store', signal: AbortSignal.timeout(15_000) }),
  });
  await client.executeMultiple(SCHEMA);
  return {
    q: remoteQ({ execute: (stmt: Parameters<Client['execute']>[0]) => retryBusy(() => client.execute(stmt)) } as Exec),
    tx: (fn) => retryBusy(async () => {
      const t = await client.transaction('write');
      try { const r = await fn(remoteQ(t)); await t.commit(); return r; } finally { t.close(); } // fechar sem commit desfaz tudo
    }),
  };
}

/** Sem banco: leituras vazias (a loja usa os padrões) e gravações recusadas. */
const noDb: Driver = {
  q: { get: async () => undefined, all: async () => [], run: async () => { throw new DbMissing(); } },
  tx: async () => { throw new DbMissing(); },
};

/* ───────────── Uso ───────────── */

const g = globalThis as unknown as { __lojaDriver?: Promise<Driver>; __lojaTx?: AsyncLocalStorage<Q> };
const inTx = (g.__lojaTx ??= new AsyncLocalStorage<Q>());

function driver(): Promise<Driver> {
  if (g.__lojaDriver) return g.__lojaDriver;
  const remote = remoteConfig();
  const p = remote ? openRemote(remote) : dbMode() === 'local' ? openLocal() : Promise.resolve(noDb);
  g.__lojaDriver = p;
  p.catch(() => { if (g.__lojaDriver === p) g.__lojaDriver = undefined; }); // falhou ao abrir: a próxima chamada tenta de novo
  return p;
}

const q = async () => inTx.getStore() ?? (await driver()).q;

/** Dentro de tx() estas chamadas entram sozinhas na transação aberta. */
export const db: Q = {
  get: async <T>(s: string, ...a: Arg[]) => (await q()).get<T>(s, ...a),
  all: async <T>(s: string, ...a: Arg[]) => (await q()).all<T>(s, ...a),
  run: async (s, ...a) => (await q()).run(s, ...a),
};

/** Tudo ou nada. Pode ser repetida se o banco estiver ocupado: não mande e-mail nem chame outro sistema aqui dentro. */
export async function tx<T>(fn: () => Promise<T>): Promise<T> {
  if (inTx.getStore()) return fn();
  return (await driver()).tx((t) => inTx.run(t, fn));
}

/** Conexão do arquivo local, para a cópia de segurança. */
export const localDb = async () => (await driver()).local;

export const kvGet = async <T>(k: string): Promise<T | null> => {
  const r = await db.get<{ v: string }>('SELECT v FROM kv WHERE k = ?', k);
  return r ? (JSON.parse(r.v) as T) : null;
};
export const kvSet = async (k: string, v: unknown) => {
  await db.run('INSERT INTO kv (k, v, updated_at) VALUES (?, ?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v, updated_at = excluded.updated_at', k, JSON.stringify(v), Date.now());
};

/** Pega a trava `k` por `ms`. Vale entre servidores diferentes. Devolve a função que solta, ou null se está ocupada. */
export async function tryLock(k: string, ms: number): Promise<(() => Promise<void>) | null> {
  const owner = crypto.randomUUID();
  const now = Date.now();
  const got = await db.run('INSERT INTO locks (k, owner, until) VALUES (?, ?, ?) ON CONFLICT(k) DO UPDATE SET owner = excluded.owner, until = excluded.until WHERE locks.until < ?', k, owner, now + ms, now);
  return got ? async () => { await db.run('DELETE FROM locks WHERE k = ? AND owner = ?', k, owner).catch(() => {}); } : null;
}
export async function withLock<T>(k: string, ms: number, fn: () => Promise<T>): Promise<T> {
  const end = Date.now() + 45_000;
  for (;;) {
    const free = await tryLock(k, ms);
    if (free) { try { return await fn(); } finally { await free(); } }
    if (Date.now() > end) throw new Error('Operação em andamento. Tente de novo em instantes.');
    await sleep(200 + Math.random() * 200);
  }
}
