import { getConfig } from '@/lib/page-data';
import { carrierContacts } from '@/lib/site';
import { fmtCnpj } from '@/lib/validators';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Política de privacidade' };

export default async function CarrierPrivacy() {
  const cfg = await getConfig();
  const { name, cnpj, address } = cfg.carrier;
  const { email } = carrierContacts(cfg);
  const sections: { t: string; c: React.ReactNode }[] = [
    { t: 'Quem cuida dos seus dados', c: <p><b>{name}</b>{cnpj && <>, CNPJ {fmtCnpj(cnpj)}</>}{address && <>, {address}</>}. Tratamos dados pessoais conforme a Lei Geral de Proteção de Dados (Lei 13.709/2018).</p> },
    { t: 'O que usamos e para quê', c: (
      <ul className="list-disc pl-5 space-y-1.5">
        <li><b>Nome, telefone, e-mail e endereço:</b> informados por você na compra e repassados pela loja remetente, para transportar a encomenda, entregar e avisar sobre o andamento.</li>
        <li><b>Movimentações da encomenda:</b> data, hora, local e etapa, para o rastreamento.</li>
        <li><b>Mensagens do SAC:</b> nome, e-mail, código informado e o que você escrever, para responder à sua dúvida.</li>
        <li><b>Endereço IP:</b> usado por pouco tempo para impedir abuso do site.</li>
      </ul>
    ) },
    { t: 'O que aparece no rastreio', c: <p>Quem consulta um código vê as movimentações, a cidade e o estado de destino. Nome, telefone e endereço completo não aparecem. Mesmo assim, compartilhe o código só com quem você confia.</p> },
    { t: 'Com quem compartilhamos', c: <p>Com a loja remetente, parceiros de entrega e o serviço que envia nossos e-mails, só para a entrega acontecer, e com autoridades quando a lei obrigar. Alguns desses serviços guardam dados fora do Brasil. Não vendemos seus dados.</p> },
    { t: 'Por quanto tempo guardamos', c: <p>Pelo prazo exigido pelas leis fiscais e de defesa do consumidor. Depois disso os dados são apagados ou deixam de identificar você.</p> },
    { t: 'Seus direitos', c: <p>Você pode pedir para confirmar, acessar, corrigir ou apagar seus dados.{email && <> Escreva para <a href={`mailto:${email}`} className="text-rn font-semibold break-all">{email}</a>.</>} Você também pode reclamar à Autoridade Nacional de Proteção de Dados (ANPD).</p> },
  ];
  return (
    <main className="max-w-3xl mx-auto px-4 sm:px-6 py-10 sm:py-14">
      <h1 className="text-[28px] sm:text-[34px] font-extrabold tracking-tight text-rn-navy">Política de privacidade</h1>
      <p className="mt-2 text-[13.5px] text-slate-500">Atualizada em 15/12/2026</p>
      <div className="mt-8 bg-white rounded-2xl ring-1 ring-slate-200/80 p-5 sm:p-8 space-y-7">
        {sections.map((s) => (
          <section key={s.t}>
            <h2 className="text-[17px] font-bold text-rn-navy">{s.t}</h2>
            <div className="mt-2 text-[14.5px] leading-relaxed text-slate-600">{s.c}</div>
          </section>
        ))}
      </div>
    </main>
  );
}
