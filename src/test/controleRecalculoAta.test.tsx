import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { ControleRecalculoAta } from '@/components/ControleRecalculoAta';
const mocks = vi.hoisted(() => ({ admin: true, rpc: vi.fn(), confirm: vi.fn() }));
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ isAdmin: mocks.admin }) }));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: {
  rpc: mocks.rpc,
  from: () => ({ select: () => ({ eq: async () => ({ data: [], error: null }) }) }),
} }));
beforeEach(() => {
  mocks.admin = true;
  mocks.rpc.mockReset().mockResolvedValue({ data: { ajustes: 3, saldo: 300143.86 }, error: null });
  mocks.confirm.mockReset().mockReturnValue(true);
  vi.spyOn(window, 'confirm').mockImplementation(mocks.confirm);
});
function show() {
  const cache = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={cache}><ControleRecalculoAta clienteId="v5" saldo={300143.86} movimentos={[{ saldo_posterior: 365011.67 } as any]} /></QueryClientProvider>);
}
describe('controle administrativo do recálculo', () => {
  it('não executa automaticamente ao abrir; exige confirmação para chamar a função', async () => {
    show();
    expect(mocks.rpc).not.toHaveBeenCalled();
    expect(screen.getByRole('alert')).toHaveTextContent('Saldo divergente');
    fireEvent.click(screen.getByRole('button', { name: 'Recalcular abatimentos' }));
    await waitFor(() => expect(mocks.rpc).toHaveBeenCalledWith('recalcular_abatimentos_ata', { _cliente_id: 'v5' }));
    expect(mocks.confirm).toHaveBeenCalledOnce();
  });
  it('não apresenta o botão para cliente', () => {
    mocks.admin = false;
    show();
    expect(screen.queryByRole('button', { name: 'Recalcular abatimentos' })).not.toBeInTheDocument();
    expect(mocks.rpc).not.toHaveBeenCalled();
  });
  it('não recalcula se o administrador desistir', () => {
    mocks.confirm.mockReturnValue(false);
    show();
    fireEvent.click(screen.getByRole('button', { name: 'Recalcular abatimentos' }));
    expect(mocks.rpc).not.toHaveBeenCalled();
  });
});
