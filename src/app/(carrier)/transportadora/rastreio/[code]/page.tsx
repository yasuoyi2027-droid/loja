import { CarrierLink as Link } from '@/components/carrier/link';
import type { Metadata } from 'next';
import {
  AlertTriangle, BadgeCheck, Ban, Boxes, CalendarClock, Check, ChevronRight, CircleDot, ClipboardList, Clock, FileText, Mail, MapPin, MapPinned,
  MessageCircle, PackageCheck, PackagePlus, PackageSearch, Truck, Warehouse, type LucideIcon,
} from 'lucide-react';
import { getConfig } from '@/lib/page-data';
import { lookupTracking, type TrackData } from '@/lib/track';
import { CARRIER_STEPS, carrierStep, deliveryTerm, isValidRnCode, looksLikeRnCode, normalizeCode } from '@/lib/tracking';
import { CopyCode, TrackActions, TrackSearch } from '@/components/carrier/client';
import { carrierContacts } from '@/lib/site';

export const dynamic = 'force-dynamic';

const readCode = (raw: string) => {
  try { return normalizeCode(decodeURIComponent(raw)); } catch { return normalizeCode(raw); }
};

export async function generateMetadata({ params }: { params: Promise<{ code: string }> }): Promise<Metadata> {
  return { title: `Rastreio ${readCode((await params).code)}`, robots: { index: false, follow: false } };
}

// Datas sempre no horário de Brasília, independentemente de onde o servidor roda.
const TZ = 'America/Sao_Paulo';
const fmtDay = (iso: string) => new Date(iso).toLocaleDateString('pt-BR', { timeZone: TZ, day: '2-digit', month: '2-digit', year: 'numeric' });
const fmtHour = (iso: string) => new Date(iso).toLocaleTimeString('pt-BR', { timeZone: TZ, hour: '2-digit', minute: '2-digit' });
const fmtFull = (iso: string) => `${fmtDay(iso)} às ${fmtHour(iso)}`;

const STEP_ICONS: LucideIcon[] = [ClipboardList, Boxes, Truck, MapPinned, PackageCheck];

function eventIcon(status: string): LucideIcon {
  const s = status.toLowerCase();
  if (/cancel/.test(s)) return Ban;
  if (/entregue/.test(s)) return PackageCheck;
  if (/sa[ií](da|u) para entrega/.test(s)) return MapPinned;
  if (/tr[aâ]nsito/.test(s)) return Truck;
  if (/chegada|hub|base|centro/.test(s) && !/prepara/.test(s)) return Warehouse;
  if (/postad/.test(s)) return PackagePlus;
  if (/nota fiscal/.test(s)) return FileText;
  if (/prepara/.test(s)) return Boxes;
  if (/pagamento/.test(s)) return BadgeCheck;
  if (/pedido recebido/.test(s)) return ClipboardList;
  return CircleDot;
}

type Tone = 'blue' | 'amber' | 'emerald' | 'rose';
const PILL: Record<Tone, string> = {
  blue: 'bg-rn-light text-rn-dark ring-rn/20',
  amber: 'bg-amber-50 text-amber-800 ring-amber-600/20',
  emerald: 'bg-emerald-50 text-emerald-800 ring-emerald-600/20',
  rose: 'bg-rose-50 text-rose-800 ring-rose-600/20',
};
const DOT: Record<Tone, string> = { blue: 'bg-rn', amber: 'bg-amber-500', emerald: 'bg-emerald-500', rose: 'bg-rose-500' };

function headline(d: TrackData, step: number): { tone: Tone; pill: string; title: string; text: string } {
  const last = d.events[d.events.length - 1];
  switch (d.status) {
    case 'pix_pending':
      return { tone: 'amber', pill: 'Aguardando liberação', title: 'Pedido registrado', text: 'O código já está ativo. A encomenda é liberada para preparação assim que a loja confirmar o pagamento.' };
    case 'paid':
      return { tone: 'blue', pill: 'Em preparação', title: last && !/pagamento|pedido recebido/i.test(last.status) ? last.status : 'Encomenda em preparação', text: 'Pagamento confirmado. A encomenda está sendo separada e embalada para a postagem.' };
    case 'delivered':
      return { tone: 'emerald', pill: 'Entregue', title: 'Encomenda entregue', text: d.deliveredAt ? `Entrega concluída em ${fmtFull(d.deliveredAt)}.` : 'A entrega foi concluída.' };
    case 'canceled':
      return { tone: 'rose', pill: 'Cancelado', title: 'Envio cancelado', text: 'Este pedido foi cancelado e não será transportado. Em caso de dúvida, fale com o atendimento.' };
    default:
      return {
        tone: 'blue',
        pill: step === 3 ? 'Saiu para entrega' : 'Em transporte',
        title: d.carrierStatus || (last && !/pagamento|pedido recebido/i.test(last.status) ? last.status : 'Encomenda em transporte'),
        text: step === 3 ? 'A encomenda está com o entregador, a caminho do endereço de destino.' : 'A encomenda foi postada e está a caminho do destino.',
      };
  }
}

