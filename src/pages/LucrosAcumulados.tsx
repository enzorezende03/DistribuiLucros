import { useAbatimentoPendente } from '@/hooks/useAbatimentoPendente';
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
import { exportLucrosAcumuladosPDF, exportLucrosAcumuladosExcel } from '@/lib/exportLucrosAcumulados';

export default function LucrosAcumuladosPage() {
  const navigate = useNavigate();
  const { clienteId } = useAuth();
  const { data: cliente, isLoading: loadingCliente } = useCliente(clienteId);
  const { data: movimentacoes, isLoading: loadingMov } = useMovimentacoesLucros(clienteId);
  const { data: pendente = 0 } = useAbatimentoPendente(clienteId);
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
              {formatCurrency(Math.max(Number(cliente.saldo_lucros_acumulados) - pendente, 0))}
            </p>
            {pendente > 0 && (
              <p className="text-xs text-muted-foreground mt-1">
                Já considera {formatCurrency(pendente)} de lançamentos aguardando aprovação do contador.
              </p>
            )}
            <p className="text-sm text-muted-foreground mt-2">
              Este saldo é abatido automaticamente quando distribuições aprovadas possuem valores acima de R$ 50.000,00 por sócio no mês (parte sujeita a IR).
            </p>
          </CardContent>
        </Card>

        {/* Projection Card */}
        {(() => {
          const abatimentos = (movimentacoes || []).filter(
            (m) => m.tipo === 'SAIDA' && m.distribuicao_id
          );
          const saldo = Number(cliente.saldo_lucros_acumulados) || 0;
          if (abatimentos.length === 0 || saldo <= 0) {
            return (
              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm font-medium text-muted-foreground flex items-center gap-2">
                    <TrendingUp className="h-4 w-4" />
                    Projeção de Esgotamento
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <p className="text-sm text-muted-foreground">
                    {saldo <= 0
                      ? 'Saldo já esgotado. As próximas distribuições acima de R$ 50.000/sócio terão incidência de 10% de IR.'
                      : 'Ainda não há histórico de abatimentos suficiente para projetar o esgotamento do saldo.'}
                  </p>
                </CardContent>
              </Card>
            );
          }

          // Group abatements by competencia (month) to get true monthly average
          const porMes = new Map<string, number>();
          abatimentos.forEach((m) => {
            const key = m.competencia || (m.distribuicao?.data_distribuicao || m.created_at).slice(0, 7);
            porMes.set(key, (porMes.get(key) || 0) + Number(m.valor));
          });
          const valores = Array.from(porMes.values());
          const mediaMensal = valores.reduce((a, b) => a + b, 0) / valores.length;
          const mesesRestantes = mediaMensal > 0 ? saldo / mediaMensal : 0;
          const mesesInt = Math.floor(mesesRestantes);
          const dataEsgotamento = new Date();
          dataEsgotamento.setMonth(dataEsgotamento.getMonth() + Math.ceil(mesesRestantes));
          // Lei 15.270/2025: a isenção via lucros acumulados vale apenas até dez/2028
          const limiteLei = new Date(2028, 11, 1);
          const passaDoLimite = dataEsgotamento > limiteLei;
          if (passaDoLimite) dataEsgotamento.setTime(limiteLei.getTime());
          const mesAno = dataEsgotamento.toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' });

          return (
            <Card className="border-amber-200 dark:border-amber-800">
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-medium text-muted-foreground flex items-center gap-2">
                  <TrendingUp className="h-4 w-4" />
                  Projeção de Esgotamento do Saldo
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div>
                    <p className="text-xs text-muted-foreground">Média mensal de abatimento</p>
                    <p className="text-xl font-bold text-amber-700 dark:text-amber-400">
                      {formatCurrency(mediaMensal)}
                    </p>
                    <p className="text-[11px] text-muted-foreground">
                      baseada em {valores.length} {valores.length === 1 ? 'mês' : 'meses'} com excedente
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground">Meses estimados até esgotar</p>
                    <p className="text-xl font-bold text-amber-700 dark:text-amber-400">
                      {mesesInt} {mesesInt === 1 ? 'mês' : 'meses'}
                      {mesesRestantes - mesesInt > 0.1 && ' aprox.'}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground">Previsão de esgotamento</p>
                    <p className="text-xl font-bold text-amber-700 dark:text-amber-400 capitalize">
                      {mesAno}
                    </p>
                    {passaDoLimite && (
                      <p className="text-[11px] text-muted-foreground">
                        limite da isenção pela lei
                      </p>
                    )}
                  </div>
                </div>
                <p className="text-sm text-muted-foreground border-t pt-3">
                  A partir do esgotamento, distribuições acima de R$ 50.000,00 por sócio no mês passarão a ter incidência de <strong>10% de IR</strong> sobre o excedente.
                  {passaDoLimite && (
                    <> A isenção via lucros acumulados vale até <strong>dezembro de 2028</strong> (Lei 15.270/2025) — o que sobrar de saldo após essa data não terá mais a isenção.</>
                  )}
                </p>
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
                    {movimentacoes.map((mov) => (
                      <TableRow 
                        key={mov.id}
                        className={mov.distribuicao_id ? 'cursor-pointer hover:bg-muted/50' : ''}
                        onClick={() => mov.distribuicao_id && navigate(`/distribuicoes/editar/${mov.distribuicao_id}`)}
                      >
                        <TableCell className="whitespace-nowrap">
                          {mov.distribuicao_id
                            ? formatDate(mov.distribuicao?.data_distribuicao || mov.created_at)
                            : <span className="text-muted-foreground">—</span>}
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
