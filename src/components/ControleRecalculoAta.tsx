import { EscolhaCoberturaAta } from '@/components/EscolhaCoberturaAta';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { Button } from '@/components/ui/button';
import { formatCurrency } from '@/lib/format';
import type { MovimentacaoLucro } from '@/hooks/useMovimentacoesLucros';
import { toast } from 'sonner';

export function ControleRecalculoAta({ clienteId, saldo, movimentos }: {
  clienteId: string; saldo: number; movimentos?: MovimentacaoLucro[];
}) {
  const { isAdmin } = useAuth();
  const cache = useQueryClient();
  const refresh = async () => {
    await Promise.all(['cliente', 'clientes', 'movimentacoes_lucros', 'distribuicoes', 'alertas', 'tarefas_ir'].map(key => cache.invalidateQueries({ queryKey: [key] })));
  };
  const recalc = useMutation({
    mutationFn: async () => {
      const { data, error } = await supabase.rpc('recalcular_abatimentos_ata', { _cliente_id: clienteId });
      if (error) throw error;
      return data as { ajustes: number; saldo: number };
    },
    onSuccess: async data => {
      await refresh();
      toast.success(`Recálculo concluído: ${data.ajustes} ajuste(s). Saldo: ${formatCurrency(data.saldo)}.`);
    },
    onError: error => toast.error('Não foi possível recalcular: ' + error.message),
  });
  const final = movimentos?.at(-1)?.saldo_posterior ?? 0;
  const divergente = movimentos !== undefined && Math.abs(Math.round(saldo * 100) - Math.round(final * 100)) >= 1;
  return <div className="space-y-2 text-sm">
    {divergente && <p role="alert" className="text-destructive">Saldo divergente: card {formatCurrency(saldo)}; extrato {formatCurrency(final)}. {isAdmin ? 'Use Recalcular abatimentos para conferir.' : 'Solicite a conferência à equipe.'}</p>}
    {saldo < 0 && <p role="alert" className="text-destructive">Os abatimentos superam o saldo da ata. Confira as competências que devem ser marcadas como IR devido - não coberta.</p>}
    {isAdmin && <>
      <Button variant="outline" size="sm" disabled={recalc.isPending} onClick={() => {
        if (window.confirm('Recalcular todas as competências desta empresa? Serão incluídos ajustes, sem apagar lançamentos antigos.')) recalc.mutate();
      }}>{recalc.isPending ? 'Recalculando…' : 'Recalcular abatimentos'}</Button>
      <EscolhaCoberturaAta clienteId={clienteId} />
    </>}
  </div>;
}
