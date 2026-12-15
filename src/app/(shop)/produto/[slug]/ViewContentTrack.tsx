'use client';
import { useEffect } from 'react';
import { useCatalog } from '@/components/ShopContext';
import { track } from '@/lib/pixel';

export function ViewContentTrack() {
  const PRODUCT = useCatalog();
  useEffect(() => {
    track('ViewContent', {
      content_ids: [PRODUCT.slug],
      content_type: 'product',
      content_name: PRODUCT.title,
      value: PRODUCT.pricePix,
      currency: 'BRL',
    });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return null;
}
