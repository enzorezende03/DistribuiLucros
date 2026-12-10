import { describe, expect, it } from 'vitest';
import { calcularAbatimentoPendente } from '@/lib/abatimentoPendente';

describe('abatimento pendente', () => {
  it('conta só o excedente novo causado por lançamentos não aprovados, sem PJ', () => {
    expect(calcularAbatimentoPendente([
      { status: 'APROVADA', competencia: '2026-05', socio_id: 'a', valor: 60000, pj: false },
      { status: 'ENVIADA_AO_CONTADOR', competencia: '2026-05', socio_id: 'a', valor: 5000, pj: false },
      { status: 'ENVIADA_AO_CONTADOR', competencia: '2026-05', socio_id: 'b', valor: 40000, pj: false },
      { status: 'ENVIADA_AO_CONTADOR', competencia: '2026-06', socio_id: 'b', valor: 70000, pj: false },
      { status: 'ENVIADA_AO_CONTADOR', competencia: '2026-06', socio_id: 'c', valor: 90000, pj: true },
    ])).toBe(25000);
  });
});
