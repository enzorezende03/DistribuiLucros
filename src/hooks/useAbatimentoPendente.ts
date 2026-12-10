import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { calcularAbatimentoPendente } from '@/lib/abatimentoPendente';

export function useAbatimentoPendente(clienteId: string | null) {
  return useQuery({
    queryKey: ['distribuicoes', 'abatimento_pendente', clienteId],
    enabled: !!clienteId,
    queryFn: async () => {
      const { data: pend, error: e1 } = await supabase
        .from('distribuicoes').select('competencia').eq('cliente_id', clienteId!)
        .eq('status', 'ENVIADA_AO_CONTADOR').limit(5000);
      if (e1) throw e1;
      const comps = [...new Set((pend || []).map((d) => d.competencia))];
      if (!comps.length) return 0;
      const { data, error } = await supabase
        .from('distribuicoes')
        .select('status, competencia, distribuicao_itens(valor, socio_id, socio:socios(tipo_pessoa))')
        .eq('cliente_id', clienteId!).in('competencia', comps)
        .in('status', ['APROVADA', 'ENVIADA_AO_CONTADOR']).limit(5000);
      if (error) throw error;
      return calcularAbatimentoPendente((data as any[]).flatMap((d) =>
        (d.distribuicao_itens || []).map((i: any) => ({
          status: d.status, competencia: d.competencia, socio_id: i.socio_id,
          valor: Number(i.valor), pj: i.socio?.tipo_pessoa === 'PJ',
        }))));
    },
  });
}
