import { HomeClient } from '@/components/HomeClient';
import { ShopFooter } from '@/components/ShopFooter';
import { DB } from '@/lib/db';

export const dynamic = 'force-dynamic';

export default function HomePage() {
  const reviews = DB.reviews.get();
  const r = reviews.items[0];
  return (
    <HomeClient
      rating={reviews.rating}
      total={reviews.total}
      sold={reviews.sold}
      review={r ? { user: r.user, text: r.text, variation: r.variation } : null}
      footer={<ShopFooter />}
    />
  );
}
