import {
  BadgeCheck, Boxes, CalendarClock, ChevronDown, ClipboardList, Mail, MapPin, MapPinned, MessageCircle, PackageCheck, PackageSearch, Phone, Route, Truck,
} from 'lucide-react';
import { getConfig } from '@/lib/page-data';
import { TRACKING_STAGES } from '@/lib/tracking';
import { TrackSearch } from '@/components/carrier/client';
import { carrierContacts } from '@/lib/site';
import { fmtPhone } from '@/lib/validators';

export const dynamic = 'force-dynamic';

export default async function CarrierHome() {
  const cfg = await getConfig();
  const { name, totalDays: days } = cfg.carrier;
  const store = cfg.store.name;
  const { wa, phone, email } = carrierContacts(cfg);
  const address = cfg.carrier.address;

  const facts = [
    { Icon: CalendarClock, big: `Até ${days} dias`, small: 'prazo máximo, contado a partir da postagem' },
    { Icon: MapPinned, big: 'Todo o Brasil', small: 'entregas em todos os estados' },
    { Icon: Route, big: `${TRACKING_STAGES.length} etapas`, small: 'acompanhadas do pedido até a sua porta' },
  ];

  const phases = [
    { Icon: BadgeCheck, title: 'Registro', text: 'A loja registra o pedido e o código de rastreio é gerado na hora. Com o pagamento confirmado, a encomenda é liberada.', stages: TRACKING_STAGES.slice(0, 2) },
    { Icon: Boxes, title: 'Preparação', text: 'Separação, conferência, embalagem e emissão da nota fiscal no centro de distribuição.', stages: TRACKING_STAGES.slice(2, 5) },
    { Icon: Truck, title: 'Transporte', text: 'A encomenda viaja até o centro regional e, de lá, para a base que atende a sua cidade.', stages: TRACKING_STAGES.slice(5, 9) },
    { Icon: PackageCheck, title: 'Entrega', text: 'A encomenda sai para o endereço informado e é entregue ao destinatário.', stages: TRACKING_STAGES.slice(9) },
  ];

  const glossary = [
    { s: 'Pedido recebido', d: 'O pedido foi registrado e o código de rastreio já existe. Ainda não há encomenda em transporte.' },
    { s: 'Pagamento confirmado', d: 'A loja confirmou o pagamento e liberou o pedido para separação.' },
    { s: 'Objeto postado', d: 'A encomenda entrou na rede de transporte. É a partir daqui que o prazo de entrega conta.' },
    { s: 'Em trânsito', d: 'A encomenda está viajando entre centros de distribuição. Em trechos longos pode passar alguns dias sem nova movimentação.' },
    { s: 'Saída para entrega', d: 'A encomenda está com o entregador, a caminho do endereço.' },
    { s: 'Objeto entregue', d: 'A entrega foi concluída no endereço informado.' },
  ];

  const faq = [
    { q: 'Onde encontro o código de rastreio?', a: `Ele é gerado junto com o pedido. Aparece na página de confirmação da compra e nos e-mails de pagamento confirmado e de envio. Começa com RN e tem 12 caracteres (RN + 10 números).` },
    { q: 'Posso rastrear pelo número do pedido?', a: `Pode. Digite no campo de rastreio o número do pedido da ${store} (começa com AS).` },
    { q: 'Quando o prazo começa a contar?', a: `A partir da movimentação “Objeto postado”. O prazo máximo é de ${days} dias corridos.` },
    { q: 'O rastreio não atualizou. É normal?', a: 'Sim. Só aparecem movimentações registradas de fato, e entre um centro de distribuição e outro a encomenda pode ficar alguns dias sem novidade.' },
    { q: 'Não vou estar em casa no dia da entrega. E agora?', a: 'Fale com o atendimento informando o código de rastreio para combinar a entrega.' },
    { q: 'Minha encomenda passou do prazo.', a: 'Fale com o atendimento com o código de rastreio em mãos. Verificamos a situação e damos retorno.' },
  ];

  return (
    <main>
      {/* Rastrear */}
      <section id="rastrear" className="carrier-hero text-white scroll-mt-16">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 pt-12 pb-24 sm:pt-20 sm:pb-32 flex items-center justify-between gap-10">
          <div className="max-w-2xl min-w-0">
            <span className="inline-flex items-center gap-2 text-[12px] font-semibold uppercase tracking-[0.14em] text-white/70">
              <PackageSearch className="w-4 h-4" /> Rastreamento de encomendas
            </span>
            <h1 className="mt-4 text-[34px] leading-[1.08] sm:text-[52px] font-extrabold tracking-tight">Onde está a sua encomenda?</h1>
            <p className="mt-4 text-[16px] sm:text-[18px] text-white/75 leading-relaxed max-w-xl">
              Digite o código de rastreio e veja cada movimentação, com data, hora e local.
            </p>
            <div className="mt-8 max-w-xl">
              <TrackSearch />
              <p className="mt-3 text-[13px] text-white/60">O código começa com <span className="font-mono text-white/85">RN</span> e está no e-mail do seu pedido. O número do pedido também funciona.</p>
            </div>
          </div>
          {/* ilustração decorativa da rota (não representa nenhuma encomenda) */}
          <div className="hidden lg:block relative w-[420px] h-[300px] shrink-0" aria-hidden="true">
            <svg viewBox="0 0 420 300" className="absolute inset-0 w-full h-full">
              <path d="M50 236 C 150 236, 120 150, 210 150 S 280 64, 370 64" fill="none" stroke="rgba(255,255,255,.32)" strokeWidth="2" strokeDasharray="5 9" strokeLinecap="round" />
            </svg>
            {[
              { x: 50, y: 236, Icon: Boxes, label: 'Postagem', on: false },
              { x: 210, y: 150, Icon: Truck, label: 'Transporte', on: true },
              { x: 370, y: 64, Icon: MapPin, label: 'Entrega', on: false },
            ].map((n) => (
              <div key={n.label} className="absolute -translate-x-1/2 -translate-y-1/2 flex flex-col items-center" style={{ left: n.x, top: n.y }}>
                <span className={`rounded-2xl flex items-center justify-center ${n.on ? 'w-[72px] h-[72px] bg-rn shadow-[0_0_0_10px_rgba(18,87,224,.22),0_20px_40px_-10px_rgba(18,87,224,.8)]' : 'w-14 h-14 bg-white/10 ring-1 ring-white/20'}`}>
                  <n.Icon className={n.on ? 'w-8 h-8' : 'w-6 h-6 text-white/85'} />
                </span>
                <span className="absolute top-full mt-2.5 text-[12px] font-medium text-white/60 whitespace-nowrap">{n.label}</span>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Números */}
      <section className="max-w-6xl mx-auto px-4 sm:px-6 -mt-12 sm:-mt-14 relative">
        <div className="bg-white rounded-2xl shadow-[0_10px_40px_-12px_rgba(7,26,53,.25)] ring-1 ring-slate-200/70 grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-slate-100">
          {facts.map((f) => (
            <div key={f.big} className="flex items-center gap-4 p-5 sm:p-6">
              <span className="w-11 h-11 rounded-xl bg-rn-light text-rn flex items-center justify-center shrink-0"><f.Icon className="w-5 h-5" /></span>
              <div>
                <div className="text-[19px] font-extrabold tracking-tight text-rn-navy">{f.big}</div>
                <div className="text-[13px] text-slate-500 leading-snug">{f.small}</div>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Como funciona */}
      <section id="como-funciona" className="max-w-6xl mx-auto px-4 sm:px-6 pt-16 sm:pt-20 scroll-mt-20">
        <h2 className="text-[26px] sm:text-[30px] font-extrabold tracking-tight text-rn-navy">Como funciona a entrega</h2>
        <p className="text-[15px] text-slate-600 mt-2 max-w-2xl">Do registro do pedido até a sua porta, em quatro fases. Cada etapa entra no rastreio com data e hora quando acontece.</p>
        <ol className="mt-8 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {phases.map((p, i) => (
            <li key={p.title} className="bg-white rounded-2xl ring-1 ring-slate-200/80 p-5 flex flex-col">
              <div className="flex items-center justify-between">
                <span className="w-11 h-11 rounded-xl bg-rn-navy text-white flex items-center justify-center"><p.Icon className="w-5 h-5" /></span>
                <span className="text-[13px] font-bold text-slate-300 tabular-nums">0{i + 1}</span>
              </div>
              <h3 className="mt-4 text-[16px] font-bold text-rn-navy">{p.title}</h3>
              <p className="mt-1 text-[13.5px] text-slate-600 leading-relaxed">{p.text}</p>
              <ul className="mt-4 pt-4 border-t border-slate-100 space-y-1.5">
                {p.stages.map((s) => (
                  <li key={s} className="flex items-start gap-2 text-[12.5px] text-slate-500"><span className="mt-[6px] w-1.5 h-1.5 rounded-full bg-rn shrink-0" />{s}</li>
                ))}
              </ul>
            </li>
          ))}
        </ol>
        <p className="text-[12.5px] text-slate-500 mt-4">As etapas acima são o caminho típico; a ordem pode variar conforme a rota.</p>
      </section>

      {/* Status */}
      <section id="status" className="max-w-6xl mx-auto px-4 sm:px-6 pt-16 sm:pt-20 scroll-mt-20">
        <div className="grid grid-cols-1 lg:grid-cols-[1fr_1.6fr] gap-8 lg:gap-12">
          <div>
            <h2 className="text-[26px] sm:text-[30px] font-extrabold tracking-tight text-rn-navy">O que significa cada status</h2>
            <p className="text-[15px] text-slate-600 mt-2">Os principais avisos que aparecem no rastreio e o que cada um quer dizer.</p>
            <div className="mt-6 hidden lg:flex items-center gap-3 text-[13px] text-slate-500">
              <ClipboardList className="w-5 h-5 text-rn" /> O histórico completo fica na página do seu código.
            </div>
          </div>
          <dl className="bg-white rounded-2xl ring-1 ring-slate-200/80 divide-y divide-slate-100">
            {glossary.map((g) => (
              <div key={g.s} className="p-5 sm:grid sm:grid-cols-[190px_1fr] sm:gap-4">
                <dt className="text-[14px] font-bold text-rn-navy">{g.s}</dt>
                <dd className="text-[13.5px] text-slate-600 leading-relaxed mt-1 sm:mt-0">{g.d}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      {/* Dúvidas */}
      <section id="duvidas" className="max-w-3xl mx-auto px-4 sm:px-6 pt-16 sm:pt-20 scroll-mt-20">
        <h2 className="text-[26px] sm:text-[30px] font-extrabold tracking-tight text-rn-navy text-center">Dúvidas frequentes</h2>
        <div className="mt-8 bg-white rounded-2xl ring-1 ring-slate-200/80 divide-y divide-slate-100">
          {faq.map((f) => (
            <details key={f.q} className="group">
              <summary className="flex items-center justify-between gap-4 cursor-pointer list-none p-5 text-[15px] font-semibold text-rn-navy [&::-webkit-details-marker]:hidden">
                {f.q}
                <ChevronDown className="w-5 h-5 text-slate-400 shrink-0 transition-transform group-open:rotate-180" />
              </summary>
              <p className="px-5 pb-5 -mt-1 text-[14px] text-slate-600 leading-relaxed">{f.a}</p>
            </details>
          ))}
        </div>
      </section>

      {/* Atendimento */}
      <section id="atendimento" className="max-w-6xl mx-auto px-4 sm:px-6 py-16 sm:py-20 scroll-mt-20">
        <div className="bg-rn-navy rounded-3xl px-6 py-10 sm:px-12 sm:py-12 text-white flex flex-col lg:flex-row lg:items-center gap-8">
          <div className="flex-1">
            <h2 className="text-[24px] sm:text-[28px] font-extrabold tracking-tight">Precisa falar com a gente?</h2>
            <p className="mt-2 text-[15px] text-white/70 max-w-xl">Tenha o código de rastreio em mãos. Com ele o atendimento localiza a sua encomenda na hora.</p>
            {(phone || address) && (
              <ul className="mt-5 space-y-2 text-[14px] text-white/85">
                {phone && <li><a href={`tel:+55${phone}`} className="inline-flex items-center gap-2 hover:text-white"><Phone className="w-4 h-4 shrink-0 text-white/55" /> {fmtPhone(phone)}</a></li>}
                {address && <li className="flex items-start gap-2"><MapPin className="w-4 h-4 shrink-0 mt-0.5 text-white/55" /> {address}</li>}
              </ul>
            )}
          </div>
          <div className="flex flex-col sm:flex-row gap-3">
            {wa && (
              <a href={`https://wa.me/${wa}`} target="_blank" rel="noreferrer" className="h-12 px-6 rounded-xl bg-white text-rn-navy font-semibold text-[15px] flex items-center justify-center gap-2 hover:bg-slate-100">
                <MessageCircle className="w-5 h-5" /> WhatsApp
              </a>
            )}
            {email && (
              <a href={`mailto:${email}`} className={`h-12 px-6 rounded-xl font-semibold text-[15px] flex items-center justify-center gap-2 ${wa ? 'ring-1 ring-white/30 hover:bg-white/10' : 'bg-white text-rn-navy hover:bg-slate-100'}`}>
                <Mail className="w-5 h-5 shrink-0" /> <span className="truncate">{email}</span>
              </a>
            )}
            {!wa && !phone && !email && <span className="inline-flex items-center gap-2 text-[14px] text-white/70"><MapPin className="w-4 h-4" /> Canais de atendimento em breve.</span>}
          </div>
        </div>
      </section>
    </main>
  );
}