export default async function TrackPage({ params }: { params: Promise<{ code: string }> }) {
  const code = readCode((await params).code);
  const data = await lookupTracking(code);
  const cfg = await getConfig();
  const { wa, email } = carrierContacts(cfg);

  return (
    <main>
      <div className="bg-white border-b border-slate-200">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-4 flex flex-col md:flex-row md:items-center gap-3 md:gap-6">
          <nav className="flex items-center gap-1.5 text-[13px] text-slate-500 min-w-0" aria-label="Você está em">
            <Link href="/transportadora" className="hover:text-rn-navy">Início</Link>
            <ChevronRight className="w-3.5 h-3.5 shrink-0" />
            <span className="text-rn-navy font-semibold">Rastreamento</span>
          </nav>
          <div className="md:ml-auto w-full md:w-[380px]"><TrackSearch key={code} initial={code} size="md" /></div>
        </div>
      </div>

      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-6 sm:py-10">
        {!data ? <NotFound code={code} wa={wa} email={email} /> : <Result data={data} code={code} wa={wa} email={email} />}
      </div>
    </main>
  );
}

function NotFound({ code, wa, email }: { code: string; wa: string; email: string }) {
  const typo = looksLikeRnCode(code) && !isValidRnCode(code);
  return (
    <div className="max-w-xl mx-auto bg-white rounded-2xl ring-1 ring-slate-200/80 p-6 sm:p-8 text-center">
      <span className="mx-auto w-14 h-14 rounded-2xl bg-amber-50 text-amber-600 flex items-center justify-center">
        {typo ? <AlertTriangle className="w-7 h-7" /> : <PackageSearch className="w-7 h-7" />}
      </span>
      <h1 className="mt-4 text-[22px] font-extrabold tracking-tight text-rn-navy">{typo ? 'Este código não confere' : 'Não encontramos este código'}</h1>
      <p className="mt-1 font-mono text-[15px] text-slate-700 break-all">{code}</p>
      <p className="mt-3 text-[14px] text-slate-600 leading-relaxed">
        {typo
          ? 'O código de rastreio tem 12 caracteres: RN seguido de 10 números. Algum número foi digitado errado ou ficou faltando. Confira no e-mail do pedido e tente de novo.'
          : 'Confira se digitou o código completo, igual ao do e-mail do pedido. O número do pedido (começa com AS) também funciona.'}
      </p>
      <div className="mt-6 flex flex-col sm:flex-row gap-2 justify-center">
        <Link href="/transportadora#rastrear" className="h-11 px-5 rounded-lg bg-rn hover:bg-rn-dark text-white text-[14px] font-semibold flex items-center justify-center">Tentar outro código</Link>
        {wa
          ? <a href={`https://wa.me/${wa}`} target="_blank" rel="noreferrer" className="h-11 px-5 rounded-lg border border-slate-300 text-[14px] font-semibold text-slate-700 hover:bg-slate-50 flex items-center justify-center gap-2"><MessageCircle className="w-4 h-4" /> Falar com o atendimento</a>
          : email && <a href={`mailto:${email}`} className="h-11 px-5 rounded-lg border border-slate-300 text-[14px] font-semibold text-slate-700 hover:bg-slate-50 flex items-center justify-center gap-2"><Mail className="w-4 h-4" /> Falar com o atendimento</a>}
      </div>
    </div>
  );
}

