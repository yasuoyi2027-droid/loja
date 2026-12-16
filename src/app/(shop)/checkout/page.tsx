'use client';
import { TopBar } from '@/components/TopBar';
import { useCart, FALLBACK_IMG, useAddress, currentAddress, addressComplete as isAddressComplete } from '@/lib/store';
import { ShopLink as Link } from '@/components/ShopLink';
import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { adInfo, track, onOrderPlaced } from '@/lib/pixel';
import { countVisit, visitorId } from '@/lib/visit-client';
import { priceOrder, brl, type PayMethod } from '@/lib/pricing';
import { useShop } from '@/components/ShopContext';
import { pixCheaper, priceNote, sumCoupons } from '@/data/products';
import { I } from '@/components/icons';
import { CouponSheet } from '@/components/CouponSheet';
import { CardForm, EMPTY_CARD, cardPayload } from '@/components/CardForm';
import { cardProblem, validCpf, validEmail } from '@/lib/validators';
import { deliveryText } from '@/lib/delivery';


export default function CheckoutPage() {
  const { catalog: PRODUCT, delivery, cardOn, storeName } = useShop();
  const cartItems = useCart((s) => s.items);
  const removeMany = useCart((s) => s.removeMany);
  const items = useMemo(() => cartItems.filter((i) => i.selected !== false), [cartItems]);
  const addr = useAddress(currentAddress);
  const cpf = useAddress((s) => s.cpf);
  const email = useAddress((s) => s.email);
  const setBuyer = useAddress((s) => s.setBuyer);
  const r = useRouter();

  const [hydrated, setHydrated] = useState(false);
  const [method, setMethod] = useState<PayMethod | ''>('');
  const [note, setNote] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [couponOpen, setCouponOpen] = useState(false);
  const [tried, setTried] = useState(false);
  const [shipId, setShipId] = useState('');
  const ship = delivery.find((o) => o.id === shipId) ?? delivery[0];
  const [pay, setPay] = useState({ pix: true, card: cardOn, cardForm: false });
  const [card, setCard] = useState(EMPTY_CARD); // só na memória da tela: nunca vai para o armazenamento do navegador

  // mantém método e mensagem se o cliente sair para editar o endereço e voltar
  useEffect(() => {
    try {
      const m = sessionStorage.getItem('as-pay');
      if (m === 'pix' || m === 'card') setMethod(m);
      setNote(sessionStorage.getItem('as-note') || '');
      setShipId(sessionStorage.getItem('as-ship') || '');
    } catch {}
  }, []);
  useEffect(() => {
    if (!hydrated) return;
    try {
      sessionStorage.setItem('as-pay', method);
      sessionStorage.setItem('as-note', note);
      sessionStorage.setItem('as-ship', shipId);
    } catch {}
  }, [hydrated, method, note, shipId]);

  useEffect(() => {
    setHydrated(true);
    // métodos ativos e prazo vêm do admin (parte pública da configuração)
    fetch('/api/config')
      .then((x) => x.json())
      .then((j) => {
        if (j?.payments) setPay({ pix: j.payments.pix !== false, card: j.payments.card !== false, cardForm: j.payments.cardForm === true });
      })
      .catch(() => {});
  }, []);

  // método desativado no admin sai da escolha; se só sobrou o Pix, ele já vem marcado
  useEffect(() => {
    if ((method === 'pix' && !pay.pix) || (method === 'card' && !pay.card)) setMethod('');
    else if (!method && pay.pix && !pay.card) setMethod('pix');
  }, [pay, method]);

  const lines = useMemo(() => items.map((i) => ({ sku: i.variantSku, qty: i.qty })), [items]);
  const priced = useMemo(() => priceOrder(PRODUCT, lines, method, addr.state, ship.price), [PRODUCT, lines, method, addr.state, ship.price]);
  const pixSaving = useMemo(() => {
    const a = priceOrder(PRODUCT, lines, 'card');
    const b = priceOrder(PRODUCT, lines, 'pix');
    return a && b ? a.total - b.total : 0;
  }, [PRODUCT, lines]);
  const cuponsPix = Math.min(sumCoupons(PRODUCT, 'produto'), Math.round((PRODUCT.priceOthers - PRODUCT.pricePix) * 100) / 100);

  useEffect(() => {
    if (!items.length || !priced) return;
    track('InitiateCheckout', {
      value: priced.itemsTotal,
      currency: 'BRL',
      num_items: priced.units,
      content_ids: items.map((i) => i.variantSku),
      content_type: 'product',
    });
  }, []); // eslint-disable-line

  const hasItems = items.length > 0;
  useEffect(() => { if (hasItems) countVisit('checkout'); }, [hasItems]); // vale também para quem recarrega ou volta direto no checkout

  const addressComplete = hydrated && isAddressComplete(addr);
  const buyerOk = validCpf(cpf) && validEmail(email);

  async function fazerPedido() {
    if (loading) return;
    setError('');
    setTried(true);
    if (!addressComplete) return setError(addr.name ? 'Complete seu endereço de entrega para continuar.' : 'Adicione seu endereço de entrega para continuar.');
    if (!buyerOk) {
      document.getElementById('seus-dados')?.scrollIntoView({ block: 'center', behavior: 'smooth' });
      return setError(!validCpf(cpf) ? 'Digite um CPF válido para continuar.' : 'Digite um e-mail válido para continuar.');
    }
    if (!method) return setError('Escolha um método de pagamento.');
    if (!priced) return setError('Seu carrinho tem um item indisponível. Volte ao carrinho e revise.');
    const withCard = method === 'card' && pay.cardForm;
    const problem = withCard ? cardProblem(cardPayload(card)) : '';
    if (problem) return setError(problem);
    setLoading(true);
    try {
      const res = await fetch('/api/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ items: items.map((i) => ({ variantSku: i.variantSku, qty: i.qty })), addr: { ...addr, cpf, email }, delivery: ship.id, method, note, visitor: visitorId(), ad: adInfo(), expected: priced.total, ...(withCard ? { card: cardPayload(card) } : {}) }),
      });
      const j = await res.json().catch(() => ({}));
      if (!res.ok || !j.ok) {
        setError(j.error || 'Não foi possível registrar o pedido. Tente novamente.');
        if (j.code && j.code !== 'card') r.refresh(); // preço ou estoque mudou: atualiza os valores da tela
        return;
      }
      await onOrderPlaced({ orderId: j.orderId, method, value: j.total, units: priced.units, contentIds: items.map((i) => i.variantSku) });
      r.push(`/obrigado?order=${j.orderId}`);
      removeMany(items.map((i) => i.variantSku));
      try { sessionStorage.removeItem('as-pay'); sessionStorage.removeItem('as-note'); sessionStorage.removeItem('as-ship'); } catch {}
    } catch {
      setError('Sem conexão. Verifique sua internet e tente novamente.');
    } finally {
      setLoading(false);
    }
  }

  if (!hydrated) {
    return (
      <>
        <TopBar />
        <main className="p-10 text-center text-ink-faint text-sm">Carregando…</main>
      </>
    );
  }

  if (!items.length) {
    return (
      <>
        <TopBar />
        <main className="p-6 text-center bg-[#f5f5f5] min-h-[80vh] flex flex-col items-center justify-center">
          <I.Cart className="w-16 h-16 text-gray-300" />
          <div className="mt-3 text-ink-soft">Seu carrinho está vazio</div>
          <Link href="/" className="inline-block mt-4 bg-brand text-white px-5 py-2.5 rounded font-bold">Continuar comprando</Link>
        </main>
      </>
    );
  }

  if (!priced) {
    return (
      <>
        <TopBar />
        <main className="p-6 text-center bg-[#f5f5f5] min-h-[80vh] flex flex-col items-center justify-center">
          <div className="text-ink">Um item do seu carrinho não está mais disponível.</div>
          <Link href="/carrinho" className="inline-block mt-4 bg-brand text-white px-5 py-2.5 rounded font-bold">Revisar carrinho</Link>
        </main>
      </>
    );
  }

  const ready = addressComplete && buyerOk && !!method;

  return (
    <>
      <TopBar />
      <main className="pb-32 bg-[#f5f5f5] min-h-[100svh]">
        <div className="bg-white hairline py-3 text-center font-bold">Finalizar compra</div>

        {/* Endereço */}
        <section className="bg-white mt-2">
          <Link href="/endereco" className="block p-3">
            <div className="flex items-start gap-2">
              <I.Pin className="w-5 h-5 text-brand mt-0.5 shrink-0" />
              <div className="flex-1 min-w-0">
                <div className="font-bold">Endereço de entrega</div>
                {addressComplete ? (
                  <div className="text-[13px] text-ink mt-0.5 leading-snug">
                    <span className="font-semibold">{addr.name}</span> · {fmtPhone(addr.phone)}<br />
                    {addr.street}, {addr.noNumber ? 'S/N' : addr.number}{addr.complement ? ' · ' + addr.complement : ''}<br />
                    {addr.neighborhood ? addr.neighborhood + ', ' : ''}{addr.city}/{addr.state} · CEP {addr.cep.replace(/^(\d{5})(\d{3})$/, '$1-$2')}
                  </div>
                ) : (
                  <div className="text-brand text-sm">{addr.name ? 'Complete seu endereço' : 'Adicione seu endereço de entrega'}</div>
                )}
              </div>
              <span className="text-[12px] text-ink-soft shrink-0 flex items-center gap-0.5">
                {addressComplete ? 'Alterar' : 'Adicionar'} <I.Chevron className="w-3 h-3" />
              </span>
            </div>
          </Link>
        </section>

        {/* Quem compra */}
        <section id="seus-dados" className="bg-white mt-2 p-3">
          <div className="font-bold flex items-center gap-2"><I.Id className="w-5 h-5 text-brand" /> Seus dados</div>
          <BuyerField label="CPF" value={maskCpf(cpf)} onChange={(v) => { setBuyer({ cpf: v.replace(/\D/g, '').slice(0, 11) }); setError(''); }} placeholder="000.000.000-00" inputMode="numeric"
            problem={(tried || cpf.length === 11) && !validCpf(cpf) ? (cpf.length === 11 ? 'CPF inválido. Confira os números.' : 'Digite os 11 números do CPF.') : ''} />
          <BuyerField label="E-mail" value={email} onChange={(v) => { setBuyer({ email: v.trim() }); setError(''); }} placeholder="Para receber o código de rastreio" inputMode="email" autoComplete="email"
            problem={tried && !validEmail(email) ? 'Digite um e-mail válido.' : ''} />
        </section>

        {/* Itens */}
        <section className="bg-white mt-2 p-3">
          <div className="flex items-center gap-2">
            <span className="bg-brand text-white text-[10px] px-1.5 py-0.5 rounded">Oficial</span>
            <Link href="/loja" className="font-bold text-sm">{storeName}</Link>
          </div>
          {items.map((i) => (
            <div key={i.variantSku} className="mt-3 flex gap-3">
              <div className="w-20 h-20 rounded bg-[#f5f5f5] overflow-hidden shrink-0">
                <img src={i.image} alt="" onError={(e) => { if (!e.currentTarget.src.endsWith(FALLBACK_IMG)) e.currentTarget.src = FALLBACK_IMG; }} className="w-full h-full object-cover" />
              </div>
              <div className="flex-1 min-w-0 text-sm">
                <div className="line-clamp-1 text-ink">{i.title}</div>
                <div className="text-xs text-ink-faint">{i.variantName}</div>
                {method === 'card' ? (
                  <>
                    <div className="text-brand font-bold mt-1">{brl(PRODUCT.priceOthers)} <span className="text-[11px] text-ink-faint font-normal">no cartão</span></div>
                    {pixCheaper(PRODUCT) && <div className="text-[11px] text-ink-faint">ou {brl(PRODUCT.pricePix)} {priceNote(PRODUCT)}</div>}
                  </>
                ) : (
                  <>
                    <div className="text-brand font-bold mt-1">{brl(PRODUCT.pricePix)} <span className="text-[11px] text-ink-faint font-normal">{priceNote(PRODUCT)}</span></div>
                    {cardOn && pixCheaper(PRODUCT) && <div className="text-[11px] text-ink-faint">ou {brl(PRODUCT.priceOthers)} em outros métodos de pagamento</div>}
                  </>
                )}
              </div>
              <div className="text-sm text-ink-faint self-start">x{i.qty}</div>
            </div>
          ))}
          <label className="border-t mt-3 pt-3 flex items-center gap-3 text-sm">
            <span className="shrink-0">Mensagem para o vendedor:</span>
            <input
              value={note}
              onChange={(e) => setNote(e.target.value.slice(0, 200))}
              placeholder="Digite aqui (opcional)"
              className="flex-1 min-w-0 text-right outline-none bg-transparent placeholder:text-ink-faint"
            />
          </label>
        </section>

        {/* Entrega */}
        <section className="bg-white mt-2 p-3">
          <div className="font-bold">Opção de entrega</div>
          <div className="mt-2 space-y-2">
            {delivery.map((o) => {
              const on = o.id === ship.id;
              const f = priceOrder(PRODUCT, lines, method, addr.state, o.price);
              if (!f) return null;
              return (
                <label key={o.id} className={`block border rounded-lg p-3 cursor-pointer ${on ? 'border-emerald-500 bg-emerald-50' : 'border-gray-200'}`}>
                  <input type="radio" name="entrega" checked={on} onChange={() => setShipId(o.id)} className="sr-only" />
                  <span className="flex items-center justify-between gap-2">
                    <span className="font-bold text-sm flex items-center gap-2"><I.Truck className={`w-[18px] h-[18px] shrink-0 ${on ? 'text-emerald-600' : 'text-ink-faint'}`} />{o.name}</span>
                    <span className="text-sm shrink-0">{f.freight < f.freightFull && <s className="text-ink-faint">{brl(f.freightFull)}</s>} <b className={f.freight > 0 ? '' : 'text-emerald-600'}>{f.freight > 0 ? brl(f.freight) : 'Grátis'}</b></span>
                  </span>
                  <span className="block text-[13px] text-ink mt-1 pl-[26px]">{deliveryText(o)}</span>
                </label>
              );
            })}
          </div>
        </section>

        {/* Cupons */}
        {PRODUCT.coupons.length > 0 && (
        <button onClick={() => setCouponOpen(true)} className="w-full bg-white mt-2 p-3 flex items-center justify-between text-sm text-left">
          <span className="flex items-center gap-2"><I.Ticket className="w-5 h-5 text-brand" /> Cupons de desconto</span>
          <span className="flex items-center">
            {cuponsPix > 0 && <span className="border border-brand text-brand text-xs px-2 py-0.5 rounded mr-1 whitespace-nowrap">-{brl(cuponsPix).replace(',00', '')} no Pix</span>}
            {priced.freightCoupon > 0 && <span className="border border-emerald-500 text-emerald-600 text-xs px-2 py-0.5 rounded whitespace-nowrap">Frete -{brl(priced.freightCoupon).replace(',00', '')}</span>}
            <I.Chevron className="w-3 h-3 ml-1 text-ink-faint" />
          </span>
        </button>
        )}

        {/* Pagamento */}
        <section className="bg-white mt-2 p-3">
          <div className="font-bold">Método de pagamento</div>
          {pay.pix && (
          <label className="mt-1 flex items-center justify-between border-b py-3 cursor-pointer">
            <span className="flex items-center gap-2">
              <I.Pix className="w-5 h-5" /> Pix
              {pixSaving > 0 && <span className="bg-brand/10 text-brand text-[10px] font-bold px-1.5 py-0.5 rounded">economize {brl(pixSaving)}</span>}
            </span>
            <input type="radio" name="pay" className="w-5 h-5 accent-brand" checked={method === 'pix'} onChange={() => { setMethod('pix'); setError(''); }} />
          </label>
          )}
          {!pay.card && pay.pix && (
          <div aria-disabled="true" className="flex items-center justify-between py-3 text-ink-faint">
            <span className="flex items-center gap-2"><I.Card className="w-5 h-5 text-gray-300" /> <span>Cartão de crédito<span className="block text-[11px]">Indisponível no momento</span></span></span>
            <input type="radio" name="pay" disabled aria-label="Cartão de crédito, indisponível no momento" className="w-5 h-5" />
          </div>
          )}
          {pay.card && (
          <label className="flex items-center justify-between py-3 cursor-pointer">
            <span className="flex items-center gap-2"><I.Card className="w-5 h-5 text-[#2b6cb0]" /> Cartão de crédito</span>
            <input type="radio" name="pay" className="w-5 h-5 accent-brand" checked={method === 'card'} onChange={() => { setMethod('card'); setError(''); }} />
          </label>
          )}
          {!pay.pix && !pay.card && <div className="text-sm text-brand py-3">Nenhuma forma de pagamento disponível no momento. Fale com o suporte.</div>}
          {method === 'card' && pixCheaper(PRODUCT) && (
            <div className="text-[12px] text-ink-soft bg-[#f9f9f9] rounded px-2.5 py-2">
              No cartão o valor é {brl(PRODUCT.priceOthers)} por unidade. {cuponsPix > 0 ? 'Os cupons de desconto valem só no Pix.' : `No Pix sai por ${brl(PRODUCT.pricePix)}.`}
            </div>
          )}
          {method === 'card' && pay.cardForm && <CardForm value={card} onChange={(c) => { setCard(c); setError(''); }} />}
        </section>

        {/* Detalhes */}
        <section className="bg-white mt-2 p-3 text-sm">
          <div className="font-bold mb-2">Detalhes do pagamento</div>
          <Row k={`Total dos produtos (${priced.units})`} v={brl(priced.gross)} />
          <Row k="Desconto no produto" v={'-' + brl(priced.productDiscount)} color />
          {priced.coupons > 0 && <Row k="Cupons de desconto" v={'-' + brl(priced.coupons)} color />}
          {priced.pixDiscount > 0 && <Row k="Desconto Pix" v={'-' + brl(priced.pixDiscount)} color />}
          <Row k="Frete" v={brl(priced.freightFull)} />
          {priced.freightCoupon > 0 && <Row k="Cupom de frete" v={'-' + brl(priced.freightCoupon)} color />}
          <div className="border-t mt-2 pt-2 flex items-center justify-between font-bold">
            <span>Pagamento total</span>
            <span className="text-brand">{brl(priced.total)}</span>
          </div>
          {!method && pixSaving > 0 && <div className="text-[11px] text-ink-faint mt-1">Valor para cartão. Escolha Pix para pagar {brl(priced.total - pixSaving)}.</div>}
        </section>

        <p className="px-4 pt-3 text-[11px] text-ink-faint leading-snug text-center">
          Ao fazer o pedido você concorda com os <Link href="/termos" className="underline">Termos de uso</Link> e a <Link href="/privacidade" className="underline">Política de privacidade</Link>.
        </p>

        {/* Barra inferior */}
        <div className="fixed bottom-0 left-0 right-0 bg-white border-t z-20">
          <div className="max-w-[480px] mx-auto px-3 py-2">
            {error && <div role="alert" className="text-[12px] text-brand bg-brand/10 rounded px-2.5 py-1.5 mb-2">{error}</div>}
            <div className="flex items-center">
              <div>
                <div className="text-xs">Total <b className="text-brand text-base">{brl(priced.total)}</b></div>
                <div className="text-[11px] text-brand">Economizou {brl(priced.saved)}</div>
              </div>
              <button
                onClick={fazerPedido}
                disabled={loading}
                aria-disabled={!ready}
                className={`ml-auto font-bold px-6 py-3 rounded text-white ${ready ? 'bg-brand' : 'bg-gray-300'}`}
              >
                {loading ? (method === 'card' && pay.cardForm ? 'Processando…' : 'Enviando…') : 'FAZER PEDIDO'}
              </button>
            </div>
          </div>
        </div>
      </main>
      <CouponSheet open={couponOpen} onClose={() => setCouponOpen(false)} />
    </>
  );
}

