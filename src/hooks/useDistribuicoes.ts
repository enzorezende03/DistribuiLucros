import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';

export type StatusDistribuicao = 'ENVIADA_AO_CONTADOR' | 'APROVADA' | 'AJUSTE_SOLICITADO' | 'REPROVADA' | 'CANCELADA';

export type NaturezaRepasse = 'LUCRO' | 'REEMBOLSO' | 'EMPRESTIMO_MUTUO' | 'PRO_LABORE' | 'DEVOLUCAO';

export const NATUREZA_LABELS: Record<NaturezaRepasse, string> = {
  LUCRO: 'Lucro',
  REEMBOLSO: 'Reembolso',
  EMPRESTIMO_MUTUO: 'Empréstimo/Mútuo',
  PRO_LABORE: 'Pró-labore',
  DEVOLUCAO: 'Devolução',
};

export interface DistribuicaoItem {
  editado_em?: string | null;
  edicao_justificativa?: string | null;
  valor_anterior?: number | null;
  id: string;
  distribuicao_id: string;
  socio_id: string;
  valor: number;
  created_at: string;
  socio?: {
    nome: string;
    cpf: string;
  };
}

export interface Distribuicao {
  id: string;
  cliente_id: string;
  competencia: string;
  data_distribuicao: string;
  valor_total: number;
  forma_pagamento: string;
  natureza: NaturezaRepasse;
  solicitante_nome: string;
  solicitante_email: string;
  status: StatusDistribuicao;
  recibo_numero: string | null;
  recibo_pdf_url: string | null;
  justificativa_recusa?: string | null;
  created_at: string;
  updated_at: string;
  cliente?: {
    razao_social: string;
    cnpj: string;
  };
  itens?: DistribuicaoItem[];
}

export interface CreateDistribuicaoData {
  cliente_id: string;
  competencia: string;
  data_distribuicao: string;
  valor_total: number;
  forma_pagamento: string;
  natureza: NaturezaRepasse;
  solicitante_nome: string;
  solicitante_email: string;
  itens: { socio_id: string; valor: number }[];
}


export function useDistribuicoes(clienteId?: string | null, competencia?: string) {
  return useQuery({
    queryKey: ['distribuicoes', clienteId, competencia],
    queryFn: async () => {
      // When no specific client is selected (admin viewing all), load more rows
      // so the search box can find clients beyond the most recent 50 distributions.
      // Without a month filter on "all clients", cap the volume; with a month
      // filter, load every row of that month. Pages of 1000 (server max per request).
      const rowLimit = clienteId || competencia ? 20000 : 3000;
      const pageSize = 1000;
      const data: any[] = [];
      for (let from = 0; from < rowLimit; from += pageSize) {
        let query = supabase
          .from('distribuicoes')
          .select(`
            *,
            cliente:clientes(razao_social, cnpj),
            itens:distribuicao_itens(id, socio_id, valor, editado_em, edicao_justificativa, valor_anterior, socio:socios(nome, cpf))
          `)
          .order('created_at', { ascending: false })
          .order('id', { ascending: false })
          .range(from, Math.min(from + pageSize, rowLimit) - 1);
        if (clienteId) query = query.eq('cliente_id', clienteId);
        if (competencia) query = query.eq('competencia', competencia);
        const { data: page, error } = await query;
        if (error) throw error;
        data.push(...(page ?? []));
        if (!page || page.length < pageSize) break;
      }

      return (data ?? []) as unknown as Distribuicao[];
    },
  });
}

export function useDistribuicao(id: string | null) {
  return useQuery({
    queryKey: ['distribuicao', id],
    queryFn: async () => {
      if (!id) return null;
      const { data, error } = await supabase
        .from('distribuicoes')
        .select(`
          *,
          cliente:clientes(razao_social, cnpj),
          itens:distribuicao_itens(
            id, socio_id, valor, editado_em, edicao_justificativa, valor_anterior,
            socio:socios(nome, cpf)
          )
        `)
        .eq('id', id)
        .single();

      if (error) throw error;
      return data as unknown as Distribuicao;
    },
    enabled: !!id,
  });
}

