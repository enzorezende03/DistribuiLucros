import { renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { describe, expect, it, vi } from 'vitest';
import { useMovimentacoesLucros } from '@/hooks/useMovimentacoesLucros';

vi.mock('@/integrations/supabase/client', () => ({
  supabase: { from: () => ({ select: () => ({ eq: () => ({ order: () => ({ range: async () => ({ error: null, data: [
    { id: 'transferencia', tipo: 'ENTRADA', valor: 4784620.46, distribuicao_id: null, cliente_origem_id: 'life', created_at: '2026-01-01' },
    { id: 'saidas', tipo: 'SAIDA', valor: 8136739.89, distribuicao_id: 'recibo', competencia: '2026-06', created_at: '2026-06-01', distribuicao: { status: 'CANCELADA', data_distribuicao: '2026-06-01' } },
    { id: 'estornos', tipo: 'ENTRADA', valor: 3652263.29, distribuicao_id: 'recibo', competencia: '2026-06', created_at: '2026-12-11', distribuicao: { status: 'CANCELADA', data_distribuicao: '2026-06-01' } },
  ] }) }) }) }) }) },
}));

describe('extrato da ata após cancelamentos', () => {
  it('mantém débitos e estornos dos recibos cancelados e chega ao saldo reconciliado da V5', async () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const { result, unmount } = renderHook(() => useMovimentacoesLucros('v5'), {
      wrapper: ({ children }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>,
    });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data).toHaveLength(3);
    expect(result.current.data?.at(-1)?.saldo_posterior).toBeCloseTo(300143.86, 2);
    unmount(); client.clear();
  });
});