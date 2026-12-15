// Trocas, devoluções e defeitos: rótulos e regras compartilhados entre o painel e a loja.
import type { ReturnKind, ReturnStatus } from './db';

export const RETURN_KINDS: { v: ReturnKind; l: string; hint: string }[] = [
  { v: 'devolucao', l: 'Devolver e receber o dinheiro', hint: 'Arrependimento, até 7 dias depois de receber' },
  { v: 'troca', l: 'Trocar por outro modelo', hint: 'Até 7 dias depois de receber' },
  { v: 'defeito', l: 'Produto com defeito ou avaria', hint: 'Até 90 dias depois de receber' },
];
export const KIND_LABEL: Record<ReturnKind, string> = { devolucao: 'Devolução', troca: 'Troca', defeito: 'Defeito ou avaria' };
export const RETURN_STATUS: ReturnStatus[] = ['aberto', 'aprovado', 'recebido', 'concluido', 'recusado'];
export const RETURN_LABEL: Record<ReturnStatus, string> = { aberto: 'Aberto', aprovado: 'Aprovado', recebido: 'Produto recebido', concluido: 'Concluído', recusado: 'Recusado' };
export const isOpenReturn = (s: ReturnStatus) => s === 'aberto' || s === 'aprovado' || s === 'recebido';
