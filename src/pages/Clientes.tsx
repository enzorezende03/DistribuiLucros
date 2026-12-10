import { useAbatimentoPendente } from '@/hooks/useAbatimentoPendente';
import { memo, startTransition, useCallback, useState, useEffect, useMemo, useRef } from 'react';
import { useMovimentacoesLucros, useCreateMovimentacao, useTransferirSaldoLucros } from '@/hooks/useMovimentacoesLucros';
import { formatCurrency, formatDate } from '@/lib/format';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { calcularSaldoAta } from '@/lib/saldoAta';
import { ImportDialog } from '@/components/ImportDialog';
import { Textarea } from '@/components/ui/textarea';
import { SidebarLayout } from '@/components/layout/SidebarLayout';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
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
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  useClientes,
  useCreateCliente,
  useUpdateCliente,
  useDeleteCliente,
  type Cliente,
  type CreateClienteData,
  type StatusCliente,
  type TagCliente,
} from '@/hooks/useClientes';
import {
  useSocios,
  useCreateSocio,
  useUpdateSocio,
  useDeleteSocio,
  type Socio,
  type CreateSocioData,
} from '@/hooks/useSocios';
import { formatCNPJ, maskCNPJ, formatCPF, maskCPF, maskPhone, unmask } from '@/lib/format';
import {
  Plus,
  Search,
  Pencil,
  Trash2,
  Loader2,
  Building2,
  MoreHorizontal,
  FileSpreadsheet,
  Users,
  ChevronDown,
  ChevronRight,
  Link2,
  X,
  Ban,
  Power,
  TrendingUp,
  Upload,
  FileText,
  ExternalLink,
  Archive,
  KeyRound,
} from 'lucide-react';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Switch } from '@/components/ui/switch';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { useLanguage } from '@/contexts/LanguageContext';
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '@/components/ui/collapsible';

const CLIENTES_VISIBLE_LIMIT = 60;
const CLIENTES_SEARCH_VISIBLE_LIMIT = 20;
const CLIENTES_MIN_SEARCH_LENGTH = 2;

