export interface OpcaoCoberturaAta {
  socio_id: string; socio: string; competencia: string; total_distribuido: number;
  excedente: number; valor_ir: number; coberta: boolean;
}
export const chaveCoberturaAta = (item: Pick<OpcaoCoberturaAta, 'socio_id' | 'competencia'>) => `${item.socio_id}|${item.competencia}`;
export function saldoSelecaoAta(saldoBase: number, itens: OpcaoCoberturaAta[], selecionadas: Set<string>) {
  const total = itens.reduce((s, item) => s + (selecionadas.has(chaveCoberturaAta(item)) ? Math.round(Number(item.excedente) * 100) : 0), 0);
  return (Math.round(saldoBase * 100) - total) / 100;
}
export function encargosIR(vencimento: string, valorIR: number, hoje = new Date()) {
  const diaBrasil = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit' }).format(hoje);
  const utc = (dia: string) => { const [a,m,d] = dia.slice(0,10).split('-').map(Number); return Date.UTC(a,m-1,d); };
  const diasAtraso = Math.max(Math.floor((utc(diaBrasil) - utc(vencimento)) / 86400000), 0);
  const percentualMulta = Math.min(diasAtraso * 0.33, 20);
  const multa = Math.round(valorIR * percentualMulta) / 100;
  return { diasAtraso, percentualMulta, multa, totalSemSelic: Math.round((valorIR + multa) * 100) / 100 };
}
