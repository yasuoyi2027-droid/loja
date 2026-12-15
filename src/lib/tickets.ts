// Atendimentos abertos pelo SAC do site da transportadora e respondidos em /admin/atendimento.
import crypto from 'node:crypto';
import { db, tx } from './sqlite';

export type TicketMessage = { id: string; from: 'client' | 'team'; text: string; at: string };
export type TicketStatus = 'open' | 'answered' | 'closed'; // aberto = esperando a loja; respondido = esperando o cliente
export type Ticket = {
  id: string; // protocolo
  token: string; // só quem abriu tem: é o que dá acesso à conversa
  createdAt: string;
  updatedAt: string;
  status: TicketStatus;
  unread: boolean; // mensagem do cliente ainda não vista no painel
  name: string;
  email: string;
  code?: string; // rastreio ou pedido informado pelo cliente
  topic?: string; // pergunta frequente que ele leu antes de chamar
  seenAt?: string; // última vez que o cliente estava com a conversa aberta
  messages: TicketMessage[];
};

export const MAX_MESSAGES = 300;
export const cleanText = (v: unknown, max: number) => String(v ?? '').replace(/\r\n?/g, '\n').replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, ' ').replace(/\n{4,}/g, '\n\n\n').trim().slice(0, max);
export const newMessage = (from: TicketMessage['from'], text: string): TicketMessage => ({ id: crypto.randomBytes(6).toString('hex'), from, text, at: new Date().toISOString() });

type Row = { doc: string };
const parse = (r: Row) => JSON.parse(r.doc) as Ticket;

export const Tickets = {
  list: async (limit = 500) => (await db.all<Row>('SELECT doc FROM tickets ORDER BY updated_at DESC LIMIT ?', limit)).map(parse),
  unread: async () => Number((await db.get<{ n: number }>('SELECT COUNT(*) AS n FROM tickets WHERE unread = 1'))?.n ?? 0),
  get: async (id: string) => { const r = await db.get<Row>('SELECT doc FROM tickets WHERE id = ?', id); return r ? parse(r) : undefined; },
  create: async (t: Pick<Ticket, 'name' | 'email' | 'code' | 'topic'>, text: string): Promise<Ticket> => {
    const now = new Date().toISOString();
    const base = { ...t, token: crypto.randomBytes(24).toString('base64url'), createdAt: now, updatedAt: now, status: 'open' as const, unread: true, messages: [newMessage('client', text)] };
    for (;;) {
      const ticket: Ticket = { id: `SAC${String(crypto.randomInt(0, 100_000_000)).padStart(8, '0')}`, ...base };
      if (await db.run('INSERT OR IGNORE INTO tickets (id, updated_at, unread, doc) VALUES (?, ?, 1, ?)', ticket.id, now, JSON.stringify(ticket))) return ticket;
    }
  },
  /** Lê e muda na mesma transação. `fn` devolve o que muda, ou null para não mexer. */
  change: (id: string, fn: (cur: Ticket) => Partial<Ticket> | null): Promise<{ ticket: Ticket; changed: boolean } | null> =>
    tx(async () => {
      const cur = await Tickets.get(id);
      if (!cur) return null;
      const patch = fn(cur);
      if (!patch) return { ticket: cur, changed: false };
      const next = { ...cur, ...patch };
      await db.run('UPDATE tickets SET updated_at = ?, unread = ?, doc = ? WHERE id = ?', next.updatedAt, next.unread ? 1 : 0, JSON.stringify(next), id);
      return { ticket: next, changed: true };
    }),
  remove: (id: string) => db.run('DELETE FROM tickets WHERE id = ?', id),
};

export function tokenOk(t: Ticket, token: unknown) {
  const a = Buffer.from(String(token ?? '')), b = Buffer.from(t.token);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

/** O que o cliente recebe da própria conversa. */
export const forClient = (t: Ticket) => ({ id: t.id, name: t.name, closed: t.status === 'closed', messages: t.messages });
