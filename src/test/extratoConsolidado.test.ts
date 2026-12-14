import { describe, it, expect } from 'vitest';
import { consolidarExtrato } from '@/lib/extratoConsolidado';

const mov = (o: any) => ({ id: Math.random().toString(), cliente_id: 'c', saldo_anterior: 0, saldo_posterior: 0, descricao: 'x', distribuicao_id: null, competencia: null, created_at: '2026-01-01T00:00:00Z', ...o });

describe('consolidarExtrato', () => {
  it('estorno de distribuição cancelada some e o saldo final é o mesmo', () => {
    const linhas = consolidarExtrato([
      mov({ tipo: 'ENTRADA', valor: 1000, descricao: 'Saldo inicial' }),
      mov({ tipo: 'SAIDA', valor: 300, competencia: '2026-03', distribuicao_id: 'a' }),
      mov({ tipo: 'SAIDA', valor: 500, competencia: '2026-03', distribuicao_id: 'b' }),
      mov({ tipo: 'ENTRADA', valor: 500, competencia: '2026-03', distribuicao_id: 'b', descricao: 'Estorno' }),
      mov({ tipo: 'SAIDA', valor: 200, competencia: '2026-04', distribuicao_id: 'c' }),
      mov({ tipo: 'ENTRADA', valor: 200, competencia: '2026-04', distribuicao_id: 'c' }),
    ] as any);
    expect(linhas.map((l) => l.valor)).toEqual([1000, 300]);
    expect(linhas.some((l) => /estorno/i.test(l.descricao))).toBe(false);
    expect(linhas.at(-1)!.saldo_posterior).toBe(700);
  });

  it('transferência recebida vem primeiro e enviada mantém sua linha', () => {
    const linhas = consolidarExtrato([
      mov({ tipo: 'SAIDA', valor: 100, competencia: '2026-01', distribuicao_id: 'a' }),
      mov({ tipo: 'ENTRADA', valor: 900, cliente_origem_id: 'x', created_at: '2026-09-11T00:00:00Z', descricao: 'Recebida' }),
      mov({ tipo: 'SAIDA', valor: 800, cliente_destino_id: 'y', created_at: '2026-12-11T00:00:00Z', descricao: 'Enviada' }),
    ] as any);
    expect(linhas.map((l) => l.descricao)[0]).toBe('Recebida');
    expect(linhas.at(-1)!.descricao).toBe('Enviada');
    expect(linhas.at(-1)!.saldo_posterior).toBe(0);
  });
});
