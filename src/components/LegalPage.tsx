import { TopBar } from './TopBar';
import { BottomNav } from './BottomNav';
import { ShopFooter } from './ShopFooter';

export function LegalPage({ title, updated, children }: { title: string; updated?: string; children: React.ReactNode }) {
  return (
    <>
      <TopBar />
      <main className="bg-[#f5f5f5] min-h-[100svh] pb-20">
        <article className="bg-white px-4 py-5 text-[14px] leading-relaxed text-ink">
          <h1 className="text-[20px] font-extrabold leading-tight">{title}</h1>
          {updated && <p className="text-[12px] text-ink-faint mt-1">Atualizado em {updated}</p>}
          {children}
        </article>
        <ShopFooter />
      </main>
      <BottomNav />
    </>
  );
}
export function Sec({ t, id, children }: { t: string; id?: string; children: React.ReactNode }) {
  return (
    <section id={id} className="mt-5 scroll-mt-16">
      <h2 className="text-[15px] font-bold mb-1.5">{t}</h2>
      <div className="space-y-2 text-ink-soft [&_b]:text-ink [&_ul]:list-disc [&_ul]:pl-5 [&_ul]:space-y-1 [&_a]:text-brand [&_a]:underline">{children}</div>
    </section>
  );
}