export default function ClientesPage() {
  const { data: clientes, isLoading } = useClientes();
  const { t } = useLanguage();
  const [search, setSearch] = useState('');
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingCliente, setEditingCliente] = useState<Cliente | null>(null);
  const [deleteCliente, setDeleteCliente] = useState<Cliente | null>(null);
  const [archiveCliente, setArchiveCliente] = useState<Cliente | null>(null);
  const [resetSenhaCliente, setResetSenhaCliente] = useState<Cliente | null>(null);
  const [archiveMotivo, setArchiveMotivo] = useState('');
  const [expandedCliente, setExpandedCliente] = useState<string | null>(null);
  const [isImportOpen, setIsImportOpen] = useState(false);
  const updateCliente = useUpdateCliente();

  const indexedClientes = useMemo(
    () =>
      clientes?.map((cliente) => ({
        cliente,
        razaoSocialBusca: cliente.razao_social.toLowerCase(),
        cnpjBusca: cliente.cnpj.replace(/\D/g, ''),
      })),
    [clientes]
  );

  const normalizedSearch = useMemo(() => {
    const termo = search.trim();
    const text = termo.toLowerCase();
    const digits = termo.replace(/\D/g, '');

    return {
      text,
      digits,
      isActive: text.length >= CLIENTES_MIN_SEARCH_LENGTH || digits.length >= CLIENTES_MIN_SEARCH_LENGTH,
    };
  }, [search]);

  const { visibleClientes, hiddenClientesCount } = useMemo(() => {
    if (!clientes) return { visibleClientes: undefined, hiddenClientesCount: 0 };

    const visibleLimit = normalizedSearch.isActive ? CLIENTES_SEARCH_VISIBLE_LIMIT : CLIENTES_VISIBLE_LIMIT;

    if (!normalizedSearch.isActive) {
      return {
        visibleClientes: clientes.slice(0, visibleLimit),
        hiddenClientesCount: Math.max(clientes.length - visibleLimit, 0),
      };
    }

    const visible: Cliente[] = [];
    let hasMoreMatches = false;

    for (const { cliente, razaoSocialBusca, cnpjBusca } of indexedClientes ?? []) {
      const matchByName = razaoSocialBusca.includes(normalizedSearch.text);
      const matchByCnpj =
        normalizedSearch.digits.length >= CLIENTES_MIN_SEARCH_LENGTH && cnpjBusca.includes(normalizedSearch.digits);

      if (matchByName || matchByCnpj) {
        if (visible.length < visibleLimit) {
          visible.push(cliente);
        } else {
          hasMoreMatches = true;
          break;
        }
      }
    }

    return {
      visibleClientes: visible,
      hiddenClientesCount: hasMoreMatches ? 1 : 0,
    };
  }, [clientes, indexedClientes, normalizedSearch]);

  const rowLabels = useMemo(
    () => ({
      active: t('clients.active'),
      suspended: t('clients.suspended'),
      edit: t('common.edit'),
      delete: t('common.delete'),
    }),
    [t]
  );

  const handleSearchChange = useCallback((nextSearch: string) => {
    setSearch(nextSearch);
    setExpandedCliente(null);
  }, []);

  const handleToggleCliente = useCallback((clienteId: string, open: boolean) => {
    setExpandedCliente((current) => (open ? clienteId : current === clienteId ? null : current));
  }, []);

  const handleEditCliente = useCallback((cliente: Cliente) => {
    setEditingCliente(cliente);
    setIsFormOpen(true);
  }, []);

  const handleUnarchiveCliente = useCallback(
    (cliente: Cliente) => {
      updateCliente.mutate({ id: cliente.id, status: 'ativo' as StatusCliente, motivo_arquivamento: '' });
    },
    [updateCliente]
  );

  return (
    <SidebarLayout>
      <div className="p-4 md:p-6 space-y-4 md:space-y-6 max-w-full overflow-x-hidden">
        <div className="page-header">
          <div>
            <h1 className="text-2xl md:text-3xl font-bold tracking-tight">{t('clients.title')}</h1>
            <p className="text-muted-foreground">{t('clients.subtitle')}</p>
          </div>
          <div className="flex gap-2">
            <Button
              variant="outline"
              className="gap-2"
              onClick={() => setIsImportOpen(true)}
            >
              <FileSpreadsheet className="h-4 w-4" />
              {t('clients.import')}
            </Button>
            <Button
              className="gap-2"
              onClick={() => {
                setEditingCliente(null);
                setIsFormOpen(true);
              }}
            >
              <Plus className="h-4 w-4" />
              {t('clients.new')}
            </Button>
          </div>
        </div>

        <Card>
          <CardHeader>
            <div className="flex flex-col sm:flex-row gap-4 sm:items-center sm:justify-between">
              <CardTitle className="text-lg">{t('clients.list')}</CardTitle>
              <div className="relative w-full sm:w-72">
                <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <ClienteSearchInput
                  placeholder={t('clients.search')}
                  value={search}
                  onSearchChange={handleSearchChange}
                  className="pl-9"
                />
              </div>
            </div>
          </CardHeader>
          <CardContent>
            {isLoading && !clientes ? (
              <div className="flex items-center justify-center py-12">
                <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
              </div>
            ) : visibleClientes && visibleClientes.length > 0 ? (
              <div className="space-y-2">
                {visibleClientes.map((cliente) => (
                  <ClienteRow
                    key={cliente.id}
                    cliente={cliente}
                    labels={rowLabels}
                    isExpanded={expandedCliente === cliente.id}
                    onToggleExpand={handleToggleCliente}
                    onEdit={handleEditCliente}
                    onDelete={setDeleteCliente}
                    onArchive={setArchiveCliente}
                    onResetPassword={setResetSenhaCliente}
                    onUnarchive={handleUnarchiveCliente}
                  />
                ))}
                {hiddenClientesCount > 0 && (
                  <div className="rounded-lg border border-dashed p-4 text-center text-sm text-muted-foreground">
                    Há mais clientes ocultos. Refine a busca por nome ou CNPJ para encontrar mais rápido.
                  </div>
                )}
              </div>
            ) : (
              <div className="empty-state py-12">
                <Building2 className="h-12 w-12 text-muted-foreground/50 mb-4" />
                <p className="text-muted-foreground">{t('clients.noResults')}</p>
                <Button
                  variant="outline"
                  className="mt-4 gap-2"
                  onClick={() => {
                    setEditingCliente(null);
                    setIsFormOpen(true);
                  }}
                >
                  <Plus className="h-4 w-4" />
                  {t('clients.registerFirst')}
                </Button>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      <ClienteFormDialog
        open={isFormOpen}
        onOpenChange={setIsFormOpen}
        cliente={editingCliente}
      />

      <AlertDialog open={!!deleteCliente} onOpenChange={() => setDeleteCliente(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t('clients.confirmDelete')}</AlertDialogTitle>
            <AlertDialogDescription>
              {t('clients.confirmDeleteMsg')} "{deleteCliente?.razao_social}"?
              {' '}{t('clients.deleteWarning')}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t('common.cancel')}</AlertDialogCancel>
            <DeleteClienteButton cliente={deleteCliente} onDone={() => setDeleteCliente(null)} />
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <ResetSenhaDialog
        cliente={resetSenhaCliente}
        onOpenChange={(open) => {
          if (!open) setResetSenhaCliente(null);
        }}
      />

      {/* Archive Dialog */}
      <Dialog open={!!archiveCliente} onOpenChange={() => { setArchiveCliente(null); setArchiveMotivo(''); }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Arquivar Cliente</DialogTitle>
            <DialogDescription>
              Deseja arquivar o cliente <strong>{archiveCliente?.razao_social}</strong>? Informe o motivo do arquivamento.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <Label htmlFor="motivo-arquivamento">Motivo *</Label>
            <Textarea
              id="motivo-arquivamento"
              placeholder="Informe o motivo do arquivamento..."
              value={archiveMotivo}
              onChange={(e) => setArchiveMotivo(e.target.value)}
              rows={3}
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => { setArchiveCliente(null); setArchiveMotivo(''); }}>
              Cancelar
            </Button>
            <Button
              variant="destructive"
              onClick={async () => {
                if (!archiveCliente || !archiveMotivo.trim()) return;
                await updateCliente.mutateAsync({
                  id: archiveCliente.id,
                  status: 'arquivado' as StatusCliente,
                  motivo_arquivamento: archiveMotivo.trim(),
                });
                setArchiveCliente(null);
                setArchiveMotivo('');
              }}
              disabled={!archiveMotivo.trim() || updateCliente.isPending}
            >
              {updateCliente.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Arquivar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ImportDialog open={isImportOpen} onOpenChange={setIsImportOpen} />
    </SidebarLayout>
  );
}

const ClienteSearchInput = memo(function ClienteSearchInput({
  value,
  onSearchChange,
  placeholder,
  className,
}: {
  value: string;
  onSearchChange: (value: string) => void;
  placeholder: string;
  className?: string;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    if (inputRef.current && inputRef.current.value !== value) {
      inputRef.current.value = value;
    }
  }, [value]);

  useEffect(() => {
    return () => {
      if (timerRef.current) window.clearTimeout(timerRef.current);
    };
  }, []);

  const scheduleSearch = useCallback(
    (nextValue: string) => {
      if (timerRef.current) window.clearTimeout(timerRef.current);

      timerRef.current = window.setTimeout(() => {
        if (nextValue !== value) {
          startTransition(() => onSearchChange(nextValue));
        }
      }, 650);
    },
    [onSearchChange, value]
  );

  return (
    <Input
      placeholder={placeholder}
      defaultValue={value}
      ref={inputRef}
      onChange={(e) => scheduleSearch(e.currentTarget.value)}
      className={className}
    />
  );
});

function ResetSenhaDialog({
  cliente,
  onOpenChange,
}: {
  cliente: Cliente | null;
  onOpenChange: (open: boolean) => void;
}) {
  const [resetSenhaLoading, setResetSenhaLoading] = useState(false);

  const handleResetSenha = async () => {
    if (!cliente) return;

    setResetSenhaLoading(true);
    try {
      const cnpjEmail = 'cnpj_' + cliente.cnpj.replace(/\D/g, '') + '@distribuilucros.app';
      const { data: userData } = await supabase.rpc('find_user_by_email', { _email: cnpjEmail });
      if (!userData || userData.length === 0) {
        toast.error('Nenhum usuário encontrado para este cliente.');
        return;
      }
      const userId = userData[0].user_id;
      const res = await supabase.functions.invoke('manage-admin', {
        body: { action: 'reset_password', user_id: userId },
      });
      if (res.error) throw res.error;
      const resData = res.data as any;
      if (resData?.error) throw new Error(resData.error);
      toast.success('Senha resetada! O cliente deverá criar uma nova senha no próximo acesso.');
      onOpenChange(false);
    } catch (err: any) {
      toast.error('Erro ao resetar senha: ' + (err.message || 'Erro desconhecido'));
    } finally {
      setResetSenhaLoading(false);
    }
  };

  return (
    <AlertDialog open={!!cliente} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Resetar Senha</AlertDialogTitle>
          <AlertDialogDescription>
            A senha do cliente <strong>{cliente?.razao_social}</strong> será redefinida para a senha padrão. O cliente deverá criar uma nova senha no próximo acesso.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancelar</AlertDialogCancel>
          <AlertDialogAction onClick={handleResetSenha} disabled={resetSenhaLoading}>
            {resetSenhaLoading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            Confirmar Reset
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

// ─── Cliente Row with expandable Sócios ────────────────────────────────

interface ClienteRowProps {
  cliente: Cliente;
  labels: {
    active: string;
    suspended: string;
    edit: string;
    delete: string;
  };
  isExpanded: boolean;
  onToggleExpand: (clienteId: string, open: boolean) => void;
  onEdit: (cliente: Cliente) => void;
  onDelete: (cliente: Cliente) => void;
  onArchive: (cliente: Cliente) => void;
  onResetPassword: (cliente: Cliente) => void;
  onUnarchive: (cliente: Cliente) => void;
}

const ClienteRow = memo(function ClienteRow({ cliente, labels, isExpanded, onToggleExpand, onEdit, onDelete, onArchive, onResetPassword, onUnarchive }: ClienteRowProps) {
  return (
    <Collapsible open={isExpanded} onOpenChange={(open) => onToggleExpand(cliente.id, open)}>
      <div className="rounded-lg border">
        <div className="flex items-center justify-between p-4 hover:bg-muted/50 transition-colors">
          <CollapsibleTrigger asChild>
            <button className="flex items-center gap-3 flex-1 text-left">
              {isExpanded ? (
                <ChevronDown className="h-4 w-4 text-muted-foreground shrink-0" />
              ) : (
                <ChevronRight className="h-4 w-4 text-muted-foreground shrink-0" />
              )}
              <div className="h-9 w-9 rounded-lg bg-primary/10 flex items-center justify-center shrink-0">
                <Building2 className="h-4 w-4 text-primary" />
              </div>
              <div className="min-w-0 flex items-center gap-2">
                <div>
                  <p className="font-medium truncate">{cliente.razao_social}</p>
                  <p className="text-sm text-muted-foreground font-mono">{formatCNPJ(cliente.cnpj)}</p>
                </div>
                <Badge variant="outline" className={
                  cliente.tag === '2M_SAUDE'
                    ? 'border-blue-500/50 text-blue-600 bg-blue-50 dark:bg-blue-950/30 dark:text-blue-400'
                    : 'border-orange-500/50 text-orange-600 bg-orange-50 dark:bg-orange-950/30 dark:text-orange-400'
                }>
                  {cliente.tag === '2M_SAUDE' ? '2M Saúde' : '2M Contabilidade'}
                </Badge>
                {cliente.ata_registrada && (
                  <Badge variant="outline" className="border-emerald-500/50 text-emerald-600 bg-emerald-50 dark:bg-emerald-950/30 dark:text-emerald-400">
                    Ata Registrada
                  </Badge>
                )}
              </div>
            </button>
          </CollapsibleTrigger>
          <div className="flex items-center gap-3 shrink-0">
            <Tooltip>
              <TooltipTrigger asChild>
                <Badge
                  variant={cliente.status === 'ativo' ? 'default' : 'secondary'}
                  className={
                    cliente.status === 'ativo'
                      ? 'bg-success text-success-foreground'
                      : cliente.status === 'arquivado'
                      ? 'bg-muted text-muted-foreground'
                      : ''
                  }
                >
                  {cliente.status === 'ativo'
                    ? labels.active
                    : cliente.status === 'arquivado'
                    ? 'Arquivado'
                    : labels.suspended}
                </Badge>
              </TooltipTrigger>
              {cliente.status === 'arquivado' && cliente.motivo_arquivamento && (
                <TooltipContent>
                  <p className="max-w-xs">Motivo: {cliente.motivo_arquivamento}</p>
                </TooltipContent>
              )}
            </Tooltip>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="icon">
                  <MoreHorizontal className="h-4 w-4" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem onClick={() => onEdit(cliente)}>
                  <Pencil className="mr-2 h-4 w-4" />
                  {labels.edit}
                </DropdownMenuItem>
                {cliente.status !== 'arquivado' ? (
                  <DropdownMenuItem className="text-amber-600" onClick={() => onArchive(cliente)}>
                    <Archive className="mr-2 h-4 w-4" />
                    Arquivar
                  </DropdownMenuItem>
                ) : (
                  <DropdownMenuItem
                    className="text-green-600"
                    onClick={() => onUnarchive(cliente)}
                  >
                    <Power className="mr-2 h-4 w-4" />
                    Desarquivar
                  </DropdownMenuItem>
                )}
                <DropdownMenuItem className="text-destructive" onClick={() => onDelete(cliente)}>
                  <Trash2 className="mr-2 h-4 w-4" />
                  {labels.delete}
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => onResetPassword(cliente)}>
                  <KeyRound className="mr-2 h-4 w-4" />
                  Resetar Senha
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>

        <CollapsibleContent>
          <div className="border-t px-4 pb-4 pt-3 space-y-6">
            <SociosSection clienteId={cliente.id} />
            {cliente.ata_registrada && (
              <LucrosAcumuladosSection clienteId={cliente.id} saldoAtual={cliente.saldo_lucros_acumulados} />
            )}
          </div>
        </CollapsibleContent>
      </div>

    </Collapsible>
  );
});

// ─── Sócios Section (inside each client) ───────────────────────────────

function SociosSection({ clienteId }: { clienteId: string }) {
  const { t } = useLanguage();
  const { data: socios, isLoading } = useSocios(clienteId);
  const updateSocio = useUpdateSocio();
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingSocio, setEditingSocio] = useState<Socio | null>(null);
  const [deleteSocio, setDeleteSocio] = useState<Socio | null>(null);
  const [deactivateSocio, setDeactivateSocio] = useState<Socio | null>(null);
  const [deactivateSocioMotivo, setDeactivateSocioMotivo] = useState('');
  const [deactivateSocioData, setDeactivateSocioData] = useState('');

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <h4 className="text-sm font-semibold flex items-center gap-2">
          <Users className="h-4 w-4 text-accent" />
          {t('clients.partners')}
        </h4>
        <Button
          size="sm"
          variant="outline"
          className="gap-1 h-7 text-xs"
          onClick={() => { setEditingSocio(null); setIsFormOpen(true); }}
        >
          <Plus className="h-3 w-3" />
          Incluir sócio
        </Button>
      </div>

      {isLoading ? (
        <div className="flex items-center justify-center py-4">
          <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
        </div>
      ) : socios && socios.length > 0 ? (
        <div className="rounded-md border overflow-x-auto">
           <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t('partners.name')}</TableHead>
                 <TableHead className="hidden sm:table-cell">{t('partners.cpf')}</TableHead>
                 <TableHead className="hidden sm:table-cell">{t('partners.percentage')}</TableHead>
                 <TableHead className="hidden sm:table-cell">Entrada</TableHead>
                 <TableHead className="hidden sm:table-cell">Saída</TableHead>
                 <TableHead>{t('partners.status')}</TableHead>
                 <TableHead className="w-[50px]"></TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {socios.map((socio) => (
                <TableRow key={socio.id}>
                  <TableCell className="font-medium">
                    <div className="flex items-center gap-2">
                      <span>{socio.nome}</span>
                      {socio.tipo_pessoa === 'PJ' && (
                        <Badge variant="outline" className="text-[10px]">PJ</Badge>
                      )}
                    </div>
                  </TableCell>
                  <TableCell className="font-mono text-sm hidden sm:table-cell">
                    {socio.tipo_pessoa === 'PJ' ? formatCNPJ(socio.cpf) : formatCPF(socio.cpf)}
                  </TableCell>
                  <TableCell className="hidden sm:table-cell">{socio.percentual ? `${socio.percentual}%` : '—'}</TableCell>
                  <TableCell className="text-sm hidden sm:table-cell">
                    {socio.data_entrada ? formatDate(socio.data_entrada) : '—'}
                  </TableCell>
                  <TableCell className="text-sm hidden sm:table-cell">
                    {socio.data_saida ? formatDate(socio.data_saida) : '—'}
                  </TableCell>
                  <TableCell>
                    <Badge
                      variant={socio.ativo ? 'default' : 'secondary'}
                      className={socio.ativo ? 'bg-success text-success-foreground' : ''}
                    >
                      {socio.ativo ? t('partners.active') : t('partners.inactive')}
                    </Badge>
                  </TableCell>
                  <TableCell>
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button variant="ghost" size="icon" className="h-7 w-7">
                          <MoreHorizontal className="h-3.5 w-3.5" />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuItem
                          onClick={() => {
                            setEditingSocio(socio);
                            setIsFormOpen(true);
                          }}
                        >
                          <Pencil className="mr-2 h-4 w-4" />
                          {t('common.edit')}
                        </DropdownMenuItem>
                        {socio.ativo ? (
                          <DropdownMenuItem
                            className="text-amber-600"
                            onClick={() => setDeactivateSocio(socio)}
                          >
                            <Ban className="mr-2 h-4 w-4" />
                            Desativar
                          </DropdownMenuItem>
                        ) : (
                          <DropdownMenuItem
                            className="text-green-600"
                            onClick={() => updateSocio.mutate({ id: socio.id, ativo: true, data_saida: null })}
                          >
                            <Power className="mr-2 h-4 w-4" />
                            Reativar
                          </DropdownMenuItem>
                        )}
                        <DropdownMenuItem
                          className="text-destructive"
                          onClick={() => setDeleteSocio(socio)}
                        >
                          <Trash2 className="mr-2 h-4 w-4" />
                          {t('common.delete')}
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      ) : (
        <p className="text-sm text-muted-foreground py-2">{t('clients.noPartners')}</p>
      )}

      <SocioFormDialog
        open={isFormOpen}
        onOpenChange={setIsFormOpen}
        socio={editingSocio}
        clienteId={clienteId}
      />

      <AlertDialog open={!!deleteSocio} onOpenChange={() => setDeleteSocio(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t('partners.confirmDelete')}</AlertDialogTitle>
            <AlertDialogDescription>
              {t('partners.confirmDeleteMsg')} "{deleteSocio?.nome}"? {t('partners.deleteWarning')}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t('common.cancel')}</AlertDialogCancel>
            <DeleteSocioButton socio={deleteSocio} onDone={() => setDeleteSocio(null)} />
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Deactivate Socio Dialog */}
      <Dialog open={!!deactivateSocio} onOpenChange={() => { setDeactivateSocio(null); setDeactivateSocioMotivo(''); setDeactivateSocioData(''); }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Desativar Sócio</DialogTitle>
            <DialogDescription>
              Deseja desativar o sócio <strong>{deactivateSocio?.nome}</strong>?
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="data-saida-socio">Data de saída *</Label>
              <Input
                id="data-saida-socio"
                type="date"
                value={deactivateSocioData}
                onChange={(e) => setDeactivateSocioData(e.target.value)}
              />
              <p className="text-xs text-muted-foreground">
                A partir dessa data o sócio não poderá mais receber distribuições.
              </p>
            </div>
            <div className="space-y-2">
              <Label htmlFor="motivo-desativacao-socio">Justificativa *</Label>
              <Textarea
                id="motivo-desativacao-socio"
                placeholder="Informe o motivo da desativação..."
                value={deactivateSocioMotivo}
                onChange={(e) => setDeactivateSocioMotivo(e.target.value)}
                rows={3}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => { setDeactivateSocio(null); setDeactivateSocioMotivo(''); setDeactivateSocioData(''); }}>
              Cancelar
            </Button>
            <Button
              variant="destructive"
              onClick={async () => {
                if (!deactivateSocio || !deactivateSocioMotivo.trim() || !deactivateSocioData) return;
                await updateSocio.mutateAsync({ id: deactivateSocio.id, ativo: false, data_saida: deactivateSocioData });
                setDeactivateSocio(null);
                setDeactivateSocioMotivo('');
                setDeactivateSocioData('');
              }}
              disabled={!deactivateSocioMotivo.trim() || !deactivateSocioData || updateSocio.isPending}
            >
              {updateSocio.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Desativar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

// ─── Lucros Acumulados Section ───────────────────────────────────────────

function LucrosAcumuladosSection({ clienteId, saldoAtual }: { clienteId: string; saldoAtual: number }) {
  const { data: movimentacoes, isLoading } = useMovimentacoesLucros(clienteId);
  const createMovimentacao = useCreateMovimentacao();
  const transferirSaldo = useTransferirSaldoLucros();
  const { data: todosClientes } = useClientes();
  const { data: pendente = 0 } = useAbatimentoPendente(clienteId);
  const saldoComPendentes = Math.max(Number(saldoAtual) - pendente, 0);
  const [showForm, setShowForm] = useState(false);
  const [tipo, setTipo] = useState<'ENTRADA' | 'SAIDA'>('ENTRADA');
  const [valor, setValor] = useState('');
  const [descricao, setDescricao] = useState('');
  const [showTransfer, setShowTransfer] = useState(false);
  const [destinoId, setDestinoId] = useState('');
  const [valorTransfer, setValorTransfer] = useState('');
  const [obsTransfer, setObsTransfer] = useState('');

  const destinos = useMemo(
    () => (todosClientes || []).filter((c) => c.id !== clienteId && c.status !== 'arquivado'),
    [todosClientes, clienteId]
  );

  const handleSubmit = async () => {
    if (!valor || !descricao.trim()) return;
    await createMovimentacao.mutateAsync({
      cliente_id: clienteId,
      tipo,
      valor: Number(valor),
      descricao: descricao.trim(),
    });
    setShowForm(false);
    setValor('');
    setDescricao('');
  };

  const openTransfer = () => {
    setDestinoId('');
    setValorTransfer(String(Number(saldoAtual) || 0));
    setObsTransfer('');
    setShowTransfer(true);
  };

  const handleTransfer = async () => {
    await transferirSaldo.mutateAsync({
      origem_id: clienteId,
      destino_id: destinoId,
      valor: Number(valorTransfer),
      observacao: obsTransfer,
    });
    setShowTransfer(false);
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <h4 className="text-sm font-semibold flex items-center gap-2">
          <TrendingUp className="h-4 w-4 text-emerald-600" />
          Lucros Acumulados (Ata Registrada)
        </h4>
        <div className="flex items-center gap-3 flex-wrap">
          <span className="text-sm font-bold text-emerald-600">
            Saldo: {formatCurrency(saldoComPendentes)}
          </span>
          {pendente > 0 && (
            <span className="text-xs text-muted-foreground">
              inclui {formatCurrency(pendente)} de lançamentos aguardando aprovação (aprovado: {formatCurrency(saldoAtual)})
            </span>
          )}
          <Button
            size="sm"
            variant="outline"
            onClick={openTransfer}
            disabled={!(Number(saldoAtual) > 0)}
          >
            <TrendingUp className="h-3.5 w-3.5 mr-1" />
            Transferir saldo
          </Button>
          <Button size="sm" variant="outline" onClick={() => setShowForm(!showForm)}>
            <Plus className="h-3.5 w-3.5 mr-1" />
            Movimentação
          </Button>
        </div>
      </div>

      {(() => {
        const ms = movimentacoes || [];
        const soma = (f: (m: any) => boolean) => ms.filter(f).reduce((t, m: any) => t + Number(m.valor), 0);
        const transf = (m: any) => m.cliente_origem_id || m.cliente_destino_id;
        const inicial = soma((m) => m.tipo === 'ENTRADA' && !m.distribuicao_id && !transf(m));
        const recebido = soma((m) => m.tipo === 'ENTRADA' && transf(m));
        const abatido = soma((m) => m.tipo === 'SAIDA' && m.distribuicao_id) - soma((m) => m.tipo === 'ENTRADA' && m.distribuicao_id);
        const enviado = soma((m) => m.tipo === 'SAIDA' && transf(m));
        const esgotado = saldoComPendentes <= 0;
        const itens = [
          ['Saldo inicial da ata', inicial, ''],
          ['Recebido de outras empresas', recebido, '+'],
          ['Usado para cobrir excedentes', abatido, '−'],
          ['Transferido para outras empresas', enviado, '−'],
        ] as const;
        return (
          <div className={`rounded-lg border p-3 space-y-2 ${esgotado ? 'border-red-300 bg-red-50 dark:bg-red-950/20' : 'border-emerald-300 bg-emerald-50 dark:bg-emerald-950/20'}`}>
            <div className="flex items-center gap-2 flex-wrap">
              <Badge className={esgotado ? 'bg-red-600 hover:bg-red-600' : 'bg-emerald-600 hover:bg-emerald-600'}>
                {esgotado ? 'Saldo esgotado' : 'Com saldo disponível'}
              </Badge>
              <span className="text-sm">
                {esgotado
                  ? 'Não há mais isenção: distribuições acima de R$ 50.000,00 por sócio no mês passam a ter 10% de IR.'
                  : `Ainda restam ${formatCurrency(saldoComPendentes)} para cobrir excedentes acima de R$ 50.000,00 por sócio no mês.`}
              </span>
            </div>
            {!isLoading && (
              <div className="grid grid-cols-2 md:grid-cols-5 gap-2 text-xs">
                {itens.map(([l, v, sinal]) => (
                  <div key={l}>
                    <p className="text-muted-foreground">{l}</p>
                    <p className="font-semibold text-sm">{sinal}{formatCurrency(v)}</p>
                  </div>
                ))}
                <div>
                  <p className="text-muted-foreground">Saldo restante</p>
                  <p className={`font-bold text-sm ${esgotado ? 'text-red-600' : 'text-emerald-600'}`}>= {formatCurrency(saldoComPendentes)}</p>
                </div>
              </div>
            )}
          </div>
        );
      })()}

      <Dialog open={showTransfer} onOpenChange={setShowTransfer}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Transferir saldo de lucros acumulados</DialogTitle>
            <DialogDescription>
              O valor sai desta empresa e entra na empresa escolhida (ex.: a holding do grupo).
              Saldo disponível: {formatCurrency(saldoAtual)}.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div>
              <Label>Empresa de destino</Label>
              <Select value={destinoId} onValueChange={setDestinoId}>
                <SelectTrigger>
                  <SelectValue placeholder="Selecione a empresa" />
                </SelectTrigger>
                <SelectContent>
                  {destinos.map((c) => (
                    <SelectItem key={c.id} value={c.id}>
                      {c.razao_social}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>Valor a transferir (R$)</Label>
              <Input
                type="number"
                min="0"
                step="0.01"
                value={valorTransfer}
                onChange={(e) => setValorTransfer(e.target.value)}
                placeholder="0,00"
              />
              <button
                type="button"
                className="mt-1 text-xs text-emerald-600 hover:underline"
                onClick={() => setValorTransfer(String(Number(saldoAtual) || 0))}
              >
                Usar saldo total
              </button>
            </div>
            <div>
              <Label>Observação (opcional)</Label>
              <Input
                value={obsTransfer}
                onChange={(e) => setObsTransfer(e.target.value)}
                placeholder="Ex: transferência para holding do grupo"
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowTransfer(false)}>Cancelar</Button>
            <Button
              onClick={handleTransfer}
              disabled={
                !destinoId ||
                !(Number(valorTransfer) > 0) ||
                Number(valorTransfer) > Number(saldoAtual) ||
                transferirSaldo.isPending
              }
            >
              {transferirSaldo.isPending && <Loader2 className="h-4 w-4 mr-1 animate-spin" />}
              Transferir
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>


      {showForm && (
        <div className="rounded-lg border p-4 space-y-3 bg-muted/30">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <Label>Tipo</Label>
              <Select value={tipo} onValueChange={(v) => setTipo(v as 'ENTRADA' | 'SAIDA')}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="ENTRADA">Entrada (Crédito)</SelectItem>
                  <SelectItem value="SAIDA">Saída (Débito)</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>Valor (R$)</Label>
              <Input
                type="number"
                min="0"
                step="0.01"
                value={valor}
                onChange={(e) => setValor(e.target.value)}
                placeholder="0,00"
              />
            </div>
            <div>
              <Label>Descrição</Label>
              <Input
                value={descricao}
                onChange={(e) => setDescricao(e.target.value)}
                placeholder="Ex: Ajuste de saldo inicial"
              />
            </div>
          </div>
          <div className="flex gap-2 justify-end">
            <Button variant="outline" size="sm" onClick={() => setShowForm(false)}>Cancelar</Button>
            <Button
              size="sm"
              onClick={handleSubmit}
              disabled={!valor || !descricao.trim() || createMovimentacao.isPending}
            >
              {createMovimentacao.isPending && <Loader2 className="h-3.5 w-3.5 mr-1 animate-spin" />}
              Registrar
            </Button>
          </div>
        </div>
      )}

      {isLoading ? (
        <div className="flex items-center justify-center py-4">
          <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
        </div>
      ) : movimentacoes && movimentacoes.length > 0 ? (
        <div className="rounded-md border overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Data</TableHead>
                <TableHead>Tipo</TableHead>
                <TableHead>Descrição</TableHead>
                <TableHead className="text-right">Valor</TableHead>
                <TableHead className="text-right">Saldo</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {movimentacoes.map((mov) => (
                <TableRow key={mov.id}>
                  <TableCell className="text-sm">{formatDate(mov.created_at)}</TableCell>
                  <TableCell>
                    <Badge variant={mov.tipo === 'ENTRADA' ? 'default' : 'secondary'}
                      className={mov.tipo === 'ENTRADA' ? 'bg-emerald-600 text-white' : 'bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400'}
                    >
                      {mov.tipo === 'ENTRADA' ? '+ Entrada' : '- Saída'}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-sm">{mov.descricao}</TableCell>
                  <TableCell className="text-right font-mono text-sm">{formatCurrency(mov.valor)}</TableCell>
                  <TableCell className="text-right font-mono text-sm font-semibold">{formatCurrency(mov.saldo_posterior)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      ) : (
        <p className="text-sm text-muted-foreground py-2">Nenhuma movimentação registrada.</p>
      )}
    </div>
  );
}

// ─── Delete Buttons ─────────────────────────────────────────────────────

function DeleteClienteButton({ cliente, onDone }: { cliente: Cliente | null; onDone: () => void }) {
  const { t } = useLanguage();
  const deleteCliente = useDeleteCliente();

  const handleDelete = async () => {
    if (!cliente) return;
    await deleteCliente.mutateAsync(cliente.id);
    onDone();
  };

  return (
    <AlertDialogAction
      onClick={handleDelete}
      className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
      disabled={deleteCliente.isPending}
    >
      {deleteCliente.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
      {t('common.delete')}
    </AlertDialogAction>
  );
}

function DeleteSocioButton({ socio, onDone }: { socio: Socio | null; onDone: () => void }) {
  const { t } = useLanguage();
  const deleteSocio = useDeleteSocio();

  const handleDelete = async () => {
    if (!socio) return;
    await deleteSocio.mutateAsync(socio.id);
    onDone();
  };

  return (
    <AlertDialogAction
      onClick={handleDelete}
      className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
      disabled={deleteSocio.isPending}
    >
      {deleteSocio.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
      {t('common.delete')}
    </AlertDialogAction>
  );
}

// ─── Cliente Form Dialog ────────────────────────────────────────────────

interface ClienteFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  cliente: Cliente | null;
}

function ClienteFormDialog({ open, onOpenChange, cliente }: ClienteFormDialogProps) {
  const { t } = useLanguage();
  const queryClient = useQueryClient();
  const createCliente = useCreateCliente();
  const updateCliente = useUpdateCliente();
  const isEditing = !!cliente;
  const [fetchingCnpj, setFetchingCnpj] = useState(false);
  const [ataFile, setAtaFile] = useState<File | null>(null);

  const [formData, setFormData] = useState<CreateClienteData>({
    razao_social: '',
    cnpj: '',
    email_responsavel: '',
    email_copia: '',
    telefone: '',
    status: 'ativo',
    tag: '2M_CONTABILIDADE',
    ata_registrada: false,
    saldo_lucros_acumulados: 0,
  });

  const [socios, setSocios] = useState<{ nome: string; cpf: string; percentual: string; data_entrada: string }[]>([
    { nome: '', cpf: '', percentual: '', data_entrada: '' },
  ]);

  const handleFetchCnpj = async () => {
    const cnpjClean = unmask(formData.cnpj);
    if (cnpjClean.length !== 14) {
      toast.error('Digite um CNPJ válido com 14 dígitos.');
      return;
    }
    setFetchingCnpj(true);
    try {
      const res = await fetch(`https://brasilapi.com.br/api/cnpj/v1/${cnpjClean}`);
      if (!res.ok) throw new Error('CNPJ não encontrado');
      const data = await res.json();

      const telefone = data.ddd_telefone_1
        ? unmask(String(data.ddd_telefone_1))
        : '';

      setFormData((prev) => ({
        ...prev,
        razao_social: data.razao_social || prev.razao_social,
        telefone: telefone ? maskPhone(telefone) : prev.telefone,
      }));

      if (data.qsa && data.qsa.length > 0) {
        const newSocios = data.qsa.map((s: any) => ({
          nome: s.nome_socio || '',
          cpf: '',
          percentual: '',
          data_entrada: '',
        }));
        setSocios(newSocios);
      }

      toast.success('Dados importados da Receita Federal!');
    } catch {
      toast.error('Não foi possível consultar o CNPJ. Verifique e tente novamente.');
    } finally {
      setFetchingCnpj(false);
    }
  };

  useEffect(() => {
    if (open && cliente) {
      (async () => {
        // Load "Saldo inicial" = current saldo + already-abated amounts - transfers received + transfers sent
        let saldoInicial = Number(cliente.saldo_lucros_acumulados) || 0;
        try {
          const { data: movs, error: movsError } = await supabase
            .from('movimentacoes_lucros')
            .select('valor, tipo, distribuicao_id, cliente_origem_id, cliente_destino_id, distribuicao:distribuicoes(status)')
            .eq('cliente_id', cliente.id);
          if (movsError) throw movsError;
          const rows = (movs || []) as any[];
          const variacao = rows.reduce((total: number, mov: any) => {
            if (!mov.distribuicao_id && !mov.cliente_origem_id && !mov.cliente_destino_id) return total;
            return total + (mov.tipo === 'ENTRADA' ? Number(mov.valor) : -Number(mov.valor));
          }, 0);
          saldoInicial = Math.max((Number(cliente.saldo_lucros_acumulados) || 0) - variacao, 0);
        } catch (e) {
          console.error('Erro ao calcular saldo inicial:', e);
        }
        setFormData({
          razao_social: cliente.razao_social,
          cnpj: formatCNPJ(cliente.cnpj),
          email_responsavel: cliente.email_responsavel,
          email_copia: cliente.email_copia || '',
          telefone: cliente.telefone || '',
          status: cliente.status,
          tag: cliente.tag || '2M_CONTABILIDADE',
          ata_registrada: cliente.ata_registrada || false,
          saldo_lucros_acumulados: saldoInicial,
        });
      })();
    } else if (open) {

      setFormData({
        razao_social: '',
        cnpj: '',
        email_responsavel: '',
        email_copia: '',
        telefone: '',
        status: 'ativo',
        tag: '2M_CONTABILIDADE',
        ata_registrada: false,
        saldo_lucros_acumulados: 0,
      });
      setSocios([{ nome: '', cpf: '', percentual: '', data_entrada: '' }]);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, cliente?.id]);


  const addSocio = () => {
    setSocios([...socios, { nome: '', cpf: '', percentual: '', data_entrada: '' }]);
  };

  const removeSocio = (index: number) => {
    if (socios.length <= 1) return;
    setSocios(socios.filter((_, i) => i !== index));
  };

  const updateSocio = (index: number, field: string, value: string) => {
    const updated = [...socios];
    updated[index] = { ...updated[index], [field]: value };
    setSocios(updated);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!isEditing) {
      const validSocios = socios.filter((s) => s.nome.trim());
      if (validSocios.length === 0) {
        toast.error(t('clients.partnerRequired'));
        return;
      }
    }

    const data = {
      ...formData,
      cnpj: unmask(formData.cnpj),
      telefone: formData.telefone ? unmask(formData.telefone) : undefined,
      email_responsavel: formData.email_responsavel || undefined,
      email_copia: formData.email_copia || undefined,
    };

    let createdCliente: any;
    if (isEditing) {
      if (ataFile) {
        const ext = ataFile.name.split('.').pop();
        const filePath = `${cliente.id}/ata.${ext}`;
        const { error: uploadErr } = await supabase.storage.from('atas').upload(filePath, ataFile, { upsert: true });
        if (uploadErr) {
          toast.error('Erro ao enviar ata: ' + uploadErr.message);
          return;
        }
        (data as any).ata_url = filePath;
      }

      const newSaldoInicial = Number(data.saldo_lucros_acumulados) || 0;
      await updateCliente.mutateAsync({ id: cliente.id, ...data });

      if (data.ata_registrada) {
        try {
          const { data: movs, error: movsError } = await supabase
            .from('movimentacoes_lucros')
            .select('valor, tipo, distribuicao_id, cliente_origem_id, cliente_destino_id, distribuicao:distribuicoes(status)')
            .eq('cliente_id', cliente.id);
          if (movsError) throw movsError;
          const rows = (movs || []) as any[];

          // Remove only the previous manual "Saldo inicial" row (never transfers/abatements)
          const { error: deleteError } = await supabase
            .from('movimentacoes_lucros')
            .delete()
            .eq('cliente_id', cliente.id)
            .is('distribuicao_id', null)
            .is('cliente_origem_id', null)
            .is('cliente_destino_id', null);
          if (deleteError) throw deleteError;

          if (newSaldoInicial > 0) {
            const { error: insertError } = await supabase.from('movimentacoes_lucros').insert({
              cliente_id: cliente.id,
              tipo: 'ENTRADA',
              valor: newSaldoInicial,
              saldo_anterior: 0,
              saldo_posterior: newSaldoInicial,
              descricao: 'Saldo inicial',
            });
            if (insertError) throw insertError;
          }

          // Recompute remaining balance: initial + transfers in - transfers out - abatements
          const saldoRestante = calcularSaldoAta(newSaldoInicial, rows);
          const { error: saldoError } = await supabase
            .from('clientes')
            .update({ saldo_lucros_acumulados: saldoRestante })
            .eq('id', cliente.id);
          if (saldoError) throw saldoError;
          const { error: reconcileError } = await supabase.rpc('reconciliar_saldo_ata_cliente', { _cliente_id: cliente.id });
          if (reconcileError) throw reconcileError;
          await Promise.all([
            queryClient.invalidateQueries({ queryKey: ['clientes'] }),
            queryClient.invalidateQueries({ queryKey: ['cliente'] }),
            queryClient.invalidateQueries({ queryKey: ['movimentacoes_lucros'] }),
            queryClient.invalidateQueries({ queryKey: ['alertas'] }),
          ]);
        } catch (e) {
          console.error('Erro ao atualizar saldo inicial:', e);
          toast.error('Não foi possível concluir o recálculo do saldo da ata. Tente salvar novamente.');
          return;
        }
      }

    } else {
      const validSocios = socios
        .filter((s) => s.nome.trim())
        .map((s) => ({
          nome: s.nome.trim(),
          cpf: s.cpf ? unmask(s.cpf) : '',
          percentual: s.percentual ? parseFloat(s.percentual) : undefined,
          data_entrada: s.data_entrada || null,
        }));

      createdCliente = await createCliente.mutateAsync({ ...data, socios: validSocios });

      if (ataFile && createdCliente?.id) {
        const ext = ataFile.name.split('.').pop();
        const filePath = `${createdCliente.id}/ata.${ext}`;
        const { error: uploadErr } = await supabase.storage.from('atas').upload(filePath, ataFile, { upsert: true });
        if (!uploadErr) {
          await supabase.from('clientes').update({ ata_url: filePath } as any).eq('id', createdCliente.id);
        }
      }

      // Register initial balance movement for new client with ata registrada
      if (createdCliente?.id && data.ata_registrada && Number(data.saldo_lucros_acumulados) > 0) {
        try {
          const valorInicial = Number(data.saldo_lucros_acumulados);
          await supabase.from('movimentacoes_lucros').insert({
            cliente_id: createdCliente.id,
            tipo: 'ENTRADA',
            valor: valorInicial,
            saldo_anterior: 0,
            saldo_posterior: valorInicial,
            descricao: 'Saldo inicial',
          });
        } catch (e) {
          console.error('Erro ao registrar saldo inicial:', e);
        }
      }

      if (createdCliente?.id) {
        try {
          const cnpjDigits = unmask(formData.cnpj);
          const internalEmail = `cnpj_${cnpjDigits}@distribuilucros.app`;
          const { data: fnData, error: fnError } = await supabase.functions.invoke('manage-admin', {
            body: {
              action: 'create',
              email: internalEmail,
              password: '2mCliente',
              role: 'cliente',
              cliente_ids: [createdCliente.id],
            },
          });
          if (fnError || fnData?.error) {
            toast.error('Cliente criado, mas erro ao criar acesso: ' + (fnData?.error || fnError?.message));
          } else {
            toast.success('Acesso ao portal criado com sucesso!');
          }
        } catch (err: any) {
          toast.error('Cliente criado, mas erro ao criar acesso: ' + err.message);
        }
      }
    }

    onOpenChange(false);
    setFormData({
      razao_social: '',
      cnpj: '',
      email_responsavel: '',
      email_copia: '',
      telefone: '',
      status: 'ativo',
      tag: '2M_CONTABILIDADE',
      ata_registrada: false,
      saldo_lucros_acumulados: 0,
    });
    setSocios([{ nome: '', cpf: '', percentual: '', data_entrada: '' }]);
    setAtaFile(null);
  };

  const isPending = createCliente.isPending || updateCliente.isPending;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-2xl max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{isEditing ? t('clients.editClient') : t('clients.newClient')}</DialogTitle>
          <DialogDescription>
            {isEditing
              ? t('clients.updateInfo')
              : t('clients.fillData')}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="razao_social">{t('clients.corporateNameLabel')}</Label>
            <Input
              id="razao_social"
              value={formData.razao_social}
              onChange={(e) => setFormData({ ...formData, razao_social: e.target.value })}
              required
              disabled={isPending}
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="cnpj">{t('clients.cnpjLabel')}</Label>
            <div className="flex gap-2">
              <Input
                id="cnpj"
                value={formData.cnpj}
                onChange={(e) => setFormData({ ...formData, cnpj: maskCNPJ(e.target.value) })}
                placeholder="00.000.000/0000-00"
                maxLength={18}
                required
                disabled={isPending || fetchingCnpj}
                className="flex-1"
              />
              <TooltipProvider>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button
                      type="button"
                      variant="outline"
                      size="icon"
                      onClick={handleFetchCnpj}
                      disabled={isPending || fetchingCnpj || unmask(formData.cnpj).length !== 14}
                    >
                      {fetchingCnpj ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Search className="h-4 w-4" />
                      )}
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent>Consultar CNPJ na Receita Federal</TooltipContent>
                </Tooltip>
              </TooltipProvider>
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="telefone">{t('clients.phoneLabel')}</Label>
            <Input
              id="telefone"
              value={formData.telefone}
              onChange={(e) => setFormData({ ...formData, telefone: maskPhone(e.target.value) })}
              placeholder="(00) 00000-0000"
              maxLength={15}
              disabled={isPending}
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="status">{t('clients.statusLabel')}</Label>
            <Select
              value={formData.status}
              onValueChange={(value: StatusCliente) => setFormData({ ...formData, status: value })}
              disabled={isPending}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ativo">{t('clients.active')}</SelectItem>
                <SelectItem value="suspenso">{t('clients.suspended')}</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-2">
            <Label htmlFor="tag">Empresa</Label>
            <Select
              value={formData.tag || '2M_CONTABILIDADE'}
              onValueChange={(value: TagCliente) => setFormData({ ...formData, tag: value })}
              disabled={isPending}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="2M_CONTABILIDADE">2M Contabilidade</SelectItem>
                <SelectItem value="2M_SAUDE">2M Saúde</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-4 pt-4 border-t">
            <div className={`flex items-center justify-between rounded-lg p-3 ${formData.ata_registrada ? 'bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800' : 'bg-muted/50 border border-border'}`}>
              <div className="flex items-center gap-3">
                <FileText className={`h-5 w-5 ${formData.ata_registrada ? 'text-emerald-600' : 'text-muted-foreground'}`} />
                <div>
                  <Label className="text-base font-semibold cursor-pointer">Ata Registrada</Label>
                  <p className="text-xs text-muted-foreground">Ativa o controle de lucros acumulados isentos de IR</p>
                </div>
              </div>
              <Switch
                checked={formData.ata_registrada || false}
                onCheckedChange={(v) => setFormData({ ...formData, ata_registrada: v })}
                disabled={isPending}
              />
            </div>
            {formData.ata_registrada && (
              <div className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="saldo_lucros">Saldo Inicial de Lucros Acumulados (R$)</Label>
                  <Input
                    id="saldo_lucros"
                    type="number"
                    step="0.01"
                    min="0"
                    value={formData.saldo_lucros_acumulados === 0 ? '' : formData.saldo_lucros_acumulados}
                    onChange={(e) => setFormData({ ...formData, saldo_lucros_acumulados: e.target.value === '' ? 0 : parseFloat(e.target.value) })}
                    disabled={isPending}
                    placeholder="0,00"
                  />
                  <p className="text-xs text-muted-foreground">
                    Informe o saldo total inicial disponível (antes de qualquer abatimento). Ele aparecerá fixo no topo do extrato e será reduzido conforme as distribuições aprovadas.
                  </p>

                </div>
                <div className="space-y-2">
                  <Label>Anexar Ata</Label>
                  {isEditing && cliente.ata_url && !ataFile && (
                    <div className="flex items-center gap-2 text-sm text-muted-foreground mb-2">
                      <FileText className="h-4 w-4 text-emerald-600" />
                      <button
                        type="button"
                        onClick={async () => {
                          const raw = cliente.ata_url as string;
                          let path = raw;
                          const marker = '/atas/';
                          const idx = raw.indexOf(marker);
                          if (idx !== -1) path = raw.substring(idx + marker.length);
                          const { data: signed, error } = await supabase.storage.from('atas').createSignedUrl(path, 60);
                          if (error || !signed?.signedUrl) {
                            toast.error('Não foi possível abrir a ata');
                            return;
                          }
                          window.open(signed.signedUrl, '_blank', 'noopener,noreferrer');
                        }}
                        className="text-primary hover:underline flex items-center gap-1"
                      >
                        Ver ata anexada <ExternalLink className="h-3 w-3" />
                      </button>
                    </div>
                  )}
                  <div className="flex items-center gap-2">
                    <label
                      htmlFor="ata-file"
                      className="flex items-center gap-2 px-3 py-2 rounded-md border border-input bg-background text-sm cursor-pointer hover:bg-muted transition-colors"
                    >
                      <Upload className="h-4 w-4" />
                      {ataFile ? ataFile.name : (isEditing && cliente.ata_url ? 'Substituir arquivo' : 'Selecionar arquivo')}
                    </label>
                    <input
                      id="ata-file"
                      type="file"
                      accept=".pdf,.jpg,.jpeg,.png,.doc,.docx"
                      className="hidden"
                      onChange={(e) => setAtaFile(e.target.files?.[0] || null)}
                      disabled={isPending}
                    />
                    {ataFile && (
                      <Button type="button" variant="ghost" size="icon" className="h-7 w-7" onClick={() => setAtaFile(null)}>
                        <X className="h-3.5 w-3.5" />
                      </Button>
                    )}
                  </div>
                  <p className="text-xs text-muted-foreground">
                    Formatos aceitos: PDF, JPG, PNG, DOC, DOCX
                  </p>
                </div>
              </div>
            )}
          </div>

          {!isEditing && (
            <div className="space-y-3 pt-2 border-t">
              <div className="flex items-center justify-between">
                <Label className="text-base font-semibold flex items-center gap-2">
                  <Users className="h-4 w-4 text-accent" />
                  {t('clients.partnersRequired')}
                </Label>
                <Button type="button" size="sm" variant="outline" className="gap-1 h-7 text-xs" onClick={addSocio} disabled={isPending}>
                  <Plus className="h-3 w-3" />
                  {t('clients.addPartner')}
                </Button>
              </div>

              {socios.map((socio, index) => (
                <div key={index} className="rounded-md border p-3 space-y-2 relative">
                  {socios.length > 1 && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="absolute top-1 right-1 h-6 w-6 text-muted-foreground hover:text-destructive"
                      onClick={() => removeSocio(index)}
                      disabled={isPending}
                    >
                      <X className="h-3.5 w-3.5" />
                    </Button>
                  )}
                  <p className="text-xs font-medium text-muted-foreground">{t('clients.partnerNumber')} {index + 1}</p>
                  <div className="space-y-2">
                      <Input
                        placeholder={t('clients.fullNamePlaceholder')}
                        value={socio.nome}
                        onChange={(e) => updateSocio(index, 'nome', e.target.value)}
                        disabled={isPending}
                      />
                      <div className="space-y-1">
                        <Label className="text-xs text-muted-foreground">Data de entrada na empresa</Label>
                        <Input
                          type="date"
                          value={socio.data_entrada}
                          onChange={(e) => updateSocio(index, 'data_entrada', e.target.value)}
                          disabled={isPending}
                        />
                      </div>
                  </div>
                </div>
              ))}
            </div>
          )}

          {!isEditing && (
            <div className="space-y-2 pt-2 border-t">
              <div className="flex items-center gap-2">
                <Link2 className="h-4 w-4 text-accent" />
                <Label className="text-base font-semibold">Acesso ao Portal</Label>
              </div>
              <p className="text-xs text-muted-foreground">
                Ao cadastrar, será criado automaticamente o acesso ao portal com o CNPJ como login e senha padrão "2mCliente". O usuário deverá alterá-la no primeiro acesso.
              </p>
            </div>
          )}

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={isPending}>
              {t('common.cancel')}
            </Button>
            <Button type="submit" disabled={isPending}>
              {isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {isEditing ? t('common.save') : t('partners.register')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

// ─── Sócio Form Dialog ──────────────────────────────────────────────────

interface SocioFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  socio: Socio | null;
  clienteId: string;
}

function SocioFormDialog({ open, onOpenChange, socio, clienteId }: SocioFormDialogProps) {
  const { t } = useLanguage();
  const createSocio = useCreateSocio();
  const updateSocio = useUpdateSocio();
  const isEditing = !!socio;

  const [formData, setFormData] = useState({
    nome: '',
    cpf: '',
    tipo_pessoa: 'PF' as 'PF' | 'PJ',
    percentual: '',
    ativo: true,
    data_entrada: '',
    data_saida: '',
  });

  useEffect(() => {
    if (!open) return;
    if (socio) {
      setFormData({
        nome: socio.nome,
        cpf: socio.tipo_pessoa === 'PJ' ? formatCNPJ(socio.cpf) : formatCPF(socio.cpf),
        tipo_pessoa: socio.tipo_pessoa ?? 'PF',
        percentual: socio.percentual?.toString() || '',
        ativo: socio.ativo,
        data_entrada: socio.data_entrada || '',
        data_saida: socio.data_saida || '',
      });
    } else {
      setFormData({
        nome: '',
        cpf: '',
        tipo_pessoa: 'PF',
        percentual: '',
        ativo: true,
        data_entrada: '',
        data_saida: '',
      });
    }
  }, [open, socio]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    const data: CreateSocioData = {
      cliente_id: clienteId,
      nome: formData.nome,
      cpf: formData.cpf ? unmask(formData.cpf) : '',
      tipo_pessoa: formData.tipo_pessoa,
      ativo: formData.ativo,
      data_entrada: formData.data_entrada || null,
      data_saida: formData.data_saida || null,
    };

    if (isEditing) {
      await updateSocio.mutateAsync({ id: socio.id, ...data });
    } else {
      await createSocio.mutateAsync(data);
    }

    onOpenChange(false);
    setFormData({ nome: '', cpf: '', tipo_pessoa: 'PF', percentual: '', ativo: true, data_entrada: '', data_saida: '' });
  };

  const isPending = createSocio.isPending || updateSocio.isPending;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{isEditing ? t('partners.editPartner') : t('partners.newPartner')}</DialogTitle>
          <DialogDescription>
            {isEditing ? t('partners.updateInfo') : t('partners.fillData')}
          </DialogDescription>
        </DialogHeader>


        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="nome">{t('partners.fullName')} *</Label>
            <Input
              id="nome"
              value={formData.nome}
              onChange={(e) => setFormData({ ...formData, nome: e.target.value })}
              required
              disabled={isPending}
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="tipo_pessoa">Tipo de sócio *</Label>
            <Select
              value={formData.tipo_pessoa}
              onValueChange={(v) => setFormData({ ...formData, tipo_pessoa: v as 'PF' | 'PJ', cpf: '' })}
              disabled={isPending}
            >
              <SelectTrigger id="tipo_pessoa">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="PF">Pessoa física (CPF)</SelectItem>
                <SelectItem value="PJ">Pessoa jurídica (CNPJ)</SelectItem>
              </SelectContent>
            </Select>
            <p className="text-xs text-muted-foreground">
              Sócio pessoa jurídica não gera abatimento do saldo de lucros acumulados (não há tributação de PJ para PJ).
            </p>
          </div>

          <div className="space-y-2">
            <Label htmlFor="socio_doc">{formData.tipo_pessoa === 'PJ' ? 'CNPJ' : 'CPF'}</Label>
            <Input
              id="socio_doc"
              value={formData.cpf}
              onChange={(e) =>
                setFormData({
                  ...formData,
                  cpf: formData.tipo_pessoa === 'PJ' ? maskCNPJ(e.target.value) : maskCPF(e.target.value),
                })
              }
              placeholder={formData.tipo_pessoa === 'PJ' ? '00.000.000/0000-00' : '000.000.000-00'}
              disabled={isPending}
            />
          </div>



          <div className="space-y-2">
            <Label htmlFor="data_entrada">Data de entrada na empresa</Label>
            <Input
              id="data_entrada"
              type="date"
              value={formData.data_entrada}
              onChange={(e) => setFormData({ ...formData, data_entrada: e.target.value })}
              disabled={isPending}
            />
            <p className="text-xs text-muted-foreground">
              O sócio não poderá receber distribuições com data anterior à entrada.
            </p>
          </div>

          <div className="space-y-2">
            <Label htmlFor="data_saida">Data de saída da empresa</Label>
            <Input
              id="data_saida"
              type="date"
              value={formData.data_saida}
              onChange={(e) => setFormData({ ...formData, data_saida: e.target.value })}
              disabled={isPending}
            />
            <p className="text-xs text-muted-foreground">
              Preencha apenas se o sócio saiu. Não haverá retiradas após essa data.
            </p>
          </div>


          <div className="flex items-center justify-between">
            <Label htmlFor="ativo">{t('partners.active')}</Label>
            <Switch
              id="ativo"
              checked={formData.ativo}
              onCheckedChange={(v) => setFormData({ ...formData, ativo: v })}
              disabled={isPending}
            />
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={isPending}>
              {t('common.cancel')}
            </Button>
            <Button type="submit" disabled={isPending}>
              {isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {isEditing ? t('common.save') : t('partners.register')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
