import { NextResponse } from 'next/server';
import { DB } from '@/lib/db';
import { ironpayReady } from '@/lib/ironpay';

export const dynamic = 'force-dynamic';

/** Parte pública da configuração (nenhum segredo). Usada pelos pixels e pelo checkout. */
export async function GET() {
  const cfg = await DB.config.get();
  return NextResponse.json({
    pixel: { metaId: cfg.pixel.metaId, tiktokId: cfg.pixel.tiktokId, events: cfg.pixel.events },
    payments: { pix: cfg.gateway.pixEnabled, card: cfg.gateway.cardEnabled, cardForm: ironpayReady(cfg) },
    carrier: { name: cfg.carrier.name, totalDays: cfg.carrier.totalDays },
  });
}
