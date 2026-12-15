// Cópias de segurança do banco em .data/backups/. Uma por dia, guardando as 14 mais recentes.
import fs from 'node:fs';
import path from 'node:path';
import { DATA_DIR, sql } from './sqlite';

const DIR = path.join(DATA_DIR, 'backups');
const KEEP = 14;
const NAME = /^loja-\d{4}-\d{2}-\d{2}-\d{6}\.db$/;

export function listBackups() {
  if (!fs.existsSync(DIR)) return [];
  return fs.readdirSync(DIR).filter((f) => NAME.test(f)).sort().reverse().map((name) => {
    const st = fs.statSync(path.join(DIR, name));
    return { name, size: st.size, at: st.mtimeMs };
  });
}

export async function createBackup() {
  fs.mkdirSync(DIR, { recursive: true, mode: 0o700 });
  const stamp = new Date().toLocaleString('sv-SE', { timeZone: 'America/Sao_Paulo' }).replace(' ', '-').replace(/:/g, '');
  const name = `loja-${stamp}.db`;
  const file = path.join(DIR, name);
  await sql().backup(file);
  fs.chmodSync(file, 0o600);
  for (const old of listBackups().slice(KEEP)) fs.rmSync(path.join(DIR, old.name), { force: true });
  return name;
}

export function readBackup(name: string) {
  if (!NAME.test(name)) return null;
  const file = path.join(DIR, name);
  return fs.existsSync(file) ? fs.readFileSync(file) : null;
}
