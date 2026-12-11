import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';

export interface MovimentacaoLucro {
  id: string;
  cliente_id: string;
  tipo: 'ENTRADA' | 'SAIDA';
  valor: number;
  saldo_anterior: number;
  saldo_posterior: number;
  descricao: string;
  distribuicao_id: string | null;
  competencia: string | null;
  created_at: string;
  cliente_origem_id?: string | null;
  cliente_destino_id?: string | null;
  distribuicao?: {
    status: string;
    data_distribuicao: string | null;
  } | null;
}


export function useMovimentacoesLucros(clienteId: string | null) {
  return useQuery({
    queryKey: ['movimentacoes_lucros', clienteId],
    queryFn: async () => {
      if (!clienteId) return [];
      const data: MovimentacaoLucro[] = [];
      for (let offset = 0; ; offset += 1000) {
        const { data: page, error } = await supabase
          .from('movimentacoes_lucros')
          .select('*, distribuicao:distribuicoes(status, data_distribuicao)')
          .eq('cliente_id', clienteId).order('id').range(offset, offset + 999);
        if (error) throw error;
        data.push(...page as MovimentacaoLucro[]);
        if (page.length < 1000) break;
      }
      // Ledger entries remain posted even when their source receipt is cancelled.
      // Keep both deductions and reversals; removing either changes the balance.
      const filtered = data as MovimentacaoLucro[];

      // Separate the "Saldo inicial" entry (pinned at top, no date) from the rest.
      // Transfers between companies are real movements, never "saldo inicial".
      const isSaldoInicial = (m: MovimentacaoLucro) =>
        !m.distribuicao_id &&
        !m.competencia &&
        m.tipo === 'ENTRADA' &&
        !m.cliente_origem_id &&
        !m.cliente_destino_id;
      const initials = filtered.filter(isSaldoInicial);
      const movements = filtered.filter((m) => !isSaldoInicial(m));


      // Keep only the most recent "Saldo inicial" as the current one
      const saldoInicial = initials.sort((a, b) =>
        b.created_at.localeCompare(a.created_at)
      )[0];
      const valorInicial = saldoInicial ? Number(saldoInicial.valor) : 0;

      // Sort movements chronologically by effective date (distribution date or created_at)
      const getDate = (m: MovimentacaoLucro) =>
        m.distribuicao?.data_distribuicao || m.created_at;
      // Balance received from another company (e.g. holding) is a starting balance: list it first.
      const recebida = (m: MovimentacaoLucro) => m.tipo === 'ENTRADA' && !!m.cliente_origem_id && !m.distribuicao_id;
      const chronological = [...movements].sort((a, b) => {
        if (recebida(a) !== recebida(b)) return recebida(a) ? -1 : 1;
        const da = getDate(a);
        const db = getDate(b);
        if (da === db) return a.created_at.localeCompare(b.created_at);
        return da.localeCompare(db);
      });

      // Running balance starts from initial balance and is abated by each movement
      let saldo = valorInicial;
      const recomputed = chronological.map((m) => {
        const saldoAnterior = saldo;
        const delta = m.tipo === 'ENTRADA' ? Number(m.valor) : -Number(m.valor);
        saldo = saldoAnterior + delta;
        return { ...m, saldo_anterior: saldoAnterior, saldo_posterior: saldo };
      });


      // Display: "Saldo inicial" pinned at top, then movements chronologically
      const result: MovimentacaoLucro[] = [];
      if (saldoInicial) {
        result.push({
          ...saldoInicial,
          saldo_anterior: 0,
          saldo_posterior: valorInicial,
        });
      }
      result.push(...recomputed);
      return result;
    },
    enabled: !!clienteId,
    staleTime: 0,
    refetchOnMount: 'always',
  });
}

export function useCreateMovimentacao() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (data: {
      cliente_id: string;
      tipo: 'ENTRADA' | 'SAIDA';
      valor: number;
      descricao: string;
      competencia?: string;
    }) => {
      // Get current balance
      const { data: cliente, error: clienteError } = await supabase
        .from('clientes')
        .select('saldo_lucros_acumulados')
        .eq('id', data.cliente_id)
        .single();

      if (clienteError) throw clienteError;

      const saldoAnterior = Number(cliente.saldo_lucros_acumulados);
      const saldoNovo = data.tipo === 'ENTRADA'
        ? saldoAnterior + data.valor
        : Math.max(saldoAnterior - data.valor, 0);

      // Insert movement
      const { error: movError } = await supabase
        .from('movimentacoes_lucros')
        .insert({
          cliente_id: data.cliente_id,
          tipo: data.tipo,
          valor: data.valor,
          saldo_anterior: saldoAnterior,
          saldo_posterior: saldoNovo,
          descricao: data.descricao,
          competencia: data.competencia || null,
        });

      if (movError) throw movError;

      // Update client balance
      const { error: updateError } = await supabase
        .from('clientes')
        .update({ saldo_lucros_acumulados: saldoNovo })
        .eq('id', data.cliente_id);

      if (updateError) throw updateError;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['movimentacoes_lucros'] });
      queryClient.invalidateQueries({ queryKey: ['clientes'] });
      queryClient.invalidateQueries({ queryKey: ['cliente'] });
      toast.success('Movimentação registrada com sucesso!');
    },
    onError: (error) => {
      toast.error('Erro ao registrar movimentação: ' + error.message);
    },
  });
}

export function useTransferirSaldoLucros() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (params: {
      origem_id: string;
      destino_id: string;
      valor: number;
      observacao?: string;
    }) => {
      const { origem_id, destino_id, valor, observacao } = params;
      if (origem_id === destino_id) throw new Error('Selecione uma empresa de destino diferente.');
      if (!(valor > 0)) throw new Error('Informe um valor maior que zero.');

      const { data, error } = await supabase.rpc('transferir_saldo_lucros', {
        _origem_id: origem_id,
        _destino_id: destino_id,
        _valor: valor,
        _observacao: observacao?.trim() || null,
      });
      if (error) throw error;

      const result = data as { destino?: string; valor?: number } | null;
      return {
        destino: result?.destino || 'empresa selecionada',
        valor: Number(result?.valor ?? valor),
      };
    },
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ['movimentacoes_lucros'] });
      queryClient.invalidateQueries({ queryKey: ['clientes'] });
      queryClient.invalidateQueries({ queryKey: ['cliente'] });
      toast.success(`Saldo transferido para ${res.destino}!`);
    },
    onError: (error) => {
      toast.error('Erro ao transferir saldo: ' + error.message);
    },
  });
}

