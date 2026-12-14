import type { MovimentacaoLucro } from '@/hooks/useMovimentacoesLucros';

export interface LinhaConsolidada {
  data: string | null;
  tipo: 'ENTRADA' | 'SAIDA';
  descricao: string;
  valor: number;
  saldo_anterior: number;
  saldo_posterior: number;
}

const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const r2 = (n: number) => Math.round(n * 100) / 100;

const isTransferencia = (m: MovimentacaoLucro) =>
  !m.distribuicao_id && (!!m.cliente_origem_id || !!m.cliente_destino_id);
const isSaldoInicial = (m: MovimentacaoLucro) =>
  !m.distribuicao_id && !m.competencia && m.tipo === 'ENTRADA' && !m.cliente_origem_id && !m.cliente_destino_id;
const dataMov = (m: MovimentacaoLucro) => m.distribuicao?.data_distribuicao || m.created_at;

function ultimoDia(comp: string) {
  const [y, mo] = comp.split('-').map(Number);
  const d = new Date(Date.UTC(y, mo, 0));
  return d.toISOString().slice(0, 10);
}

/**
 * Client-facing statement: one net deduction line per competência, so cancellations,
 * reversals and recalculation adjustments cancel out instead of appearing as rows.
 * Transfers and the initial balance stay as their own lines. Final balance is unchanged.
 */
export function consolidarExtrato(movs: MovimentacaoLucro[]): LinhaConsolidada[] {
  const iniciais = movs.filter(isSaldoInicial).sort((a, b) => b.created_at.localeCompare(a.created_at));
  const inicial = iniciais[0];
  type Item = { ordem: number; chave: string; linha: Omit<LinhaConsolidada, 'saldo_anterior' | 'saldo_posterior'> };
  const itens: Item[] = [];
  const porComp = new Map<string, number>();

  for (const m of movs) {
    if (isSaldoInicial(m)) continue;
    const v = Number(m.valor);
    if (isTransferencia(m)) {
      const recebida = m.tipo === 'ENTRADA';
      itens.push({
        ordem: recebida ? 1 : 3,
        chave: recebida ? '' : dataMov(m).slice(0, 7),
        linha: { data: dataMov(m), tipo: m.tipo, descricao: m.descricao, valor: v },
      });
      continue;
    }
    const comp = m.competencia || dataMov(m).slice(0, 7);
    porComp.set(comp, (porComp.get(comp) || 0) + (m.tipo === 'SAIDA' ? v : -v));
  }

  for (const [comp, liquido] of porComp) {
    const net = r2(liquido);
    if (net === 0) continue;
    const [y, mo] = comp.split('-');
    const rotulo = `${MESES[Number(mo) - 1]}/${y}`;
    itens.push({
      ordem: 2,
      chave: comp,
      linha: net > 0
        ? { data: ultimoDia(comp), tipo: 'SAIDA', descricao: `Abatimento do excedente acima de R$ 50.000 por sócio PF - ${rotulo}`, valor: net }
        : { data: ultimoDia(comp), tipo: 'ENTRADA', descricao: `Ajuste líquido de abatimentos - ${rotulo}`, valor: -net },
    });
  }

  itens.sort((a, b) => {
    if (a.ordem === 1 || b.ordem === 1) return a.ordem - b.ordem;
    if (a.chave !== b.chave) return a.chave.localeCompare(b.chave);
    return a.ordem - b.ordem;
  });

  const out: LinhaConsolidada[] = [];
  let saldo = inicial ? Number(inicial.valor) : 0;
  if (inicial) out.push({ data: null, tipo: 'ENTRADA', descricao: inicial.descricao || 'Saldo inicial', valor: saldo, saldo_anterior: 0, saldo_posterior: saldo });
  for (const it of itens) {
    const ant = saldo;
    saldo = r2(ant + (it.linha.tipo === 'ENTRADA' ? it.linha.valor : -it.linha.valor));
    out.push({ ...it.linha, saldo_anterior: ant, saldo_posterior: saldo });
  }
  return out;
}
