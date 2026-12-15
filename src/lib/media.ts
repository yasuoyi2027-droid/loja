// Fotos enviadas pelo painel: no banco, quando ele é online; em .data/midia/, quando é arquivo local.
import fs from 'node:fs';
import path from 'node:path';
import { DATA_DIR, db, dbMode } from './sqlite';

const dir = () => path.join(DATA_DIR, 'midia');

export async function saveMedia(name: string, data: Buffer) {
  if (dbMode() !== 'local') {
    await db.run('INSERT OR IGNORE INTO media (name, data, at) VALUES (?, ?, ?)', name, new Uint8Array(data), Date.now());
    return;
  }
  fs.mkdirSync(dir(), { recursive: true, mode: 0o700 });
  fs.writeFileSync(path.join(dir(), name), data);
}

export async function readMedia(name: string): Promise<Uint8Array<ArrayBuffer> | null> {
  if (dbMode() !== 'local') {
    const r = await db.get<{ data: ArrayBuffer }>('SELECT data FROM media WHERE name = ?', name);
    return r ? new Uint8Array(r.data) : null;
  }
  const p = path.join(dir(), name);
  return fs.existsSync(p) ? new Uint8Array(fs.readFileSync(p)) : null;
}