function Result({ data, code, wa, email }: { data: TrackData; code: string; wa: string; email: string }) {
  const step = carrierStep(data.status, data.events);
  const head = headline(data, step);
  const events = [...data.events].reverse();
  const last = events[0];
  const shown = data.trackingCode || code;
  const canceled = data.status === 'canceled';
  const delivered = data.status === 'delivered';
  const term = data.deadline && data.status === 'shipped' ? deliveryTerm(data.events, data.maxDays, data.until ?? undefined) : null;
  const bar = delivered ? 'bg-emerald-500' : 'bg-rn';

  const facts: { Icon: LucideIcon; label: string; value: string; note?: string }[] = [];
  if (data.destination) facts.push({ Icon: MapPin, label: 'Destino', value: data.destination });
  if (data.createdAt) facts.push({ Icon: ClipboardList, label: 'Registrado em', value: fmtFull(data.createdAt) });
  if (!canceled) facts.push({ Icon: PackagePlus, label: 'Postado em', value: data.postedAt ? fmtFull(data.postedAt) : 'Aguardando postagem' });
  if (delivered && data.deliveredAt) facts.push({ Icon: PackageCheck, label: 'Entregue em', value: fmtFull(data.deliveredAt) });
  else if (data.deadline) facts.push({ Icon: CalendarClock, label: 'Entrega até', value: fmtDay(data.deadline), note: data.until ? 'data informada na compra' : `prazo máximo de ${data.maxDays} dias após a postagem` });
  else if (!canceled && !delivered) facts.push({ Icon: CalendarClock, label: 'Prazo máximo', value: `${data.maxDays} dias`, note: 'contados a partir da postagem' });
  if (last) facts.push({ Icon: Clock, label: 'Última atualização', value: fmtFull(last.date) });

  return (
    <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_340px] gap-5 items-start">
      <div className="space-y-5 min-w-0">
        {/* Situação */}
        <section className="bg-white rounded-2xl ring-1 ring-slate-200/80 overflow-hidden">
          <div className="p-4 sm:p-7">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="text-[11.5px] font-semibold uppercase tracking-[0.12em] text-slate-500">Código de rastreio</div>
                <div className="mt-1 flex items-center gap-3 flex-wrap">
                  <span className="font-mono text-[22px] sm:text-[26px] font-bold tracking-wide text-rn-navy break-all">{shown}</span>
                  <CopyCode code={shown} />
                </div>
              </div>
              <span className={`inline-flex items-center gap-2 h-8 px-3 rounded-full text-[13px] font-semibold ring-1 ring-inset ${PILL[head.tone]}`}>
                <span className={`w-2 h-2 rounded-full ${DOT[head.tone]}`} /> {head.pill}
              </span>
            </div>

            <h1 className="mt-6 text-[22px] sm:text-[26px] font-extrabold tracking-tight text-rn-navy leading-tight">{head.title}</h1>
            <p className="mt-1.5 text-[14.5px] text-slate-600 leading-relaxed max-w-2xl">{head.text}</p>

            {!canceled && (
              <ol className="mt-8 grid grid-cols-5" aria-label="Etapas da entrega">
                {CARRIER_STEPS.map((label, i) => {
                  const done = i < step || delivered;
                  const current = i === step && !delivered;
                  const Ico = STEP_ICONS[i];
                  return (
                    <li key={label} className="relative flex flex-col items-center text-center" aria-current={i === step ? 'step' : undefined}>
                      {i > 0 && <span className={`absolute top-[17px] right-1/2 w-full h-[3px] ${i <= step ? bar : 'bg-slate-200'}`} />}
                      <span className={`relative z-10 w-9 h-9 rounded-full flex items-center justify-center ring-4 ring-white ${done ? `${bar} text-white` : current ? 'bg-rn text-white shadow-[0_0_0_7px_rgba(18,87,224,.16)]' : 'bg-slate-100 text-slate-400'}`}>
                        {done ? <Check className="w-4 h-4" strokeWidth={3} /> : <Ico className="w-4 h-4" />}
                      </span>
                      <span className={`mt-2.5 px-0.5 text-[10px] sm:text-[13px] leading-tight ${done || current ? 'font-semibold text-rn-navy' : 'text-slate-400'}`}>{label}</span>
                    </li>
                  );
                })}
              </ol>
            )}
          </div>
          {term && (
            <div className="px-4 sm:px-7 py-4 border-t border-slate-100 bg-slate-50/70">
              <div className="flex items-baseline justify-between gap-3 text-[13.5px]">
                <span className="font-semibold text-rn-navy">{term.late ? 'Prazo máximo encerrado' : `Dia ${term.day} de ${term.total} do prazo`}</span>
                <span className="text-slate-600 text-right">{term.late ? 'terminou em' : 'entrega até'} {fmtDay(new Date(term.limit).toISOString())}</span>
              </div>
              <div className="mt-2.5 h-1.5 rounded-full bg-slate-200 overflow-hidden" role="progressbar" aria-label="Dias do prazo de entrega" aria-valuemin={0} aria-valuemax={term.total} aria-valuenow={term.day}>
                <div className={`h-full rounded-full ${term.late ? 'bg-amber-500' : 'bg-rn'}`} style={{ width: `${(term.day / term.total) * 100}%` }} />
              </div>
              <p className="mt-2 text-[12.5px] text-slate-500 leading-relaxed">{term.late ? 'Fale com o nosso atendimento para verificarmos a sua encomenda.' : 'Dias corridos desde a postagem. A encomenda pode chegar antes.'}</p>
            </div>
          )}
          {data.status === 'pix_pending' && (
            <div className="px-5 sm:px-7 py-3.5 bg-amber-50 border-t border-amber-100 text-[13px] text-amber-900 flex items-start gap-2.5">
              <Clock className="w-4 h-4 mt-0.5 shrink-0" /> Aguardando a confirmação do pagamento. Ainda não há encomenda em transporte.
            </div>
          )}
        </section>

        {/* Histórico */}
        <section className="bg-white rounded-2xl ring-1 ring-slate-200/80 p-5 sm:p-7">
          <div className="flex items-baseline justify-between gap-3">
            <h2 className="text-[17px] font-bold text-rn-navy">Histórico de movimentações</h2>
            <span className="text-[12.5px] text-slate-500">{events.length} {events.length === 1 ? 'registro' : 'registros'}</span>
          </div>
          <ol className="mt-6">
            {events.map((e, i) => {
              const Ico = eventIcon(e.status);
              const first = i === 0;
              return (
                <li key={`${e.date}-${e.status}`} className="relative flex gap-4 pb-6 last:pb-0">
                  {i < events.length - 1 && <span className="absolute left-[19px] top-10 bottom-0 w-px bg-slate-200" />}
                  <span className={`relative z-10 w-10 h-10 rounded-full flex items-center justify-center shrink-0 ${first ? (delivered ? 'bg-emerald-500 text-white' : canceled ? 'bg-rose-500 text-white' : 'bg-rn text-white') : 'bg-slate-100 text-slate-500'}`}>
                    <Ico className="w-[18px] h-[18px]" />
                  </span>
                  <div className="min-w-0 pt-0.5">
                    <div className={`text-[15px] leading-snug ${first ? 'font-bold text-rn-navy' : 'font-semibold text-slate-700'}`}>{e.status}</div>
                    <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[13px] text-slate-500">
                      <span className="tabular-nums">{fmtDay(e.date)} · {fmtHour(e.date)}</span>
                      {e.location && <span className="inline-flex items-center gap-1"><MapPin className="w-3.5 h-3.5" /> {e.location}</span>}
                    </div>
                  </div>
                </li>
              );
            })}
          </ol>
          <p className="mt-6 pt-4 border-t border-slate-100 text-[12.5px] text-slate-500 leading-relaxed">
            Horários de Brasília. Novas etapas aparecem aqui assim que são registradas.
          </p>
        </section>
      </div>

      {/* Lateral */}
      <aside className="space-y-5 lg:sticky lg:top-[84px]">
        <section className="bg-white rounded-2xl ring-1 ring-slate-200/80 p-5">
          <h2 className="text-[15px] font-bold text-rn-navy">Dados da entrega</h2>
          <dl className="mt-4 space-y-4">
            {facts.map((f) => (
              <div key={f.label} className="flex gap-3">
                <span className="w-9 h-9 rounded-lg bg-slate-100 text-slate-500 flex items-center justify-center shrink-0"><f.Icon className="w-[18px] h-[18px]" /></span>
                <div className="min-w-0">
                  <dt className="text-[12px] text-slate-500">{f.label}</dt>
                  <dd className="text-[14px] font-semibold text-rn-navy">{f.value}</dd>
                  {f.note && <dd className="text-[12px] text-slate-500">{f.note}</dd>}
                </div>
              </div>
            ))}
          </dl>
          <div className="mt-5 pt-5 border-t border-slate-100"><TrackActions /></div>
        </section>

        <section className="bg-rn-navy text-white rounded-2xl p-5">
          <h2 className="text-[15px] font-bold">Precisa de ajuda?</h2>
          <p className="mt-1 text-[13px] text-white/70 leading-relaxed">Informe o código <span className="font-mono text-white">{shown}</span> ao atendimento.</p>
          <div className="mt-4 space-y-2">
            {wa && <a href={`https://wa.me/${wa}?text=${encodeURIComponent(`Olá! Preciso de ajuda com a encomenda ${shown}.`)}`} target="_blank" rel="noreferrer" className="h-10 rounded-lg bg-white text-rn-navy text-[13.5px] font-semibold flex items-center justify-center gap-2 hover:bg-slate-100"><MessageCircle className="w-4 h-4" /> WhatsApp</a>}
            {email && <a href={`mailto:${email}?subject=${encodeURIComponent(`Encomenda ${shown}`)}`} className="h-10 rounded-lg ring-1 ring-white/30 text-[13.5px] font-semibold flex items-center justify-center gap-2 hover:bg-white/10"><Mail className="w-4 h-4" /> E-mail</a>}
            <Link href="/transportadora#duvidas" className="block text-center text-[13px] text-white/70 hover:text-white pt-1">Ver dúvidas frequentes</Link>
          </div>
        </section>
      </aside>
    </div>
  );
}
