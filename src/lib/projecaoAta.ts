const cents = (value: number) => Math.round(value * 100) / 100;

export function projetarAta(saldo: number, excedentes: number[], abatido: number, corte: Date, pendenteReal?: number) {
  const excedente = cents(excedentes.reduce((total, value) => total + Math.max(value, 0), 0));
  const meses = excedentes.filter(value => value > 0).length;
  const media = meses ? excedente / meses : 0;
  const pendente = cents(Math.max(pendenteReal ?? (excedente - abatido), 0));
  const saldoAposPendentes = cents(Math.max(saldo - pendente, 0));
  const mesesAteLimite = Math.max((2028 - corte.getFullYear()) * 12 + 11 - corte.getMonth(), 0);
  return {
    excedente, meses, media: cents(media), pendente, saldoAposPendentes, mesesAteLimite,
    saldoNoLimite: cents(Math.max(saldoAposPendentes - media * mesesAteLimite, 0)),
    mensalNecessario: mesesAteLimite ? cents(saldoAposPendentes / mesesAteLimite) : null,
  };
}

// Net monthly ledger deductions, including reversals tied to cancelled receipts.
export function abatimentosMensais(movimentos: { tipo: string; valor: number; distribuicao_id: string | null; competencia: string | null; created_at: string; cliente_origem_id?: string | null; cliente_destino_id?: string | null; distribuicao?: { data_distribuicao: string | null } | null }[], ano: number) {
  const meses = Array<number>(12).fill(0);
  for (const m of movimentos) {
    if ((!m.distribuicao_id && !m.competencia) || m.cliente_origem_id || m.cliente_destino_id) continue;
    const comp = m.competencia || (m.distribuicao?.data_distribuicao || m.created_at).slice(0, 7);
    if (!comp.startsWith(`${ano}-`)) continue;
    const idx = Number(comp.slice(5, 7)) - 1;
    if (idx < 0 || idx > 11) continue;
    meses[idx] += (m.tipo === 'SAIDA' ? 1 : -1) * Number(m.valor);
  }
  return meses.map(cents);
}