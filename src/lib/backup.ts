// Cópias de segurança, uma por dia. Com arquivo local ficam em .data/backups/ (14); com banco online, numa tabela dele (7).
// O arquivo baixado é sempre um banco SQLite completo, que serve nos dois casos.
import fs from 'node:fs';
import path from 'node:path';
import { gunzipSync, gzipSync } from 'node:zlib';
import { DATA_DIR, db, dbMode, localDb, SCHEMA } from './sqlite';

const DIR = path.join(DATA_DIR, 'backups');
const KEEP = 14;
const KEEP_REMOTE = 7;
const NAME = /^loja-\d{4}-\d{2}-\d{2}-\d{6}\.db$/;

export async function listBackups(): Promise<{ name: string; size: number; at: number }[]> {
  if (dbMode() !== 'local') return db.all('SELECT name, size, at FROM backups ORDER BY name DESC');
  if (!fs.existsSync(DIR)) return [];
  return fs.readdirSync(DIR).filter((f) => NAME.test(f)).sort().reverse().map((name) => {
    const st = fs.statSync(path.join(DIR, name));
    return { name, size: st.size, at: st.mtimeMs };
  });
}

/** Monta um arquivo SQLite com os dados do banco online (sem as sessões abertas e sem as fotos). */
async function dump(): Promise<Buffer> {
  const { default: Database } = await import('better-sqlite3');
  const out = new Database(':memory:');
  try {
    out.exec(SCHEMA);
    for (const [table, cols] of [['kv', ['k', 'v', 'updated_at']], ['orders', ['id', 'tracking', 'created_at', 'status', 'doc']], ['tickets', ['id', 'updated_at', 'unread', 'doc']], ['audit', ['id', 'at', 'kind', 'detail', 'ip', 'n']]] as const) {
      const rows = await db.all<Record<string, string | number | null>>(`SELECT ${cols.join(', ')} FROM ${table}`);
      const put = out.prepare(`INSERT INTO ${table} (${cols.join(', ')}) VALUES (${cols.map(() => '?').join(', ')})`);
      out.transaction(() => { for (const r of rows) put.run(...cols.map((c) => r[c])); })();
    }
    out.prepare("INSERT OR IGNORE INTO kv (k, v, updated_at) VALUES ('migrated', 'true', ?)").run(Date.now());
    return out.serialize();
  } finally { out.close(); }
}

export async function createBackup() {
  const stamp = new Date().toLocaleString('sv-SE', { timeZone: 'America/Sao_Paulo' }).replace(' ', '-').replace(/:/g, '');
  const name = `loja-${stamp}.db`;
  if (dbMode() !== 'local') {
    const file = await dump();
    await db.run('INSERT OR REPLACE INTO backups (name, at, size, data) VALUES (?, ?, ?, ?)', name, Date.now(), file.length, new Uint8Array(gzipSync(file)));
    await db.run('DELETE FROM backups WHERE name NOT IN (SELECT name FROM backups ORDER BY name DESC LIMIT ?)', KEEP_REMOTE);
    return name;
  }
  fs.mkdirSync(DIR, { recursive: true, mode: 0o700 });
  const file = path.join(DIR, name);
  await (await localDb())!.backup(file);
  fs.chmodSync(file, 0o600);
  for (const old of (await listBackups()).slice(KEEP)) fs.rmSync(path.join(DIR, old.name), { force: true });
  return name;
}

export async function readBackup(name: string): Promise<Uint8Array<ArrayBuffer> | null> {
  if (!NAME.test(name)) return null;
  if (dbMode() !== 'local') {
    const r = await db.get<{ data: ArrayBuffer }>('SELECT data FROM backups WHERE name = ?', name);
    return r ? new Uint8Array(gunzipSync(new Uint8Array(r.data))) : null;
  }
  const file = path.join(DIR, name);
  return fs.existsSync(file) ? new Uint8Array(fs.readFileSync(file)) : null;
}
