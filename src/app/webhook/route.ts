import { NextResponse } from 'next/server';
import { paradiseNotice } from '@/lib/payment-notice';

export const maxDuration = 60;

// Endereço curto, cadastrado no painel da Paradise.
export const POST = paradiseNotice;
export const GET = () => NextResponse.json({ ok: true });
