import { useState } from 'react';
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
  const [competencia, setCompetencia] = useState('');
  const { data: marcacoes = [] } = useQuery({
    queryKey: ['movimentacoes_lucros', 'competencias_ata', clienteId],
    enabled: !!clienteId,
    queryFn: async () => {
      const { data, error } = await supabase.from('competencias_ata').select('competencia, ir_nao_coberta').eq('cliente_id', clienteId);
      if (error) throw error;
      return data;
    },
  });
  const refresh = async () => {
    await Promise.all(['cliente', 'clientes', 'movimentacoes_lucros', 'distribuicoes', 'alertas'].map(key => cache.invalidateQueries({ queryKey: [key] })));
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
  const marcar = useMutation({
    mutationFn: async () => {
      const atual = marcacoes.find(m => m.competencia === competencia)?.ir_nao_coberta || false;
      const { error } = await supabase.from('competencias_ata').upsert({ cliente_id: clienteId, competencia, ir_nao_coberta: !atual });
      if (error) throw error;
    },
    onSuccess: async () => { await refresh(); toast.success('Marcação atualizada e abatimentos recalculados.'); },
    onError: error => toast.error('Não foi possível alterar a marcação: ' + error.message),
  });
  const final = movimentos?.at(-1)?.saldo_posterior ?? 0;
  const divergente = movimentos !== undefined && Math.abs(Math.round(saldo * 100) - Math.round(final * 100)) >= 1;
  return <div className="space-y-2 text-sm">
    {divergente && <p role="alert" className="text-destructive">Saldo divergente: card {formatCurrency(saldo)}; extrato {formatCurrency(final)}. {isAdmin ? 'Use Recalcular abatimentos para conferir.' : 'Solicite a conferência à equipe.'}</p>}
    {saldo < 0 && <p role="alert" className="text-destructive">Os abatimentos superam o saldo da ata. Confira as competências que devem ser marcadas como IR devido - não coberta.</p>}
    {isAdmin && <>
      <Button variant="outline" size="sm" disabled={recalc.isPending || marcar.isPending} onClick={() => {
        if (window.confirm('Recalcular todas as competências desta empresa? Serão incluídos ajustes, sem apagar lançamentos antigos.')) recalc.mutate();
      }}>{recalc.isPending ? 'Recalculando…' : 'Recalcular abatimentos'}</Button>
      <details className="rounded-md border p-2">
        <summary className="cursor-pointer">Competências com IR devido - não coberta</summary>
        <p className="mt-2 text-muted-foreground">A marcação zera o abatimento da competência por meio de estornos. Alterá-la executa o recálculo desta empresa.</p>
        <div className="flex flex-wrap items-center gap-2 mt-2">
          <label>Competência <input aria-label="Competência de IR não coberto" type="month" value={competencia} onChange={e => setCompetencia(e.target.value)} className="border rounded p-1 bg-background" /></label>
          <Button size="sm" variant="outline" disabled={!/^\d{4}-(0[1-9]|1[0-2])$/.test(competencia) || marcar.isPending || recalc.isPending} onClick={() => {
            if (window.confirm('Alterar a cobertura desta competência e recalcular os abatimentos da empresa?')) marcar.mutate();
          }}>{marcacoes.some(m => m.competencia === competencia && m.ir_nao_coberta) ? 'Remover marcação' : 'Marcar IR devido - não coberta'}</Button>
        </div>
        {marcacoes.filter(m => m.ir_nao_coberta).map(m => <p key={m.competencia}>{m.competencia}: IR devido - não coberta</p>)}
      </details>
    </>}
  </div>;
}