export function useCreateDistribuicao() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ itens, ...distribuicao }: CreateDistribuicaoData) => {
      // Gerar número do recibo
      const { data: reciboNumero, error: reciboError } = await supabase
        .rpc('gerar_numero_recibo');

      if (reciboError) throw reciboError;

      // Criar distribuição
      const { data, error } = await supabase
        .from('distribuicoes')
        .insert({
          ...distribuicao,
          recibo_numero: reciboNumero,
        })
        .select()
        .single();

      if (error) throw error;

      // Criar itens
      const itensComDistribuicao = itens.map((item) => ({
        ...item,
        distribuicao_id: data.id,
      }));

      const { error: itensError } = await supabase
        .from('distribuicao_itens')
        .insert(itensComDistribuicao);

      if (itensError) throw itensError;

      // Best-effort admin notification — never fail the main flow if this
      // request is blocked (ad-blockers frequently block the word "notificacoes")
      // or if the network drops.
      try {
        const { data: clienteData } = await supabase
          .from('clientes')
          .select('razao_social')
          .eq('id', distribuicao.cliente_id)
          .single();

        const nomeEmpresa = clienteData?.razao_social || 'Empresa';

        await supabase.from('notificacoes').insert({
          cliente_id: distribuicao.cliente_id,
          distribuicao_id: data.id,
          titulo: `Nova distribuição recebida: ${nomeEmpresa}`,
          mensagem: `A empresa ${nomeEmpresa} enviou uma nova distribuição no valor de R$ ${distribuicao.valor_total.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}.`,
          is_admin_notificacao: true,
        });
      } catch (notifErr) {
        console.warn('Falha ao criar notificação (não crítico):', notifErr);
      }

      return data as Distribuicao;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['distribuicoes'] });
      queryClient.invalidateQueries({ queryKey: ['notificacoes'] });
      toast.success('Distribuição registrada com sucesso!');
    },
    onError: (error) => {
      toast.error('Erro ao registrar distribuição: ' + error.message);
    },
  });
}

export function useDeleteDistribuicao() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (id: string) => {
      // Delete itens first (foreign key)
      const { error: itensError } = await supabase
        .from('distribuicao_itens')
        .delete()
        .eq('distribuicao_id', id);

      if (itensError) throw itensError;

      const { error } = await supabase
        .from('distribuicoes')
        .delete()
        .eq('id', id);

      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['distribuicoes'] });
      toast.success('Distribuição excluída com sucesso!');
    },
    onError: (error) => {
      toast.error('Erro ao excluir distribuição: ' + error.message);
    },
  });
}

export function useUpdateDistribuicaoStatus() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ id, status, observacao, userId }: { id: string; status: StatusDistribuicao; observacao?: string; userId: string }) => {
      // Get current status
      const { data: current, error: fetchError } = await supabase
        .from('distribuicoes')
        .select('status, cliente_id')
        .eq('id', id)
        .single();

      if (fetchError) throw fetchError;

      const statusAnterior = current.status as StatusDistribuicao;

      // Update status (store the refusal justification when not accepted)
      const { data, error } = await supabase
        .from('distribuicoes')
        .update({
          status,
          justificativa_recusa: status === 'REPROVADA' ? (observacao || null) : null,
        })
        .eq('id', id)
        .select()
        .single();

      if (error) throw error;

      // Insert history record
      await supabase.from('distribuicao_historico').insert({
        distribuicao_id: id,
        status_anterior: statusAnterior,
        status_novo: status,
        observacao: observacao || null,
        usuario_id: userId,
      });

      // Create notification for client
      const statusLabels: Record<string, string> = {
        ENVIADA_AO_CONTADOR: 'Enviada ao Contador',
        APROVADA: 'Aprovada',
        AJUSTE_SOLICITADO: 'Ajuste Solicitado',
        REPROVADA: 'Não aprovada',
        CANCELADA: 'Cancelada',
      };

      await supabase.from('notificacoes').insert({
        cliente_id: current.cliente_id,
        distribuicao_id: id,
        titulo: `Status atualizado: ${statusLabels[status] || status}`,
        mensagem: observacao
          ? `Sua distribuição teve o status alterado para "${statusLabels[status]}". Observação: ${observacao}`
          : `Sua distribuição teve o status alterado para "${statusLabels[status]}".`,
      });

      return data as Distribuicao;
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ['distribuicoes'] });
      queryClient.invalidateQueries({ queryKey: ['distribuicao', data.id] });
      queryClient.invalidateQueries({ queryKey: ['movimentacoes_lucros'] });
      queryClient.invalidateQueries({ queryKey: ['clientes'] });
      queryClient.invalidateQueries({ queryKey: ['cliente'] });
      toast.success('Status atualizado com sucesso!');
    },
    onError: (error) => {
      toast.error('Erro ao atualizar status: ' + error.message);
    },
  });
}

