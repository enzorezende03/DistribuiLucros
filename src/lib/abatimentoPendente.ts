const LIMITE = 50000;
type Item = { status: string; competencia: string; socio_id: string; valor: number; pj: boolean };

// Extra Ata deduction that pending (not yet approved) distributions will cause.
export function calcularAbatimentoPendente(itens: Item[]) {
  const porChave = new Map<string, { aprovado: number; total: number }>();
  for (const i of itens) {
    if (i.pj || (i.status !== 'APROVADA' && i.status !== 'ENVIADA_AO_CONTADOR')) continue;
    const k = `${i.competencia}|${i.socio_id}`;
    const v = porChave.get(k) || { aprovado: 0, total: 0 };
    v.total += Number(i.valor);
    if (i.status === 'APROVADA') v.aprovado += Number(i.valor);
    porChave.set(k, v);
  }
  let pendente = 0;
  porChave.forEach(({ aprovado, total }) => {
    pendente += Math.max(total - LIMITE, 0) - Math.max(aprovado - LIMITE, 0);
  });
  return Math.round(pendente * 100) / 100;
}
