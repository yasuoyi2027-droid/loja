'use client';
import { useEffect, useState } from 'react';
import { pixelOptedOut, setPixelOptOut } from '@/lib/pixel';

export function PixelOptOut() {
  const [off, setOff] = useState<boolean | null>(null);
  useEffect(() => setOff(pixelOptedOut()), []);
  if (off === null) return null;
  return (
    <div className="border rounded-lg p-3 not-italic">
      <div className="text-[13px] text-ink">{off ? 'A medição de anúncios está desligada neste aparelho.' : 'A medição de anúncios está ligada neste aparelho.'}</div>
      <button onClick={() => { setPixelOptOut(!off); window.location.reload(); }} className="mt-2 border border-brand text-brand font-semibold text-[13px] px-4 py-2 rounded">
        {off ? 'Ligar de novo' : 'Desligar neste aparelho'}
      </button>
    </div>
  );
}
