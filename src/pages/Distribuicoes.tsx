import { useState, useCallback, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { ExportDistribuicoesDialog } from '@/components/ExportDistribuicoesDialog';
import { Textarea } from '@/components/ui/textarea';
import { SidebarLayout } from '@/components/layout/SidebarLayout';
import { supabase } from '@/integrations/supabase/client';
import { useUrlParam, useUrlParamsUpdater } from '@/hooks/useUrlState';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useDistribuicoes, useUpdateDistribuicaoStatus, useDeleteDistribuicao, useBatchUpdateStatus, type StatusDistribuicao, type Distribuicao } from '@/hooks/useDistribuicoes';
import { useSocios } from '@/hooks/useSocios';
import { useClientes, useCliente } from '@/hooks/useClientes';
import { exportDistribuicoesTelaPDF, exportDistribuicoesTelaExcel, type LinhaExport } from '@/lib/exportDistribuicoesTela';
import { FileDown, FileSpreadsheet, Upload , Pencil } from 'lucide-react';
import { ImportDistribuicoesDialog } from '@/components/ImportDistribuicoesDialog';

import { useConfirmacoes, useConfirmacoesNaoHouve, useUpdateConfirmacaoStatus, useUpdateConfirmacao, useDeleteConfirmacao, type Confirmacao } from '@/hooks/useConfirmacoes';
import { useAuth } from '@/contexts/AuthContext';
import { formatCurrency, formatDate, formatDateTime, formatCompetencia } from '@/lib/format';
import { toast } from 'sonner';
import { Link } from 'react-router-dom';
import {
  Plus,
  Search,
  FileText,
  Loader2,
  Download,
  Eye,
  MoreHorizontal,
  Trash2,
  CheckSquare,
  AlertTriangle,
} from 'lucide-react';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import { cn } from '@/lib/utils';
import { useLanguage } from '@/contexts/LanguageContext';

const statusKeys: Record<StatusDistribuicao, string> = {
  ENVIADA_AO_CONTADOR: 'status.ENVIADA_AO_CONTADOR',
  APROVADA: 'status.APROVADA',
  AJUSTE_SOLICITADO: 'status.AJUSTE_SOLICITADO',
  REPROVADA: 'status.REPROVADA',
  CANCELADA: 'status.CANCELADA',
};

const statusClassNames: Record<StatusDistribuicao, string> = {
  ENVIADA_AO_CONTADOR: 'status-recebida',
  APROVADA: 'status-aprovada',
  AJUSTE_SOLICITADO: 'status-ajuste-solicitado',
  REPROVADA: 'status-reprovada',
  CANCELADA: 'status-cancelada',
};

