'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAddress, addressComplete, EMPTY_ADDRESS, type Address } from '@/lib/store';
import { validCpf, validEmail } from '@/lib/validators';
import { UFS } from '@/data/products';
import { I } from '@/components/icons';

const maskCep = (v: string) => {
  const d = v.replace(/\D/g, '').slice(0, 8);
  return d.length > 5 ? d.slice(0, 5) + '-' + d.slice(5) : d;
};
const maskPhone = (v: string) => {
  const d = v.replace(/\D/g, '').slice(0, 11);
  if (d.length <= 2) return d;
  if (d.length <= 7) return `(${d.slice(0, 2)}) ${d.slice(2)}`;
  return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
};
const maskCpf = (v: string) => {
  const d = v.replace(/\D/g, '').slice(0, 11);
  return d
    .replace(/^(\d{3})(\d)/, '$1.$2')
    .replace(/^(\d{3})\.(\d{3})(\d)/, '$1.$2.$3')
    .replace(/\.(\d{3})(\d)/, '.$1-$2');
};

export default function EnderecoPage() {
  const saved = useAddress((s) => s.addr);
  const save = useAddress((s) => s.setAddr);
  const r = useRouter();

  const [addr, setAddr] = useState<Address>(EMPTY_ADDRESS);
  const [cepStatus, setCepStatus] = useState<'idle' | 'loading' | 'ok' | 'erro'>('idle');
  const [tried, setTried] = useState(false);

  // carrega o endereço salvo (depois da hidratação do localStorage)
  useEffect(() => {
    setAddr(saved);
  }, [saved]);

  const set = (patch: Partial<Address>) => setAddr((a) => ({ ...a, ...patch }));

  async function onCep(v: string) {
    const digits = v.replace(/\D/g, '').slice(0, 8);
    set({ cep: digits });
    if (digits.length !== 8) {
      setCepStatus('idle');
      return;
    }
    setCepStatus('loading');
    try {
      const res = await fetch(`/api/cep/${digits}`);
      const j = await res.json();
      if (j.erro) {
        setCepStatus('erro');
        return;
      }
      setAddr((a) => ({
        ...a,
        state: j.uf || a.state,
        city: j.localidade || a.city,
        neighborhood: j.bairro || a.neighborhood,
        street: j.logradouro || a.street,
      }));
      setCepStatus('ok');
    } catch {
      setCepStatus('erro');
    }
  }

  const ok = addressComplete(addr) && UFS.includes(addr.state);

  function salvar() {
    setTried(true);
    if (!ok) return;
    save(addr);
    r.push('/checkout');
  }

  const miss = (v: string) => tried && !v;

  return (
    <main className="bg-[#f5f5f5] min-h-[100svh] pb-24">
      <div className="sticky top-0 z-20 bg-white hairline flex items-center px-3 py-3">
        <button aria-label="Voltar" onClick={() => r.back()} className="text-brand">
          <I.Back className="w-6 h-6" />
        </button>
        <div className="flex-1 text-center font-bold text-[16px] pr-6">Endereço de entrega</div>
      </div>

      <div className="px-3 pt-3 pb-1 text-[12px] text-ink-faint">Contato</div>
      <section className="bg-white">
        <Field label="Nome completo do destinatário" value={addr.name} onChange={(v) => set({ name: v })} error={miss(addr.name)} autoComplete="name" />
        <Field label="Número de telefone" value={maskPhone(addr.phone)} onChange={(v) => set({ phone: v.replace(/\D/g, '').slice(0, 11) })} error={tried && addr.phone.replace(/\D/g, '').length < 10} inputMode="tel" autoComplete="tel" />
        <Field label="E-mail (para confirmação e rastreio)" value={addr.email} onChange={(v) => set({ email: v.trim() })} error={tried && !validEmail(addr.email)} inputMode="email" autoComplete="email" />
        <Field label="CPF (para a nota fiscal)" value={maskCpf(addr.cpf)} onChange={(v) => set({ cpf: v.replace(/\D/g, '').slice(0, 11) })} inputMode="numeric"
          error={(tried || addr.cpf.length === 11) && !validCpf(addr.cpf)} hint={addr.cpf.length === 11 && !validCpf(addr.cpf) ? 'CPF inválido. Confira os números.' : undefined} hintTone="erro" />
      </section>

      <div className="px-3 pt-4 pb-1 text-[12px] text-ink-faint">Endereço</div>
      <section className="bg-white">
        <Field
          label="CEP"
          value={maskCep(addr.cep)}
          onChange={onCep}
          error={miss(addr.cep) || cepStatus === 'erro'}
          inputMode="numeric"
          autoComplete="postal-code"
          hint={
            cepStatus === 'loading' ? 'Buscando endereço…'
            : cepStatus === 'ok' ? 'Endereço preenchido automaticamente ✓'
            : cepStatus === 'erro' ? 'CEP não encontrado. Confira ou preencha manualmente.'
            : 'Digite o CEP e preenchemos o resto para você'
          }
          hintTone={cepStatus === 'ok' ? 'ok' : cepStatus === 'erro' ? 'erro' : 'muted'}
        />
        <div className="grid grid-cols-[90px_1fr]">
          <Field label="Estado" value={addr.state} onChange={(v) => set({ state: v.toUpperCase().slice(0, 2) })} error={tried && !UFS.includes(addr.state)} />
          <Field label="Cidade" value={addr.city} onChange={(v) => set({ city: v })} error={miss(addr.city)} />
        </div>
        <Field label="Bairro" value={addr.neighborhood} onChange={(v) => set({ neighborhood: v })} />
        <Field label="Nome da rua" value={addr.street} onChange={(v) => set({ street: v })} error={miss(addr.street)} autoComplete="address-line1" />
        <div className="grid grid-cols-[1fr_auto] items-center">
          <Field label="Número" value={addr.noNumber ? '' : addr.number} onChange={(v) => set({ number: v })} error={tried && !addr.number && !addr.noNumber} disabled={addr.noNumber} inputMode="numeric" />
          <label className="text-[13px] flex items-center gap-2 px-3 text-ink">
            <input type="checkbox" className="w-4 h-4 accent-brand" checked={addr.noNumber} onChange={(e) => set({ noNumber: e.target.checked })} />
            Sem número
          </label>
        </div>
        <Field label="Complemento (opcional)" value={addr.complement} onChange={(v) => set({ complement: v })} />
        <Field label="Ponto de referência (opcional)" value={addr.extra} onChange={(v) => set({ extra: v })} />
      </section>

      <p className="px-3 pt-3 text-[11px] text-ink-faint leading-snug">
        Seu endereço fica salvo neste aparelho para as próximas compras.
      </p>

      <div className="fixed bottom-0 left-0 right-0 bg-white border-t z-20">
        <div className="max-w-[480px] mx-auto p-3">
          {tried && !ok && <div className="text-[12px] text-brand mb-2">Preencha os campos destacados para continuar.</div>}
          <button onClick={salvar} className="w-full bg-brand text-white font-bold py-3 rounded">Salvar endereço</button>
        </div>
      </div>
    </main>
  );
}

function Field({
  label, value, onChange, error, hint, hintTone = 'muted', disabled, inputMode, autoComplete,
}: {
  label: string; value: string; onChange: (v: string) => void; error?: boolean;
  hint?: string; hintTone?: 'muted' | 'ok' | 'erro'; disabled?: boolean;
  inputMode?: 'numeric' | 'tel' | 'text' | 'email'; autoComplete?: string;
}) {
  const tone = hintTone === 'ok' ? 'text-emerald-600' : hintTone === 'erro' ? 'text-brand' : 'text-ink-faint';
  return (
    <label className={`block px-3 py-2.5 border-b ${error ? 'border-brand' : 'border-gray-100'}`}>
      <div className={`text-[11px] ${error ? 'text-brand' : 'text-ink-faint'}`}>{label}</div>
      <input
        value={value}
        disabled={disabled}
        inputMode={inputMode}
        autoComplete={autoComplete}
        onChange={(e) => onChange(e.target.value)}
        className="w-full pt-1 outline-none text-[14px] text-ink bg-transparent disabled:text-ink-faint"
      />
      {hint && <div className={`text-[11px] mt-1 ${tone}`}>{hint}</div>}
    </label>
  );
}
