import { describe, it, expect } from 'vitest';
import { saldoSelecaoAta, chaveCoberturaAta, encargosIR, type OpcaoCoberturaAta } from '@/lib/coberturaAta';
const itens: OpcaoCoberturaAta[] = [
  { socio_id: 'a', socio: 'A', competencia: '2026-03', total_distribuido: 80000, excedente: 30000, valor_ir: 8000, coberta: false },
  { socio_id: 'b', socio: 'B', competencia: '2026-03', total_distribuido: 100000, excedente: 50000, valor_ir: 10000, coberta: false },
];
describe('saldo da seleção de cobertura', () => {
  it('permite escolher um sócio independentemente do outro no mesmo mês', () => {
    expect(saldoSelecaoAta(60000, itens, new Set([chaveCoberturaAta(itens[1])]))).toBe(10000);
  });
  it('devolve o saldo integral ao desmarcar e identifica seleção sem saldo', () => {
    expect(saldoSelecaoAta(60000, itens, new Set())).toBe(60000);
    expect(saldoSelecaoAta(60000, itens, new Set(itens.map(chaveCoberturaAta)))).toBe(-20000);
  });
});
describe('encargos de IR', () => {
  it('não aplica multa no vencimento e conta dias corridos a partir do dia seguinte', () => {
    expect(encargosIR('2026-04-30',10000,new Date('2026-04-30T15:00:00Z')).multa).toBe(0);
    const e = encargosIR('2026-04-30',10000,new Date('2026-05-10T15:00:00Z'));
    expect(e.diasAtraso).toBe(10); expect(e.multa).toBe(330); expect(e.totalSemSelic).toBe(10330);
  });
  it('limita a multa a 20% e usa o dia no Brasil', () => {
    const e = encargosIR('2026-04-30',10000,new Date('2026-08-01T01:00:00Z'));
    expect(e.diasAtraso).toBe(92); expect(e.percentualMulta).toBe(20); expect(e.multa).toBe(2000);
  });
});
