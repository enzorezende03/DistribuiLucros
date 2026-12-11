import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { formatCurrency, formatCompetencia } from '@/lib/format';
import { chaveCoberturaAta, saldoSelecaoAta, type OpcaoCoberturaAta } from '@/lib/coberturaAta';
import { toast } from 'sonner';

export function EscolhaCoberturaAta({ clienteId }: { clienteId: string }) {
  const cache = useQueryClient();
  const [aberto, setAberto] = useState(false);
  const [selecionadas, setSelecionadas] = useState<Set<string> | null>(null);
  const [motivo, setMotivo] = useState('');
  const { data, isFetching, error, refetch } = useQuery({
    queryKey: ['movimentacoes_lucros', 'escolha_cobertura', clienteId], enabled: aberto,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('listar_cobertura_ata', { _cliente_id: clienteId });
      if (error) throw error;
      return data as unknown as { saldo_base: number; itens: OpcaoCoberturaAta[] };
    },
  });
  const { data: historico = [] } = useQuery({
    queryKey: ['movimentacoes_lucros', 'historico_cobertura', clienteId], enabled: aberto,
    queryFn: async () => {
      const { data, error } = await supabase.from('cobertura_ata_historico').select('id, socio_id, competencia, coberta_anterior, coberta_nova, motivo, created_at').eq('cliente_id', clienteId).order('created_at', { ascending: false }).limit(50);
      if (error) throw error;
      return data;
    },
  });
  const itens = data?.itens || [];
  const escolhas = selecionadas ?? new Set(itens.filter(i => i.coberta).map(chaveCoberturaAta));
  const restante = saldoSelecaoAta(Number(data?.saldo_base || 0), itens, escolhas);
  const estornando = itens.some(i => i.coberta && !escolhas.has(chaveCoberturaAta(i)));
  const confirmar = useMutation({
    mutationFn: async () => {
      const { data: result, error } = await supabase.rpc('confirmar_cobertura_ata', {
        _cliente_id: clienteId, _saldo_base: Number(data!.saldo_base), _motivo: motivo.trim() || null,
        _coberturas: itens.filter(i => escolhas.has(chaveCoberturaAta(i))).map(i => ({ socio_id: i.socio_id, competencia: i.competencia })),
      });
      if (error) throw error;
      return result;
    },
    onSuccess: async () => {
      setSelecionadas(null); setMotivo('');
      await Promise.all(['cliente','clientes','movimentacoes_lucros','distribuicoes','tarefas_ir','alertas'].map(key => cache.invalidateQueries({ queryKey: [key] })));
      toast.success('Cobertura confirmada. Extrato, alertas e tarefas de IR foram atualizados.');
    },
    onError: e => toast.error('Não foi possível confirmar: ' + e.message),
  });
  return <section className="space-y-3">
    <Button size="sm" variant="outline" onClick={() => { setAberto(!aberto); setSelecionadas(null); }}>Escolher cobertura por sócio e mês</Button>
    {aberto && <div className="rounded-lg border p-3 space-y-3">
      <p>Marque os sócios e meses que a ata vai cobrir. Cada escolha cobre o excedente inteiro; os não marcados vão para Tarefas IR. Desmarcar uma cobertura já existente gera estorno e exige motivo.</p>
      <p className="text-muted-foreground">Saldo para redistribuir: {formatCurrency(Number(data?.saldo_base || 0))}. Inclui a devolução dos abatimentos atuais antes da nova escolha.</p>
      <p className={restante < 0 ? 'font-bold text-destructive' : 'font-bold'} aria-live="polite">Saldo restante da seleção: {formatCurrency(restante)}</p>
      {isFetching && <p>Atualizando excedentes…</p>}
      {error && <p role="alert" className="text-destructive">Não foi possível carregar a seleção. <button onClick={() => void refetch()}>Tentar novamente</button></p>}
      {!isFetching && data && !itens.length && <p>Não há excedentes de sócios PF para selecionar.</p>}
      <div className="overflow-x-auto">
        <table className="w-full text-sm"><thead><tr className="text-left border-b"><th className="p-2">Cobrir</th><th className="p-2">Sócio / mês</th><th className="p-2">Distribuído</th><th className="p-2">Excedente</th><th className="p-2">IR (10% do total)</th><th className="p-2">Situação</th></tr></thead><tbody>
          {itens.map(i => {
            const chave = chaveCoberturaAta(i), marcada = escolhas.has(chave);
            const insuficiente = !marcada && Math.round(Number(i.excedente) * 100) > Math.round(restante * 100);
            return <tr key={chave} className="border-b"><td className="p-2"><input type="checkbox" aria-label={`Cobrir ${i.socio} ${i.competencia}`} checked={marcada} disabled={confirmar.isPending || isFetching || insuficiente} onChange={e => {
              const novas = new Set(escolhas); if (e.target.checked) novas.add(chave); else novas.delete(chave); setSelecionadas(novas);
            }} /></td><td className="p-2">{i.socio}<br />{formatCompetencia(i.competencia)}</td><td className="p-2 whitespace-nowrap">{formatCurrency(Number(i.total_distribuido))}</td><td className="p-2 whitespace-nowrap">{formatCurrency(Number(i.excedente))}</td><td className="p-2 whitespace-nowrap">{formatCurrency(Number(i.valor_ir))}</td><td className="p-2">{marcada ? 'Cobertura integral' : 'IR devido - não coberta'}{insuficiente && <p className="text-destructive">Saldo insuficiente para cobertura integral</p>}</td></tr>;
          })}
        </tbody></table>
      </div>
      <label className="block">Motivo {estornando ? '(obrigatório para estorno)' : '(opcional)'}<Textarea aria-label="Motivo da escolha ou estorno" value={motivo} onChange={e => setMotivo(e.target.value)} disabled={confirmar.isPending} /></label>
      {!!historico.length && <details><summary className="cursor-pointer">Histórico das últimas 50 escolhas e estornos</summary>{historico.map(h => <p key={h.id}>{itens.find(i => i.socio_id === h.socio_id)?.socio || h.socio_id} · {formatCompetencia(h.competencia)} · {h.coberta_nova ? 'Cobertura escolhida' : 'Cobertura estornada'} · {h.motivo}</p>)}</details>}
      <div className="flex flex-wrap gap-2">
        <Button disabled={!data || !itens.length || !!error || isFetching || confirmar.isPending || restante < 0 || (estornando && !motivo.trim())} onClick={() => {
          if (window.confirm('Confirmar esta cobertura? Não marcados gerarão tarefas de IR; mudanças serão registradas no extrato.')) confirmar.mutate();
        }}>{confirmar.isPending ? 'Confirmando…' : 'Confirmar cobertura'}</Button>
        <Button variant="outline" disabled={confirmar.isPending} onClick={() => { setSelecionadas(null); setMotivo(''); void refetch(); }}>Descartar seleção e atualizar</Button>
      </div>
    </div>}
  </section>;
}