export default function DistribuicoesPage() {
  const { isAdmin, clienteId, isImpersonating, userRole } = useAuth();
  const { user } = useAuth();
  const { t } = useLanguage();
  const { data: clientes } = useClientes();
  const updateUrlParams = useUrlParamsUpdater();
  const [selectedClienteParam] = useUrlParam('cliente');
  const selectedClienteId = selectedClienteParam || null;
  const queryClienteId = isAdmin ? selectedClienteId : clienteId;
  const { data: socios } = useSocios(queryClienteId);
  const [selectedStatusParam, setSelectedStatusParam] = useUrlParam('status');
  const selectedStatus = (selectedStatusParam as StatusDistribuicao) || null;
  const [selectedSocioParam, setSelectedSocioParam] = useUrlParam('socio');
  const selectedSocioId = selectedSocioParam || null;
  const [selectedCompetenciaParam, setSelectedCompetenciaParam] = useUrlParam('competencia');
  const selectedCompetencia = selectedCompetenciaParam || null;
  const [isExportOpen, setIsExportOpen] = useState(false);
  const [isImportTelaOpen, setIsImportTelaOpen] = useState(false);

  const [exportingTela, setExportingTela] = useState<'pdf' | 'excel' | null>(null);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const batchUpdate = useBatchUpdateStatus();
  
  const filterClienteId = isAdmin ? selectedClienteId : clienteId;
  const { data: distribuicoes, isLoading } = useDistribuicoes(
    filterClienteId,
    isAdmin && !filterClienteId ? selectedCompetencia || undefined : undefined
  );
  const { data: confirmacoes } = useConfirmacoes(filterClienteId);
  const { data: confirmacoesNaoHouve } = useConfirmacoesNaoHouve();
  const [search, setSearch] = useUrlParam('busca');
  // Debounce search to avoid re-running the heavy filter on every keystroke.
  const [searchInput, setSearchInput] = useState(search);
  useEffect(() => { setSearchInput(search); }, [search]);
  useEffect(() => {
    if (searchInput === search) return;
    const t = setTimeout(() => setSearch(searchInput || null), 250);
    return () => clearTimeout(t);
  }, [searchInput, search, setSearch]);
  const [viewingDistribuicao, setViewingDistribuicao] = useState<string | null>(null);

  const setSelectedClienteId = useCallback((value: string | null) => {
    updateUrlParams({ cliente: value, socio: null });
  }, [updateUrlParams]);

  const setSelectedStatus = useCallback((value: StatusDistribuicao | null) => {
    setSelectedStatusParam(value);
  }, [setSelectedStatusParam]);

  const setSelectedSocioId = useCallback((value: string | null) => {
    setSelectedSocioParam(value);
  }, [setSelectedSocioParam]);

  const setSelectedCompetencia = useCallback((value: string | null) => {
    setSelectedCompetenciaParam(value);
  }, [setSelectedCompetenciaParam]);

  // Build unique competencias from data for month filter
  const competencias = Array.from(new Set([
    ...(distribuicoes?.map(d => d.competencia) || []),
    ...Array.from({ length: 36 }, (_, i) => {
      const dt = new Date(); dt.setDate(1); dt.setMonth(dt.getMonth() - i);
      return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`;
    }),
    ...(selectedCompetencia ? [selectedCompetencia] : []),
  ])).sort().reverse();

  // Build unique socios list for admin (from all distributions when no client selected)
  const allSociosFromDist = (() => {
    if (!isAdmin) return null;
    const map = new Map<string, string>();
    distribuicoes?.forEach(d => {
      d.itens?.forEach(item => {
        if (item.socio_id && item.socio?.nome) {
          map.set(item.socio_id, item.socio.nome);
        }
      });
    });
    return Array.from(map.entries()).map(([id, nome]) => ({ id, nome })).sort((a, b) => a.nome.localeCompare(b.nome));
  })();

  const filteredDistribuicoes = useMemo(() => {
    let list = distribuicoes;
    if (selectedStatus) list = list?.filter((d) => d.status === selectedStatus);
    if (selectedCompetencia) list = list?.filter((d) => d.competencia === selectedCompetencia);
    return list;
  }, [distribuicoes, selectedStatus, selectedCompetencia]);

  // Unified row model: normal distribution items + "não houve" declarations
  type BaseRow = {
    rowKey: string;
    kind: 'dist' | 'naohouve';
    id: string;
    cliente_id: string;
    cliente?: { razao_social: string; cnpj: string };
    competencia: string;
    status: StatusDistribuicao;
    rowValor: number;
    /** Data/hora em que o cliente preencheu a informação */
    registrado_em: string;
    /** Justificativa informada pelo time interno ao não aprovar */
    justificativa: string | null;
    editado_em?: string | null;
    edicao_justificativa?: string | null;
  };
  type DistRow = BaseRow & {
    kind: 'dist';
    dist: Distribuicao;
    item: NonNullable<Distribuicao['itens']>[number] | null;
    reciboDisplay: string;
    multiSocios: boolean;
    socioIndex: number;
    data_ref: string;
  };
  type NaoHouveRow = BaseRow & {
    kind: 'naohouve';
    confirmacao: Confirmacao & { cliente?: { razao_social: string; cnpj: string } | null };
    data_ref: string;
    observacao: string | null;
  };
  type RowUnion = DistRow | NaoHouveRow;

  const visibleRows: RowUnion[] = useMemo(() => {
  const distRows: DistRow[] = (filteredDistribuicoes || []).flatMap((d) => {
    const itens = d.itens && d.itens.length > 0 ? d.itens : [null];
    const multi = (d.itens?.length || 0) > 1;
    return itens.map((item, idx) => ({
      kind: 'dist' as const,
      dist: d,
      id: d.id,
      cliente_id: d.cliente_id,
      cliente: d.cliente,
      competencia: d.competencia,
      status: d.status,
      rowKey: item ? `d-${d.id}-${item.id}` : `d-${d.id}`,
      item,
      rowValor: item ? Number(item.valor) : Number(d.valor_total),
      reciboDisplay: multi && item
        ? `${d.recibo_numero || ''}-${String.fromCharCode(65 + idx)}`
        : (d.recibo_numero || ''),
      multiSocios: multi,
      socioIndex: idx,
      data_ref: d.data_distribuicao,
      registrado_em: d.created_at,
      justificativa: (d as any).justificativa_recusa ?? null,
      editado_em: item ? (item.editado_em ?? null) : ((d as any).editado_em ?? null),
      edicao_justificativa: item ? (item.edicao_justificativa ?? null) : ((d as any).edicao_justificativa ?? null),
    }));
  });

  // Não houve rows: filter by client visibility and competência
  const naoHouveSource = (isAdmin ? (confirmacoesNaoHouve || []) : (confirmacoes || []).filter((c) => c.resposta === 'NAO_HOUVE'));
  const naoHouveRows: NaoHouveRow[] = (naoHouveSource as any[])
    .filter((c: any) => !filterClienteId || c.cliente_id === filterClienteId)
    .filter((c: any) => !selectedCompetencia || c.competencia === selectedCompetencia)
    .filter((c: any) => !selectedStatus || c.status === selectedStatus)
    .map((c: any) => ({
      kind: 'naohouve' as const,
      confirmacao: c,
      id: c.id,
      cliente_id: c.cliente_id,
      cliente: c.cliente ? { razao_social: c.cliente.razao_social, cnpj: c.cliente.cnpj } : undefined,
      competencia: c.competencia,
      status: (c.status || 'ENVIADA_AO_CONTADOR') as StatusDistribuicao,
      rowKey: `n-${c.id}`,
      rowValor: 0,
      data_ref: c.created_at,
      registrado_em: c.created_at,
      justificativa: c.justificativa_recusa ?? null,
      observacao: c.observacao,
    }));

  let rows: RowUnion[] = [...distRows, ...naoHouveRows];
  if (selectedSocioId) {
    rows = rows.filter((r) => r.kind === 'dist' && (r as DistRow).item?.socio_id === selectedSocioId);
  }
  if (search) {
    const s = search.toLowerCase();
    const sDigits = s.replace(/\D/g, '');
    rows = rows.filter((r) => {
      if (r.kind === 'dist') {
        const dr = r as DistRow;
        return (
          dr.reciboDisplay.toLowerCase().includes(s) ||
          dr.dist.recibo_numero?.toLowerCase().includes(s) ||
          dr.cliente?.razao_social?.toLowerCase().includes(s) ||
          (sDigits && dr.cliente?.cnpj?.replace(/\D/g, '').includes(sDigits)) ||
          dr.item?.socio?.nome?.toLowerCase().includes(s)
        );
      }
      return (
        r.cliente?.razao_social?.toLowerCase().includes(s) ||
        (sDigits && r.cliente?.cnpj?.replace(/\D/g, '').includes(sDigits)) ||
        'não houve'.includes(s) ||
        'nao houve'.includes(s)
      );
    });
  }
  // Sort by data_ref desc so newest are on top
  rows.sort((a, b) => (b.data_ref || '').localeCompare(a.data_ref || ''));
    return rows;
  }, [filteredDistribuicoes, isAdmin, confirmacoesNaoHouve, confirmacoes, filterClienteId, selectedCompetencia, selectedStatus, selectedSocioId, search]);

  const totalPeriodo = visibleRows
    .filter((r) => r.kind === 'dist' && r.status !== 'CANCELADA')
    .reduce((sum, r) => sum + (r.rowValor || 0), 0);
  const totalDistribuicoesUnicas = new Set(
    visibleRows.filter((r) => r.kind === 'dist' && r.status !== 'CANCELADA').map((r) => r.id)
  ).size;
  const totalNaoHouveVisiveis = visibleRows.filter((r) => r.kind === 'naohouve' && r.status !== 'CANCELADA').length;

  const totalSelecionado = (filteredDistribuicoes || [])
    .filter((d) => selectedIds.has(d.id) && d.status !== 'CANCELADA')
    .reduce((sum, d) => sum + Number(d.valor_total || 0), 0);

  const { data: clienteAtual } = useCliente(!isAdmin ? clienteId : null);

  const handleExportTela = async (kind: 'pdf' | 'excel') => {
    if (visibleRows.length === 0) {
      toast.error('Não há informações na tela para exportar.');
      return;
    }
    setExportingTela(kind);
    try {
      const linhas: LinhaExport[] = visibleRows.map((r) => ({
        recibo: r.kind === 'dist' ? (r as DistRow).reciboDisplay : '',
        socio: r.kind === 'dist' ? ((r as DistRow).item?.socio?.nome || '') : '',
        data: r.data_ref,
        valor: r.rowValor || 0,
        status: t(statusKeys[r.status]),
        tipo: r.kind,
        competencia: r.competencia,
      }));
      const params = {
        razaoSocial: clienteAtual?.razao_social || 'Empresa',
        cnpj: clienteAtual?.cnpj || '',
        linhas,
        total: totalPeriodo,
        qtdDistribuicoes: totalDistribuicoesUnicas,
        filtrosLabel: [
          selectedCompetencia ? `Mês: ${formatCompetencia(selectedCompetencia)}` : 'Todos os meses',
          selectedStatus ? `Situação: ${t(statusKeys[selectedStatus as StatusDistribuicao])}` : null,
          search ? `Busca: ${search}` : null,
        ].filter(Boolean).join('  •  '),
      };
      if (kind === 'pdf') await exportDistribuicoesTelaPDF(params);
      else await exportDistribuicoesTelaExcel(params);
      toast.success('Arquivo gerado!');
    } catch (err: any) {
      toast.error('Não foi possível gerar o arquivo: ' + (err?.message || 'erro desconhecido'));
    } finally {
      setExportingTela(null);
    }
  };


  return (
    <SidebarLayout>
      <div className="p-4 md:p-6 space-y-4 md:space-y-6 max-w-full overflow-x-hidden">
        <div className="page-header">
          <div>
            <h1 className="text-2xl md:text-3xl font-bold tracking-tight">{t('distributions.title')}</h1>
            <p className="text-muted-foreground">
              {isAdmin ? t('distributions.subtitle') : t('distributions.clientSubtitle')}
            </p>
          </div>
          <div className="flex gap-2">
            {isAdmin && (
              <>
                <Button variant="outline" className="gap-2" onClick={() => setIsExportOpen(true)}>
                  <Download className="h-4 w-4" />
                  {t('distributions.export')}
                </Button>
                {selectedIds.size > 0 && (
                  <Button
                    className="gap-2"
                    disabled={batchUpdate.isPending}
                    onClick={() => {
                      if (!user?.id) return;
                      const enviadasIds = Array.from(selectedIds).filter(id => {
                        const d = filteredDistribuicoes?.find(dist => dist.id === id);
                        return d?.status === 'ENVIADA_AO_CONTADOR';
                      });
                      if (enviadasIds.length === 0) {
                        toast.error(t('distributions.selectSentStatus'));
                        return;
                      }
                      batchUpdate.mutate(
                        { ids: enviadasIds, status: 'APROVADA', userId: user.id },
                        { onSuccess: () => setSelectedIds(new Set()) }
                      );
                    }}
                  >
                    {batchUpdate.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckSquare className="h-4 w-4" />}
                    {t('distributions.confirmReceipt')} ({selectedIds.size})
                  </Button>
                )}
              </>
            )}
            {!isAdmin && (
              <>
                <Button
                  variant="outline"
                  className="gap-2"
                  disabled={exportingTela !== null || isLoading}
                  onClick={() => handleExportTela('pdf')}
                >
                  {exportingTela === 'pdf' ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileDown className="h-4 w-4" />}
                  PDF
                </Button>
                <Button
                  variant="outline"
                  className="gap-2"
                  disabled={exportingTela !== null || isLoading}
                  onClick={() => handleExportTela('excel')}
                >
                  {exportingTela === 'excel' ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileSpreadsheet className="h-4 w-4" />}
                  Excel
                </Button>
                <Button
                  variant="outline"
                  className="gap-2"
                  onClick={() => setIsImportTelaOpen(true)}
                >
                  <Upload className="h-4 w-4" />
                  Importar planilha
                </Button>
              </>
            )}

            {!isAdmin && (
              <Link to="/distribuicoes/nova">
                <Button className="gap-2">
                  <Plus className="h-4 w-4" />
                  {t('distributions.new')}
                </Button>
              </Link>
            )}
          </div>
        </div>

        <Card>
          <CardHeader>
            <div className="flex flex-col gap-4">
              <CardTitle className="text-lg">{t('distributions.list')}</CardTitle>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                {isAdmin && (
                  <Select
                    value={selectedClienteId || 'all'}
                    onValueChange={(v) => setSelectedClienteId(v === 'all' ? null : v)}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder={t('distributions.filterByClient')} />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">{t('distributions.allClients')}</SelectItem>
                      {clientes?.map((cliente) => (
                        <SelectItem key={cliente.id} value={cliente.id}>
                          {cliente.razao_social}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
                <Select
                  value={selectedStatus || 'all'}
                  onValueChange={(v) => setSelectedStatus(v === 'all' ? null : (v as StatusDistribuicao))}
                >
                  <SelectTrigger>
                    <SelectValue placeholder={t('distributions.filterByStatus')} />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">{t('distributions.allStatuses')}</SelectItem>
                    {Object.keys(statusKeys).map((key) => (
                      <SelectItem key={key} value={key}>
                        {t(statusKeys[key as StatusDistribuicao])}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {(() => {
                  const sociosList = isAdmin ? allSociosFromDist : socios?.filter(s => s.ativo);
                  return sociosList && sociosList.length > 0 ? (
                    <Select
                      value={selectedSocioId || 'all'}
                      onValueChange={(v) => setSelectedSocioId(v === 'all' ? null : v)}
                    >
                      <SelectTrigger>
                        <SelectValue placeholder={t('distributions.filterByPartner')} />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">{t('distributions.allPartners')}</SelectItem>
                        {sociosList.map((socio) => (
                          <SelectItem key={socio.id} value={socio.id}>
                            {socio.nome}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  ) : null;
                })()}
                <Select
                  value={selectedCompetencia || 'all'}
                  onValueChange={(v) => setSelectedCompetencia(v === 'all' ? null : v)}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Filtrar por mês" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">Todos os meses</SelectItem>
                    {competencias.map((comp) => (
                      <SelectItem key={comp} value={comp}>
                        {formatCompetencia(comp)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <div className="relative">
                  <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    placeholder={t('distributions.search')}
                    value={searchInput}
                    onChange={(e) => setSearchInput(e.target.value)}
                    className="pl-9"
                  />
                </div>
              </div>
            </div>
          </CardHeader>
          <CardContent className="px-2 sm:px-6">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-muted/30 px-4 py-3">
              <div className="text-sm text-muted-foreground">
                Total distribuído no período selecionado
                <span className="ml-2 text-xs">
                  ({totalDistribuicoesUnicas} {totalDistribuicoesUnicas === 1 ? 'distribuição' : 'distribuições'}, não considera canceladas)
                </span>
              </div>
              <div className="flex items-center gap-4">
                {isAdmin && selectedIds.size > 0 && (
                  <div className="flex items-center gap-2 rounded-md border border-primary/30 bg-primary/5 px-3 py-1.5">
                    <span className="text-xs text-muted-foreground">
                      Selecionadas ({selectedIds.size}):
                    </span>
                    <span className="text-base font-semibold money-value text-primary">
                      {formatCurrency(totalSelecionado)}
                    </span>
                    <button
                      type="button"
                      onClick={() => setSelectedIds(new Set())}
                      className="text-xs text-muted-foreground hover:text-foreground underline underline-offset-2"
                    >
                      limpar
                    </button>
                  </div>
                )}
                <div className="flex flex-col items-end">
                  <div className="text-xl font-semibold money-value text-emerald-600 dark:text-emerald-400">
                    {formatCurrency(totalPeriodo)}
                  </div>
                  {totalNaoHouveVisiveis > 0 && (
                    <div className="text-xs text-muted-foreground mt-0.5">
                      + {totalNaoHouveVisiveis} declaração{totalNaoHouveVisiveis === 1 ? '' : 'ões'} de "não houve"
                    </div>
                  )}
                </div>
              </div>
            </div>

            {isLoading ? (
              <div className="flex items-center justify-center py-12">
                <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
              </div>
            ) : visibleRows && visibleRows.length > 0 ? (
              <>
                {/* Mobile card layout */}
                <div className="space-y-3 sm:hidden">
                  {visibleRows.map((row) => {
                    if (row.kind === 'naohouve') {
                      return (
                        <div key={row.rowKey} className="rounded-lg border border-amber-500/40 bg-amber-50/40 dark:bg-amber-950/10 p-4 space-y-2">
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2 min-w-0">
                              <div className="h-8 w-8 rounded-lg bg-amber-100 dark:bg-amber-900/40 flex items-center justify-center shrink-0">
                                <AlertTriangle className="h-4 w-4 text-amber-600 dark:text-amber-400" />
                              </div>
                              <div className="min-w-0">
                                <span className="text-sm font-semibold">Não houve distribuição</span>
                                <p className="text-xs text-muted-foreground">{formatCompetencia(row.competencia)}</p>
                              </div>
                            </div>
                            <NaoHouveActions row={row} isAdmin={isAdmin} />
                          </div>
                          {isAdmin && (
                            <p className="text-sm text-muted-foreground truncate">{row.cliente?.razao_social}</p>
                          )}
                          {row.observacao && (
                            <p className="text-xs italic text-muted-foreground">{row.observacao}</p>
                          )}
                          <div className="flex items-center justify-between gap-2">
                            <StatusBadge status={row.status} />
                            <span className="text-xs text-muted-foreground">{formatDate(row.data_ref)}</span>
                          </div>
                          {row.status === 'REPROVADA' && (
                            <RecusaMotivo justificativa={row.justificativa} />
                          )}
                          {isAdmin && (
                            <p className="text-xs text-muted-foreground">Preenchido em {formatDateTime(row.registrado_em)}</p>
                          )}
                        </div>
                      );
                    }
                    const dr = row as DistRow;
                    return (
                      <div key={dr.rowKey} className="rounded-lg border p-4 space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2 min-w-0">
                            <div className="h-8 w-8 rounded-lg bg-accent/10 flex items-center justify-center shrink-0">
                              <FileText className="h-4 w-4 text-accent" />
                            </div>
                            <span className="font-mono text-sm truncate">{dr.reciboDisplay}</span>
                          </div>
                          <DistribuicaoActions
                            distribuicao={dr.dist}
                            isAdmin={isAdmin}
                            onView={() => setViewingDistribuicao(dr.id)}
                          />
                        </div>
                        {isAdmin && (
                          <p className="text-sm text-muted-foreground truncate">{dr.cliente?.razao_social}</p>
                        )}
                        <p className="text-sm font-medium truncate">{dr.item?.socio?.nome || '—'}</p>
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold money-value text-sm">{formatCurrency(dr.rowValor)}</span>
                        </div>
                        <div className="flex items-center justify-between gap-2">
                          <StatusBadgeWithHistory distribuicaoId={dr.id} status={dr.status} isAdmin={isAdmin} isRealAdmin={userRole?.role === 'admin'} />
                          <EditadaBadge editadoEm={dr.editado_em} justificativa={dr.edicao_justificativa} />
                          <span className="text-xs text-muted-foreground">{formatDate(dr.data_ref)}</span>
                        </div>
                        {dr.status === 'REPROVADA' && (
                          <RecusaMotivo justificativa={dr.justificativa} />
                        )}
                        {isAdmin && (
                          <p className="text-xs text-muted-foreground">Preenchido em {formatDateTime(dr.registrado_em)}</p>
                        )}
                      </div>
                    );
                  })}
                </div>

                {/* Desktop table layout */}
                <div className="rounded-md border overflow-x-auto hidden sm:block">
                  <Table>
                    <TableHeader>
                      <TableRow>
                       {isAdmin && (
                          <TableHead className="w-[160px]">
                            <label className="flex items-center gap-2 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={(() => {
                                  const ids = Array.from(new Set(visibleRows.filter(r => r.kind === 'dist').map((r) => r.id)));
                                  return ids.length > 0 && ids.every((id) => selectedIds.has(id));
                                })()}
                                onChange={(e) => {
                                  if (e.target.checked) {
                                    setSelectedIds(new Set(visibleRows.filter(r => r.kind === 'dist').map((r) => r.id)));
                                  } else {
                                    setSelectedIds(new Set());
                                  }
                                }}
                                className="h-4 w-4 rounded border-input"
                              />
                              <span className="text-xs font-medium">{t('distributions.selectAll')}</span>
                            </label>
                          </TableHead>
                        )}
                        <TableHead>{t('distributions.receipt')}</TableHead>
                        {isAdmin && <TableHead className="hidden md:table-cell">{t('distributions.client')}</TableHead>}
                        <TableHead>Sócio</TableHead>
                        <TableHead>{t('distributions.date')}</TableHead>
                        <TableHead className="text-right">{t('distributions.value')}</TableHead>
                        <TableHead>{t('distributions.status')}</TableHead>
                        {isAdmin && <TableHead className="hidden lg:table-cell whitespace-nowrap">Preenchido em</TableHead>}
                        <TableHead className="w-[50px]"></TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {visibleRows.map((row) => {
                        if (row.kind === 'naohouve') {
                          return (
                            <TableRow key={row.rowKey} className="table-row-interactive bg-amber-50/30 dark:bg-amber-950/10">
                              {isAdmin && <TableCell />}
                              <TableCell>
                                <div className="flex items-center gap-3">
                                  <div className="h-9 w-9 rounded-lg bg-amber-100 dark:bg-amber-900/40 flex items-center justify-center shrink-0">
                                    <AlertTriangle className="h-4 w-4 text-amber-600 dark:text-amber-400" />
                                  </div>
                                  <div>
                                    <span className="text-sm font-semibold">Não houve distribuição</span>
                                    <p className="text-xs text-muted-foreground">{formatCompetencia(row.competencia)}</p>
                                  </div>
                                </div>
                              </TableCell>
                              {isAdmin && (
                                <TableCell className="font-medium hidden md:table-cell">{row.cliente?.razao_social}</TableCell>
                              )}
                              <TableCell className="text-sm text-muted-foreground">—</TableCell>
                              <TableCell>{formatDate(row.data_ref)}</TableCell>
                              <TableCell className="text-right text-sm text-muted-foreground">—</TableCell>
                              <TableCell>
                                <StatusBadge status={row.status} />
                                {row.status === 'REPROVADA' && (
                                  <RecusaMotivo justificativa={row.justificativa} />
                                )}
                              </TableCell>
                              {isAdmin && (
                                <TableCell className="hidden lg:table-cell text-xs text-muted-foreground whitespace-nowrap">
                                  {formatDateTime(row.registrado_em)}
                                </TableCell>
                              )}
                              <TableCell>
                                <NaoHouveActions row={row} isAdmin={isAdmin} />
                              </TableCell>
                            </TableRow>
                          );
                        }
                        const dr = row as DistRow;
                        return (
                          <TableRow key={dr.rowKey} className="table-row-interactive">
                            {isAdmin && (
                              <TableCell>
                                {dr.socioIndex === 0 ? (
                                  <input
                                    type="checkbox"
                                    checked={selectedIds.has(dr.id)}
                                    onChange={(e) => {
                                      const next = new Set(selectedIds);
                                      if (e.target.checked) next.add(dr.id);
                                      else next.delete(dr.id);
                                      setSelectedIds(next);
                                    }}
                                    className="h-4 w-4 rounded border-input"
                                  />
                                ) : null}
                              </TableCell>
                            )}
                            <TableCell>
                              <div className="flex items-center gap-3">
                                <div className="h-9 w-9 rounded-lg bg-accent/10 flex items-center justify-center shrink-0">
                                  <FileText className="h-4 w-4 text-accent" />
                                </div>
                                <div>
                                  <span className="font-mono text-sm">{dr.reciboDisplay}</span>
                                  {isAdmin && (
                                    <p className="text-xs text-muted-foreground md:hidden">{dr.cliente?.razao_social}</p>
                                  )}
                                </div>
                              </div>
                            </TableCell>
                            {isAdmin && (
                              <TableCell className="font-medium hidden md:table-cell">{dr.cliente?.razao_social}</TableCell>
                            )}
                            <TableCell className="text-sm">{dr.item?.socio?.nome || '—'}</TableCell>
                            <TableCell>{formatDate(dr.data_ref)}</TableCell>
                            <TableCell className="text-right font-semibold money-value">{formatCurrency(dr.rowValor)}</TableCell>
                            <TableCell>
                              <StatusBadgeWithHistory distribuicaoId={dr.id} status={dr.status} isAdmin={isAdmin} isRealAdmin={userRole?.role === 'admin'} />
                          <EditadaBadge editadoEm={dr.editado_em} justificativa={dr.edicao_justificativa} />
                              {dr.status === 'REPROVADA' && (
                                <RecusaMotivo justificativa={dr.justificativa} />
                              )}
                            </TableCell>
                            {isAdmin && (
                              <TableCell className="hidden lg:table-cell text-xs text-muted-foreground whitespace-nowrap">
                                {formatDateTime(dr.registrado_em)}
                              </TableCell>
                            )}
                            <TableCell>
                              <DistribuicaoActions distribuicao={dr.dist} isAdmin={isAdmin} onView={() => setViewingDistribuicao(dr.id)} />
                            </TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                </div>
              </>
            ) : (
              (() => {
                const naoHouveList = (confirmacoes || [])
                  .filter((c) => c.resposta === 'NAO_HOUVE')
                  .filter((c) => !selectedCompetencia || c.competencia === selectedCompetencia)
                  .sort((a, b) => b.competencia.localeCompare(a.competencia));

                if (filterClienteId && naoHouveList.length > 0) {
                  return (
                    <div className="empty-state py-10">
                      <div className="h-12 w-12 rounded-full bg-amber-100 dark:bg-amber-950/40 flex items-center justify-center mb-4">
                        <AlertTriangle className="h-6 w-6 text-amber-600" />
                      </div>
                      <p className="font-semibold text-base">
                        {selectedCompetencia
                          ? `O cliente declarou que NÃO HOUVE distribuição de lucros em ${formatCompetencia(selectedCompetencia)}.`
                          : 'O cliente declarou que NÃO HOUVE distribuição de lucros nos meses abaixo.'}
                      </p>
                      <p className="text-sm text-muted-foreground mt-1 max-w-xl">
                        Não é necessário cobrar o envio destes meses — a informação já foi confirmada pelo cliente.
                      </p>
                      <div className="mt-4 flex flex-wrap justify-center gap-2 max-w-xl">
                        {naoHouveList.map((c) => (
                          <Badge
                            key={c.id}
                            variant="outline"
                            className="border-amber-500/50 bg-amber-50 dark:bg-amber-950/30 text-amber-800 dark:text-amber-200 gap-1.5 px-2.5 py-1"
                            title={c.observacao || undefined}
                          >
                            <span className="font-medium">{formatCompetencia(c.competencia)}</span>
                            <span className="text-[10px] uppercase tracking-wide opacity-80">Não houve</span>
                          </Badge>
                        ))}
                      </div>
                      {!isAdmin && (
                        <Link to="/distribuicoes/nova">
                          <Button variant="outline" className="mt-6 gap-2">
                            <Plus className="h-4 w-4" />
                            {t('distributions.new')}
                          </Button>
                        </Link>
                      )}
                    </div>
                  );
                }

                return (
                  <div className="empty-state py-12">
                    <FileText className="h-12 w-12 text-muted-foreground/50 mb-4" />
                    <p className="text-muted-foreground">{t('distributions.noResults')}</p>
                    {!isAdmin && (
                      <Link to="/distribuicoes/nova">
                        <Button variant="outline" className="mt-4 gap-2">
                          <Plus className="h-4 w-4" />
                          {t('distributions.registerFirst')}
                        </Button>
                      </Link>
                    )}
                  </div>
                );
              })()
            )}
          </CardContent>
        </Card>
      </div>

      <DistribuicaoDetailDialog
        distribuicaoId={viewingDistribuicao}
        onClose={() => setViewingDistribuicao(null)}
        isAdmin={isAdmin}
      />

      <ExportDistribuicoesDialog open={isExportOpen} onOpenChange={setIsExportOpen} clientes={clientes || []} defaultClienteId={selectedClienteId} />

      {!isAdmin && (
        <ImportDistribuicoesDialog open={isImportTelaOpen} onOpenChange={setIsImportTelaOpen} />
      )}

    </SidebarLayout>
  );
}

function RecusaMotivo({ justificativa }: { justificativa: string | null }) {
  return (
    <p className="mt-1 max-w-[260px] text-xs text-destructive">
      <span className="font-medium">Motivo: </span>
      {justificativa || 'Justificativa não informada'}
    </p>
  );
}

function EditadaBadge({ editadoEm, justificativa }: { editadoEm?: string | null; justificativa?: string | null }) {
  if (!editadoEm) return null;
  return (
    <div className="mt-1">
      <Badge variant="outline" className="text-xs border-amber-400 text-amber-700 dark:text-amber-400" title={justificativa ? `Motivo: ${justificativa}` : undefined}>
        Editada pela equipe
      </Badge>
      {justificativa && <p className="text-[11px] text-muted-foreground mt-0.5 max-w-[220px] whitespace-normal">Motivo: {justificativa}</p>}
    </div>
  );
}

function StatusBadge({ status }: { status: StatusDistribuicao }) {
  const { t } = useLanguage();
  const className = statusClassNames[status] || '';
  const label = t(statusKeys[status]) || status;

  return (
    <Badge variant="outline" className={cn('text-xs', className)}>
      {label}
    </Badge>
  );
}

function StatusBadgeWithHistory({ distribuicaoId, status, isAdmin, isRealAdmin = false }: { distribuicaoId: string; status: StatusDistribuicao; isAdmin: boolean; isRealAdmin?: boolean }) {
  const { t } = useLanguage();
  const [open, setOpen] = useState(false);
  const [historico, setHistorico] = useState<{ id: string; status_novo: string; observacao: string | null; created_at: string }[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editValue, setEditValue] = useState('');
  const [saving, setSaving] = useState(false);

  const handleOpen = async (isOpen: boolean) => {
    setOpen(isOpen);
    if (!isOpen) {
      setEditingId(null);
    }
    if (isOpen && !historico) {
      setLoading(true);
      const { data } = await supabase
        .from('distribuicao_historico')
        .select('id, status_novo, observacao, created_at')
        .eq('distribuicao_id', distribuicaoId)
        .order('created_at', { ascending: false })
        .limit(10);
      setHistorico(data || []);
      setLoading(false);
    }
  };

  const handleSaveEdit = async (id: string) => {
    setSaving(true);
    const { error } = await supabase
      .from('distribuicao_historico')
      .update({ observacao: editValue || null })
      .eq('id', id);
    if (error) {
      toast.error('Erro ao editar observação');
    } else {
      setHistorico(prev => prev?.map(h => h.id === id ? { ...h, observacao: editValue || null } : h) || null);
      toast.success('Observação atualizada!');
    }
    setEditingId(null);
    setSaving(false);
  };

  return (
    <Popover open={open} onOpenChange={handleOpen}>
      <PopoverTrigger asChild>
        <button className="cursor-pointer">
          <StatusBadge status={status} />
        </button>
      </PopoverTrigger>
      <PopoverContent className="w-80 p-0" align="end" sideOffset={8}>
        <div className="p-3 border-b">
          <p className="font-semibold text-sm">{t('distributions.statusHistory')}</p>
        </div>
        <div className="max-h-60 overflow-auto">
          {loading ? (
            <div className="flex justify-center py-4">
              <Loader2 className="h-4 w-4 animate-spin" />
            </div>
          ) : !historico || historico.length === 0 ? (
            <p className="text-sm text-muted-foreground p-3">{t('distributions.noHistory')}</p>
          ) : (
            <div className="divide-y">
              {historico.map((h) => {
                const cfg = statusClassNames[h.status_novo as StatusDistribuicao];
                const isEditing = editingId === h.id;
                return (
                  <div key={h.id} className="p-3 space-y-1">
                    <div className="flex items-center justify-between">
                      <Badge variant="outline" className={cn('text-xs', cfg)}>
                        {t(statusKeys[h.status_novo as StatusDistribuicao]) || h.status_novo}
                      </Badge>
                      <span className="text-xs text-muted-foreground">{formatDate(h.created_at)}</span>
                    </div>
                    {isEditing ? (
                      <div className="space-y-1.5">
                        <Textarea
                          value={editValue}
                          onChange={(e) => setEditValue(e.target.value)}
                          className="text-xs min-h-[50px]"
                          placeholder="Observação..."
                        />
                        <div className="flex gap-1 justify-end">
                          <Button size="sm" variant="ghost" className="h-6 text-xs px-2" onClick={() => setEditingId(null)}>
                            Cancelar
                          </Button>
                          <Button size="sm" className="h-6 text-xs px-2" onClick={() => handleSaveEdit(h.id)} disabled={saving}>
                            {saving ? <Loader2 className="h-3 w-3 animate-spin" /> : 'Salvar'}
                          </Button>
                        </div>
                      </div>
                    ) : (
                      <>
                        {h.observacao && (
                          <p className="text-sm text-muted-foreground bg-muted/50 rounded px-2 py-1 italic">
                            {h.observacao}
                          </p>
                        )}
                        {isAdmin && (
                          <button
                            className="text-xs text-primary hover:underline"
                            onClick={() => { setEditingId(h.id); setEditValue(h.observacao || ''); }}
                          >
                            {h.observacao ? 'Editar observação' : 'Adicionar observação'}
                          </button>
                        )}
                      </>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}

interface DistribuicaoActionsProps {
  distribuicao: {
    id: string;
    recibo_numero: string | null;
    recibo_pdf_url: string | null;
    status: StatusDistribuicao;
  };
  isAdmin: boolean;
  onView: () => void;
}

function DistribuicaoActions({ distribuicao, isAdmin, onView }: DistribuicaoActionsProps) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const { t, language } = useLanguage();
  const updateStatus = useUpdateDistribuicaoStatus();
  const deleteDistribuicao = useDeleteDistribuicao();
  const [downloading, setDownloading] = useState(false);
  const [statusDialogOpen, setStatusDialogOpen] = useState(false);
  const [pendingStatus, setPendingStatus] = useState<StatusDistribuicao | null>(null);
  const [observacao, setObservacao] = useState('');

  const handleDownloadPdf = useCallback(async () => {
    setDownloading(true);
    try {
      const isMobile = /iPhone|iPad|iPod|Android/i.test(navigator.userAgent) || window.innerWidth < 768;
      const { data, error } = await supabase.functions.invoke('gerar-recibo-pdf', {
        body: { distribuicao_id: distribuicao.id, lang: language, mobile: isMobile },
      });

      if (error) throw error;

      const html = typeof data === 'string' ? data : await new Response(data).text();
      const blob = new Blob([html], { type: 'text/html; charset=utf-8' });
      const url = URL.createObjectURL(blob);
      
      // On mobile, use a download link instead of window.open + print
      if (isMobile) {
        const a = document.createElement('a');
        a.href = url;
        a.download = `recibo-${distribuicao.recibo_numero || distribuicao.id}.html`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      } else {
        const w = window.open(url, '_blank');
        if (w) {
          w.onload = () => {
            URL.revokeObjectURL(url);
            setTimeout(() => w.print(), 500);
          };
        }
      }
    } catch (err: any) {
      toast.error(t('distributions.errorGenerating') + ': ' + (err.message || 'erro desconhecido'));
    } finally {
      setDownloading(false);
    }
  }, [distribuicao.id, language]);

  const openStatusDialog = (status: StatusDistribuicao) => {
    setPendingStatus(status);
    setObservacao('');
    setStatusDialogOpen(true);
  };

  const confirmStatusChange = async () => {
    if (!pendingStatus || !user?.id) return;
    await updateStatus.mutateAsync({
      id: distribuicao.id,
      status: pendingStatus,
      observacao: observacao || undefined,
      userId: user.id,
    });
    setStatusDialogOpen(false);
    setPendingStatus(null);
    setObservacao('');
  };

  const canDelete = !isAdmin && distribuicao.status === 'ENVIADA_AO_CONTADOR';

  return (
    <>
      <AlertDialog>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon">
              <MoreHorizontal className="h-4 w-4" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onClick={onView}>
              <Eye className="mr-2 h-4 w-4" />
              {t('distributions.viewDetails')}
            </DropdownMenuItem>
            <DropdownMenuItem onClick={handleDownloadPdf} disabled={downloading}>
              <Download className="mr-2 h-4 w-4" />
              {downloading ? t('distributions.generating') : t('distributions.downloadPdf')}
            </DropdownMenuItem>
            {isAdmin && (
              <>
                <DropdownMenuSeparator />
                {Object.keys(statusKeys).map((key) => (
                  <DropdownMenuItem
                    key={key}
                    onClick={() => openStatusDialog(key as StatusDistribuicao)}
                    disabled={distribuicao.status === key || updateStatus.isPending}
                  >
                    {t('distributions.markAs')} {t(statusKeys[key as StatusDistribuicao])}
                  </DropdownMenuItem>
                ))}
              </>
            )}
            {(isAdmin ? distribuicao.status !== 'CANCELADA' : distribuicao.status === 'ENVIADA_AO_CONTADOR') && (
              <>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  onClick={() => navigate(`/distribuicoes/editar/${distribuicao.id}`)}
                >
                  <Pencil className="mr-2 h-4 w-4" />
                  {isAdmin ? 'Editar valor (com justificativa)' : 'Editar'}
                </DropdownMenuItem>
              </>
            )}
            {canDelete && (
              <>
                <DropdownMenuSeparator />
                <AlertDialogTrigger asChild>
                  <DropdownMenuItem className="text-destructive focus:text-destructive">
                    <Trash2 className="mr-2 h-4 w-4" />
                    {t('distributions.deleteDistribution')}
                  </DropdownMenuItem>
                </AlertDialogTrigger>
              </>
            )}
          </DropdownMenuContent>
        </DropdownMenu>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t('distributions.deleteConfirmTitle')}</AlertDialogTitle>
            <AlertDialogDescription>
              {t('distributions.deleteConfirmMsg')} {distribuicao.recibo_numero}{t('distributions.deleteConfirmSuffix')}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t('common.cancel')}</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => deleteDistribuicao.mutate(distribuicao.id)}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {deleteDistribuicao.isPending ? t('distributions.deleting') : t('common.delete')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Status change dialog with observation */}
      <Dialog open={statusDialogOpen} onOpenChange={setStatusDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{t('distributions.changeStatus')}</DialogTitle>
            <DialogDescription>
              {t('distributions.changeTo')} <strong>{pendingStatus ? t(statusKeys[pendingStatus]) : ''}</strong>
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="observacao">
                {pendingStatus === 'REPROVADA'
                  ? 'Justificativa da recusa (obrigatória)'
                  : t('distributions.observationOptional')}
              </Label>
              <Textarea
                id="observacao"
                placeholder={pendingStatus === 'REPROVADA'
                  ? 'Ex.: empresa com débitos em aberto, impedida de distribuir lucros neste período.'
                  : t('distributions.addObservation')}
                value={observacao}
                onChange={(e) => setObservacao(e.target.value)}
                rows={3}
              />
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setStatusDialogOpen(false)}>
                {t('common.cancel')}
              </Button>
              <Button
                onClick={confirmStatusChange}
                disabled={updateStatus.isPending || (pendingStatus === 'REPROVADA' && observacao.trim().length < 5)}
              >
                {updateStatus.isPending ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : null}
                {t('common.confirm')}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}

function NaoHouveActions({ row, isAdmin }: { row: { id: string; competencia: string; status: StatusDistribuicao; observacao: string | null }; isAdmin: boolean }) {
  const { t } = useLanguage();
  const updateStatus = useUpdateConfirmacaoStatus();
  const updateConf = useUpdateConfirmacao();
  const deleteConf = useDeleteConfirmacao();
  const [editOpen, setEditOpen] = useState(false);
  const [recusaOpen, setRecusaOpen] = useState(false);
  const [justValue, setJustValue] = useState('');
  const [obsValue, setObsValue] = useState(row.observacao || '');
  const canClientEdit = !isAdmin && row.status === 'ENVIADA_AO_CONTADOR';

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon">
            <MoreHorizontal className="h-4 w-4" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          {isAdmin && (
            <>
              {(['ENVIADA_AO_CONTADOR', 'APROVADA', 'AJUSTE_SOLICITADO', 'REPROVADA', 'CANCELADA'] as StatusDistribuicao[]).map((s) => (
                <DropdownMenuItem
                  key={s}
                  disabled={row.status === s || updateStatus.isPending}
                  onClick={() => {
                    if (s === 'REPROVADA') {
                      setJustValue('');
                      setRecusaOpen(true);
                      return;
                    }
                    updateStatus.mutate({ id: row.id, status: s });
                  }}
                >
                  {t('distributions.markAs')} {t(statusKeys[s])}
                </DropdownMenuItem>
              ))}
            </>
          )}
          {canClientEdit && (
            <>
              <DropdownMenuItem onClick={() => { setObsValue(row.observacao || ''); setEditOpen(true); }}>
                <FileText className="mr-2 h-4 w-4" />
                Editar observação
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                className="text-destructive focus:text-destructive"
                onClick={() => {
                  if (confirm('Remover esta declaração de "não houve"? Você poderá registrar uma distribuição depois.')) {
                    deleteConf.mutate(row.id);
                  }
                }}
              >
                <Trash2 className="mr-2 h-4 w-4" />
                Cancelar declaração
              </DropdownMenuItem>
            </>
          )}
        </DropdownMenuContent>
      </DropdownMenu>

      <Dialog open={recusaOpen} onOpenChange={setRecusaOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Não aprovar declaração</DialogTitle>
            <DialogDescription>
              Informe o motivo pelo qual esta declaração não foi aceita — {formatCompetencia(row.competencia)}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <Textarea
              value={justValue}
              onChange={(e) => setJustValue(e.target.value)}
              rows={3}
              placeholder="Ex.: informação divergente do movimento do mês."
            />
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setRecusaOpen(false)}>{t('common.cancel')}</Button>
              <Button
                variant="destructive"
                onClick={async () => {
                  await updateStatus.mutateAsync({ id: row.id, status: 'REPROVADA', justificativa: justValue.trim() });
                  setRecusaOpen(false);
                }}
                disabled={updateStatus.isPending || justValue.trim().length < 5}
              >
                {updateStatus.isPending ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : null}
                Não aprovar
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={editOpen} onOpenChange={setEditOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Editar observação</DialogTitle>
            <DialogDescription>
              Declaração de "não houve distribuição" — {formatCompetencia(row.competencia)}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <Textarea
              value={obsValue}
              onChange={(e) => setObsValue(e.target.value)}
              rows={3}
              placeholder="Observação (opcional)"
            />
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setEditOpen(false)}>{t('common.cancel')}</Button>
              <Button
                onClick={async () => {
                  await updateConf.mutateAsync({ id: row.id, observacao: obsValue || null });
                  setEditOpen(false);
                }}
                disabled={updateConf.isPending}
              >
                {updateConf.isPending ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : null}
                Salvar
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}



interface DistribuicaoDetailDialogProps {
  distribuicaoId: string | null;
  onClose: () => void;
  isAdmin: boolean;
}

function DistribuicaoDetailDialog({ distribuicaoId, onClose, isAdmin }: DistribuicaoDetailDialogProps) {
  const { t, language } = useLanguage();
  const { data: distribuicoes } = useDistribuicoes();
  const distribuicao = distribuicoes?.find((d) => d.id === distribuicaoId);
  const [downloading, setDownloading] = useState(false);

  const handleDownloadPdf = useCallback(async () => {
    if (!distribuicaoId) return;
    setDownloading(true);
    try {
      const isMobile = /iPhone|iPad|iPod|Android/i.test(navigator.userAgent) || window.innerWidth < 768;
      const { data, error } = await supabase.functions.invoke('gerar-recibo-pdf', {
        body: { distribuicao_id: distribuicaoId, lang: language, mobile: isMobile },
      });
      if (error) throw error;
      const html = typeof data === 'string' ? data : await new Response(data).text();
      const blob = new Blob([html], { type: 'text/html; charset=utf-8' });
      const url = URL.createObjectURL(blob);

      if (isMobile) {
        const a = document.createElement('a');
        a.href = url;
        a.download = `recibo-${distribuicaoId}.html`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      } else {
        const w = window.open(url, '_blank');
        if (w) {
          w.onload = () => {
            URL.revokeObjectURL(url);
            setTimeout(() => w.print(), 500);
          };
        }
      }
    } catch (err: any) {
      toast.error(t('distributions.errorGenerating') + ': ' + (err.message || 'erro desconhecido'));
    } finally {
      setDownloading(false);
    }
  }, [distribuicaoId, language]);

  if (!distribuicao) {
    return null;
  }

  return (
    <Dialog open={!!distribuicaoId} onOpenChange={() => onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <FileText className="h-5 w-5 text-accent" />
              {t('distributions.distributionTitle')} {distribuicao.recibo_numero}
            </DialogTitle>
            <DialogDescription>
              {t('distributions.distributionDetails')}
            </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div>
              <p className="text-sm text-muted-foreground">{t('distributions.distributionDate')}</p>
              <p className="font-medium">{formatDate(distribuicao.data_distribuicao)}</p>
            </div>
            <div>
              <p className="text-sm text-muted-foreground">{t('distributions.status')}</p>
              <StatusBadge status={distribuicao.status} />
            </div>
            <div>
              <p className="text-sm text-muted-foreground">{t('distributions.paymentMethod')}</p>
              <p className="font-medium">{distribuicao.forma_pagamento}</p>
            </div>
            {isAdmin && (
              <div>
                <p className="text-sm text-muted-foreground">Preenchido pelo cliente em</p>
                <p className="font-medium">{formatDateTime(distribuicao.created_at)}</p>
              </div>
            )}
          </div>

          <div className="border-t pt-4">
            <p className="text-sm text-muted-foreground mb-2">{t('distributions.partnerAllocation')}</p>
            <div className="space-y-2">
              {distribuicao.itens?.map((item) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between p-3 rounded-lg bg-muted/50"
                >
                  <div>
                    <p className="font-medium">{item.socio?.nome}</p>
                    <p className="text-xs text-muted-foreground font-mono">
                      CPF: {item.socio?.cpf}
                    </p>
                  </div>
                  <p className="font-semibold money-value">
                    {formatCurrency(Number(item.valor))}
                  </p>
                </div>
              ))}
            </div>
          </div>

          <div className="border-t pt-4 flex items-center justify-between">
            <p className="text-lg font-semibold">Total</p>
            <p className="text-2xl font-bold money-value text-accent">
              {formatCurrency(Number(distribuicao.valor_total))}
            </p>
          </div>

          <div className="border-t pt-4">
            <p className="text-sm text-muted-foreground">{t('distributions.requester')}</p>
            <p className="font-medium">{distribuicao.solicitante_nome}</p>
            <p className="text-sm text-muted-foreground">{distribuicao.solicitante_email}</p>
          </div>

          <Button onClick={handleDownloadPdf} disabled={downloading} className="w-full gap-2">
            <Download className="h-4 w-4" />
            {downloading ? t('distributions.generating') : t('distributions.downloadPdf')}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
