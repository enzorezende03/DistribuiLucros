import { useAnaliseRefresh } from '@/hooks/useAnaliseRefresh';
import { ControleRecalculoAta } from '@/components/ControleRecalculoAta';
import { useState } from 'react';
import { SidebarLayout } from '@/components/layout/SidebarLayout';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/contexts/AuthContext';
import { useCliente } from '@/hooks/useClientes';
import { useMovimentacoesLucros } from '@/hooks/useMovimentacoesLucros';
import { formatCurrency, formatDate } from '@/lib/format';
import { ArrowDownCircle, ArrowUpCircle, Loader2, TrendingUp, FileText, FileDown, FileSpreadsheet } from 'lucide-react';
import { Navigate, useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { consolidarExtrato } from '@/lib/extratoConsolidado';
import { exportLucrosAcumuladosPDF, exportLucrosAcumuladosExcel, computeProjecao } from '@/lib/exportLucrosAcumulados';

export default function LucrosAcumuladosPage() {
  const navigate = useNavigate();
  const { clienteId, isImpersonating } = useAuth();
  useAnaliseRefresh(clienteId);
  const { data: cliente, isLoading: loadingCliente } = useCliente(clienteId);
  const [completo, setCompleto] = useState(false);
  const { data: movimentacoes, isLoading: loadingMov } = useMovimentacoesLucros(clienteId);
  const [exporting, setExporting] = useState<'pdf' | 'excel' | null>(null);
  const [incluirProjecao, setIncluirProjecao] = useState(true);

  if (loadingCliente) {
    return (
      <SidebarLayout>
        <div className="flex items-center justify-center min-h-[50vh]">
          <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
        </div>
      </SidebarLayout>
    );
  }

  if (!cliente?.ata_registrada) {
    return <Navigate to="/dashboard" replace />;
  }

  const handleExport = async (kind: 'pdf' | 'excel') => {
    if (!cliente) return;
    setExporting(kind);
    try {
      const params = {
        razaoSocial: cliente.razao_social,
        cnpj: cliente.cnpj,
        saldoAtual: Number(cliente.saldo_lucros_acumulados),
        movimentacoes: movimentacoes || [],
        incluirProjecao,
      };
      if (kind === 'pdf') await exportLucrosAcumuladosPDF(params);
      else await exportLucrosAcumuladosExcel(params);
      toast.success('Relatório gerado!');
    } catch (err: any) {
      toast.error('Erro ao gerar relatório: ' + (err?.message || 'desconhecido'));
    } finally {
      setExporting(null);
    }
  };

  return (
    <SidebarLayout>
      <div className="p-4 md:p-6 space-y-6 max-w-full overflow-x-hidden">
        <div className="page-header flex flex-col md:flex-row md:items-start md:justify-between gap-3">
          <div>
            <h1 className="text-2xl md:text-3xl font-bold tracking-tight">Lucros Acumulados</h1>
            <p className="text-muted-foreground">
              Controle do saldo de lucros acumulados com Ata Registrada
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <label className="flex items-center gap-2 text-sm text-muted-foreground cursor-pointer select-none">
              <input
                type="checkbox"
                className="h-4 w-4 rounded border-input accent-emerald-600"
                checked={incluirProjecao}
                onChange={(e) => setIncluirProjecao(e.target.checked)}
              />
              Incluir projeção no relatório
            </label>
            <Button
              variant="outline"
              size="sm"
              onClick={() => handleExport('pdf')}
              disabled={exporting !== null || loadingMov}
              className="gap-2"
            >
              {exporting === 'pdf' ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileDown className="h-4 w-4" />}
              PDF
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => handleExport('excel')}
              disabled={exporting !== null || loadingMov}
              className="gap-2"
            >
              {exporting === 'excel' ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileSpreadsheet className="h-4 w-4" />}
              Excel
            </Button>
          </div>
        </div>


        {/* Balance Card */}
        <Card className="border-emerald-200 dark:border-emerald-800">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground flex items-center gap-2">
              <TrendingUp className="h-4 w-4" />
              Saldo Atual de Lucros Acumulados
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-3xl md:text-4xl font-bold text-emerald-600 dark:text-emerald-400">
              {formatCurrency(Number(cliente.saldo_lucros_acumulados))}
            </p>
            <ControleRecalculoAta clienteId={clienteId} saldo={Number(cliente.saldo_lucros_acumulados)} movimentos={movimentacoes} />
            <p className="text-sm text-muted-foreground mt-2">
              Este saldo é abatido automaticamente quando distribuições não canceladas possuem valores acima de R$ 50.000,00 por sócio no mês (parte sujeita a IR).
            </p>
          </CardContent>
        </Card>

        {/* Projection Card */}
        {(() => {
          const saldo = Number(cliente.saldo_lucros_acumulados);
          const p = computeProjecao(movimentacoes || [], saldo);
          return (
            <Card>
              <CardHeader className="pb-2"><CardTitle className="text-sm">Projeção do saldo até dezembro de 2028</CardTitle></CardHeader>
              <CardContent className="space-y-3">
                {p ? <>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <div><p className="text-xs text-muted-foreground">Média mensal de abatimento líquido</p><p className="text-xl font-bold">{formatCurrency(p.mediaMensal)}</p></div>
                    <div><p className="text-xs text-muted-foreground">Mensal necessário para zerar até dez/2028</p><p className="text-xl font-bold">{p.mensalNecessario === null ? 'Prazo encerrado' : formatCurrency(p.mensalNecessario)}</p></div>
                    <div><p className="text-xs text-muted-foreground">Saldo previsto em dez/2028</p><p className="text-xl font-bold">{formatCurrency(p.saldoNoLimite)}</p></div>
                  </div>
                  <p className="text-sm text-muted-foreground">Base: {p.mesesQtd} meses com abatimento líquido no ano, incluindo estornos. Data de corte: {formatDate(p.corte.toISOString())} · {p.mesesAteLimite} meses futuros. Considera os pendentes no saldo e não prevê novas transferências.</p>
                  <p className="text-sm text-muted-foreground">O saldo remanescente após dezembro de 2028 perde a isenção; essa data não significa que o saldo necessariamente será esgotado.</p>
                </> : <p className="text-sm text-muted-foreground">{saldo <= 0 ? 'Empresa sem saldo disponível na ata.' : 'Ainda não há abatimentos líquidos no ano suficientes para projetar o saldo.'}</p>}
              </CardContent>
            </Card>
          );
        })()}

        {/* Movement History */}
        <Card>
          <CardHeader>
            <CardTitle className="text-lg flex items-center gap-2">
              <FileText className="h-5 w-5" />
              Extrato de Movimentações
            </CardTitle>
            {isImpersonating && (
              <Button variant="ghost" size="sm" className="self-start px-0 text-xs text-muted-foreground" onClick={() => setCompleto((v) => !v)}>
                {completo ? 'Ver extrato resumido por mês' : 'Ver extrato completo (com estornos) – uso interno'}
              </Button>
            )}
          </CardHeader>
          <CardContent>
            {loadingMov ? (
              <div className="flex items-center justify-center py-8">
                <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
              </div>
            ) : movimentacoes && movimentacoes.length > 0 ? (
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Data</TableHead>
                      <TableHead>Tipo</TableHead>
                      <TableHead>Descrição</TableHead>
                      <TableHead className="text-right">Valor</TableHead>
                      <TableHead className="text-right">Saldo Anterior</TableHead>
                      <TableHead className="text-right">Saldo Posterior</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {(completo ? movimentacoes.map((mov) => ({
                      key: mov.id,
                      distribuicao_id: mov.distribuicao_id as string | null,
                      data: mov.distribuicao_id ? (mov.distribuicao?.data_distribuicao || mov.created_at) : null,
                      tipo: mov.tipo, descricao: mov.descricao, valor: Number(mov.valor),
                      saldo_anterior: Number(mov.saldo_anterior), saldo_posterior: Number(mov.saldo_posterior),
                    })) : consolidarExtrato(movimentacoes).map((l, i) => ({ ...l, key: `c${i}`, distribuicao_id: null as string | null }))).map((mov) => (
                      <TableRow
                        key={mov.key}
                        className={mov.distribuicao_id ? 'cursor-pointer hover:bg-muted/50' : ''}
                        onClick={() => mov.distribuicao_id && navigate(`/distribuicoes/editar/${mov.distribuicao_id}`)}
                      >
                        <TableCell className="whitespace-nowrap">
                          {mov.data ? formatDate(mov.data) : <span className="text-muted-foreground">—</span>}
                        </TableCell>
                        <TableCell>
                          {mov.tipo === 'ENTRADA' ? (
                            <Badge variant="outline" className="gap-1 text-emerald-600 border-emerald-300">
                              <ArrowUpCircle className="h-3 w-3" />
                              Entrada
                            </Badge>
                          ) : (
                            <Badge variant="outline" className="gap-1 text-red-600 border-red-300">
                              <ArrowDownCircle className="h-3 w-3" />
                              Saída
                            </Badge>
                          )}
                        </TableCell>
                        <TableCell className="whitespace-normal break-words">
                          {mov.descricao}
                        </TableCell>
                        <TableCell className={`text-right font-medium ${mov.tipo === 'ENTRADA' ? 'text-emerald-600' : 'text-red-600'}`}>
                          {mov.tipo === 'ENTRADA' ? '+' : '-'}{formatCurrency(mov.valor)}
                        </TableCell>
                        <TableCell className="text-right text-muted-foreground">
                          {formatCurrency(mov.saldo_anterior)}
                        </TableCell>
                        <TableCell className="text-right font-medium">
                          {formatCurrency(mov.saldo_posterior)}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            ) : (
              <div className="text-center py-8">
                <FileText className="h-12 w-12 text-muted-foreground/50 mx-auto mb-4" />
                <p className="text-muted-foreground">Nenhuma movimentação registrada.</p>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </SidebarLayout>
  );
}
