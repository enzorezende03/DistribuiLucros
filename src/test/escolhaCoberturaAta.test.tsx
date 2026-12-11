import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { beforeEach, it, expect, vi } from 'vitest';
import { EscolhaCoberturaAta } from '@/components/EscolhaCoberturaAta';
const mocks = vi.hoisted(() => ({ coberta: false, confirmar: vi.fn() }));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: {
  rpc: async (name: string, args: unknown) => name === 'listar_cobertura_ata' ? { error: null, data: { saldo_base: 60000, itens: [
    { socio_id: 'a', socio: 'Sócio A', competencia: '2026-03', total_distribuido: 80000, excedente: 30000, valor_ir: 8000, coberta: false },
    { socio_id: 'b', socio: 'Sócio B', competencia: '2026-03', total_distribuido: 100000, excedente: 50000, valor_ir: 10000, coberta: mocks.coberta },
  ] } } : mocks.confirmar(args),
  from: () => ({ select: () => ({ eq: () => ({ order: () => ({ limit: async () => ({ data: [], error: null }) }) }) }) }),
} }));
beforeEach(() => {
  mocks.coberta = false;
  mocks.confirmar.mockReset().mockResolvedValue({ data: { saldo: 10000 }, error: null });
  vi.spyOn(window, 'confirm').mockReturnValue(true);
});
async function open() {
  const cache = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(<QueryClientProvider client={cache}><EscolhaCoberturaAta clienteId="empresa-teste" /></QueryClientProvider>);
  fireEvent.click(screen.getByRole('button', { name: 'Escolher cobertura por sócio e mês' }));
  await waitFor(() => expect(screen.getByRole('checkbox', { name: 'Cobrir Sócio B 2026-03' })).toBeEnabled());
}
it('bloqueia escolha parcial e confirma a seleção independente de um sócio', async () => {
  await open();
  fireEvent.click(screen.getByRole('checkbox', { name: 'Cobrir Sócio B 2026-03' }));
  expect(screen.getByRole('checkbox', { name: 'Cobrir Sócio A 2026-03' })).toBeDisabled();
  expect(screen.getByText('Saldo restante da seleção:', { exact: false })).toHaveTextContent('10.000,00');
  fireEvent.click(screen.getByRole('button', { name: 'Confirmar cobertura' }));
  await waitFor(() => expect(mocks.confirmar).toHaveBeenCalledWith({ _cliente_id: 'empresa-teste', _saldo_base: 60000, _motivo: null, _coberturas: [{ socio_id: 'b', competencia: '2026-03' }] }));
});
it('exige motivo para desmarcar uma cobertura e enviar o estorno', async () => {
  mocks.coberta = true;
  await open();
  fireEvent.click(screen.getByRole('checkbox', { name: 'Cobrir Sócio B 2026-03' }));
  expect(screen.getByRole('button', { name: 'Confirmar cobertura' })).toBeDisabled();
  fireEvent.change(screen.getByRole('textbox', { name: 'Motivo da escolha ou estorno' }), { target: { value: 'Redistribuir saldo da ata' } });
  fireEvent.click(screen.getByRole('button', { name: 'Confirmar cobertura' }));
  await waitFor(() => expect(mocks.confirmar).toHaveBeenCalledWith({ _cliente_id: 'empresa-teste', _saldo_base: 60000, _motivo: 'Redistribuir saldo da ata', _coberturas: [] }));
});
