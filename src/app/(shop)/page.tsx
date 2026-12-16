import { HomeClient } from '@/components/HomeClient';
import { ShopFooter } from '@/components/ShopFooter';
import { getReviews } from '@/lib/page-data';

export const dynamic = 'force-dynamic';

export default async function HomePage() {
  const reviews = await getReviews();
  const r = reviews.items[0];
  return (
    <HomeClient
      rating={reviews.rating}
      total={reviews.total}
      sold={reviews.sold}
      source={reviews.sourceName}
      review={r ? { user: r.user, text: r.text, variation: r.variation } : null}
      footer={<ShopFooter />}
    />
  );
}