function BuyerField({ label, value, onChange, placeholder, inputMode, autoComplete, problem }: { label: string; value: string; onChange: (v: string) => void; placeholder: string; inputMode: 'numeric' | 'email'; autoComplete?: string; problem: string }) {
  return (
    <label className={`block mt-2 border rounded-lg px-3 py-2 ${problem ? 'border-brand' : 'border-gray-200'}`}>
      <span className={`block text-[11px] ${problem ? 'text-brand' : 'text-ink-faint'}`}>{label}</span>
      <input value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} inputMode={inputMode} autoComplete={autoComplete} aria-invalid={!!problem} className="w-full outline-none text-[16px] leading-6 text-ink bg-transparent placeholder:text-gray-300" />
      {problem && <span className="block text-[11px] text-brand mt-0.5">{problem}</span>}
    </label>
  );
}

function maskCpf(v: string) {
  return v.replace(/^(\d{3})(\d)/, '$1.$2').replace(/^(\d{3})\.(\d{3})(\d)/, '$1.$2.$3').replace(/\.(\d{3})(\d)/, '.$1-$2');
}

function fmtPhone(p: string) {
  const d = (p || '').replace(/\D/g, '');
  if (d.length < 10) return p;
  return `(${d.slice(0, 2)}) ${d.slice(2, d.length - 4)}-${d.slice(-4)}`;
}

function Row({ k, v, color }: { k: string; v: string; color?: boolean }) {
  return (
    <div className="flex items-center justify-between py-0.5">
      <span className="text-ink">{k}</span>
      <span className={color ? 'text-brand' : 'text-ink'}>{v}</span>
    </div>
  );
}
