import Link from 'next/link';
import { notFound } from 'next/navigation';
import { TopBar } from '@/components/TopBar';
import { RatingSource } from '@/components/RatingSource';
import { ReviewList } from '@/components/ReviewList';
import { getCatalog, getReviews } from '@/lib/page-data';
import { fmtCount, fmtRating } from '@/lib/format';

export const dynamic = 'force-dynamic';

export const metadata = { title: 'Avaliações do produto' };

export default async function AvaliacoesPage({ params }: { params: Promise<{ slug: string }> }) {
  const PRODUCT = await getCatalog();
  if ((await params).slug !== PRODUCT.slug) notFound();
  const reviews = await getReviews();
  const full = Math.round(reviews.rating);

  return (
    <>
      <TopBar />
      <main className="bg-[#f5f5f5] min-h-screen pb-10">
        <div className="sticky top-[49px] z-20 bg-white hairline py-3 text-center font-bold">Avaliações do produto</div>

        {reviews.total > 0 && (
          <section className="bg-white p-4 flex gap-4 items-center">
            <div className="text-[38px] font-extrabold text-brand leading-none">{fmtRating(reviews.rating)}</div>
            <div>
              <div className="text-[#f5c518] tracking-tighter text-[16px] leading-none">{'★'.repeat(full)}<span className="text-gray-300">{'★'.repeat(5 - full)}</span></div>
              <div className="text-[12px] text-ink-soft mt-1">{fmtCount(reviews.total)} avaliações{reviews.sold ? ` · ${reviews.sold} vendidos` : ''}</div>
              <RatingSource name={reviews.sourceName} url={reviews.sourceUrl} className="mt-1" />
            </div>
          </section>
        )}

        {reviews.items.length > 0 ? (
          <ReviewList items={reviews.items} />
        ) : (
          <div className="bg-white mt-2 p-8 text-center text-[13px] text-ink-soft">Este produto ainda não tem avaliações publicadas.</div>
        )}

        <div className="p-3">
          <Link href={`/produto/${PRODUCT.slug}`} className="block text-center bg-brand text-white font-bold text-[14px] py-3 rounded-lg">Ver o produto</Link>
        </div>
      </main>
    </>
  );
}