export function useBatchUpdateStatus() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ ids, status, userId }: { ids: string[]; status: StatusDistribuicao; userId: string }) => {
      const statusLabels: Record<string, string> = {
        ENVIADA_AO_CONTADOR: 'Enviada ao Contador',
        APROVADA: 'Aprovada',
        AJUSTE_SOLICITADO: 'Ajuste Solicitado',
        REPROVADA: 'Não aprovada',
        CANCELADA: 'Cancelada',
      };
      const chunks: string[][] = [];
      for (let k = 0; k < ids.length; k += 50) chunks.push(ids.slice(k, k + 50));
      const atuais = (await Promise.all(chunks.map(async (c) => {
        const { data, error } = await supabase.from('distribuicoes').select('id, status, cliente_id').in('id', c);
        if (error) throw error;
        return data || [];
      }))).flat().filter((d) => d.status !== status);
      if (!atuais.length) return;
      const alvo = atuais.map((d) => d.id);
      for (let k = 0; k < alvo.length; k += 50) {
        const { error } = await supabase.from('distribuicoes').update({ status }).in('id', alvo.slice(k, k + 50));
        if (error) throw error;
      }
      const label = statusLabels[status] || status;
      await Promise.all([
        supabase.from('distribuicao_historico').insert(atuais.map((d) => ({
          distribuicao_id: d.id, status_anterior: d.status as StatusDistribuicao, status_novo: status,
          observacao: 'Aprovação em lote', usuario_id: userId,
        }))),
        supabase.from('notificacoes').insert(atuais.map((d) => ({
          cliente_id: d.cliente_id, distribuicao_id: d.id, titulo: `Status atualizado: ${label}`,
          mensagem: `Sua distribuição teve o status alterado para "${label}".`,
        }))),
      ]);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['distribuicoes'] });
      queryClient.invalidateQueries({ queryKey: ['movimentacoes_lucros'] });
      queryClient.invalidateQueries({ queryKey: ['clientes'] });
      queryClient.invalidateQueries({ queryKey: ['cliente'] });
      toast.success('Distribuições atualizadas com sucesso!');
    },
    onError: (error) => {
      toast.error('Erro ao atualizar distribuições: ' + error.message);
    },
  });
}

export function useNotificacoes(clienteId?: string | null, onlyUnread = true, isAdmin = false) {
  return useQuery({
    queryKey: ['notificacoes', clienteId, onlyUnread, isAdmin],
    queryFn: async () => {
      let query = supabase
        .from('notificacoes')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(50);

      if (onlyUnread) {
        query = query.eq('lida', false);
      }

      if (isAdmin) {
        query = query.eq('is_admin_notificacao', true);
      } else {
        query = query.eq('is_admin_notificacao', false);
        if (clienteId) {
          query = query.eq('cliente_id', clienteId);
        }
      }

      const { data, error } = await query;
      if (error) throw error;
      return data;
    },
    enabled: isAdmin || !!clienteId,
  });
}

export function useMarkNotificacaoLida() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase
        .from('notificacoes')
        .update({ lida: true })
        .eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['notificacoes'] });
    },
  });
}

export function useMarkAllNotificacoesLidas() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (clienteId: string) => {
      const { error } = await supabase
        .from('notificacoes')
        .update({ lida: true })
        .eq('cliente_id', clienteId)
        .eq('lida', false);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['notificacoes'] });
    },
  });
}
