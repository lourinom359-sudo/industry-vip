import {
  AlertCircle,
  ArrowLeft,
  BarChart3,
  Bell,
  CheckCircle2,
  ClipboardList,
  Coins,
  CreditCard,
  Download,
  FileText,
  Landmark,
  Layers,
  MessageSquare,
  RefreshCw,
  Search,
  Settings,
  ShieldCheck,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { formatMT } from '../data/catalog';
import {
  adminAdjustUserBalance,
  adminBatchDistributeRevenue,
  adminConfirmDeposit,
  adminProcessWithdrawal,
  adminRecordCompanyLedger,
  adminRejectDeposit,
  adminReplySupportTicket,
  adminSeedCatalog,
  adminSendUserNotification,
  adminToggleUserStatus,
  adminUpdateContractAndCreditRevenue,
  adminUpdatePlatformSettings,
  adminUpdateProduct,
  adminUpdateUserRole,
  fetchAdminWorkspaceData,
} from '../services/firestoreService';
import type {
  AuditLog,
  CompanyLedgerEntry,
  ContractStatus,
  DepositRecord,
  EquipmentContract,
  IndustrialProduct,
  LanguageCode,
  PlatformSettings,
  SupportTicket,
  SupportTicketStatus,
  TeamMemberRecord,
  UserAccount,
  UserRole,
  WithdrawalRequest,
} from '../types/industry';

interface AdminPanelProps {
  products: IndustrialProduct[];
  isSeeded: boolean;
  lang: LanguageCode;
  settings?: PlatformSettings;
  onBack?: () => void;
  onRefreshCatalog: () => void;
}

type AdminSection =
  | 'overview'
  | 'users'
  | 'deposits'
  | 'withdrawals'
  | 'products'
  | 'contracts'
  | 'ledger'
  | 'support'
  | 'audit'
  | 'settings';

const DEFAULT_SETTINGS: PlatformSettings = {
  mpesaAccount: '840000000',
  mpesaAccountName: 'INDUSTRY VIP M-PESA',
  emolaAccount: '873796680',
  emolaAccountName: 'INDUSTRY VIP Movitel',
  bankIban: 'MZ59 0001 0000 0000 0000 0000 1',
  minDeposit: 250,
  minWithdrawal: 100,
  withdrawalFeePercent: 0,
  withdrawalHours: 'Segunda a Sexta, 09:00 às 21:00',
  welcomeNotice:
    '1. VIP Especial limitado a 30 unidades.\n2. Depósito mínimo de 250 MZN.\n3. Levantamento mínimo de 100 MZN dentro do saldo disponível.\n4. Horário de processamento: Segunda a Sexta, 09h às 21h.',
  supportContact: 'Atendimento oficial integrado na plataforma (Seg–Sex 09:00–21:00).',
};

function formatDateTime(value: unknown): string {
  if (!value) return '—';
  let d: Date | null = null;
  if (typeof value === 'string') {
    const parsed = Date.parse(value);
    if (!Number.isNaN(parsed)) d = new Date(parsed);
  } else if (typeof value === 'object' && value !== null && 'toDate' in value) {
    const fn = (value as { toDate?: () => Date }).toDate;
    if (typeof fn === 'function') d = fn();
  }
  if (!d) return '—';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function AdminPanel({
  products,
  isSeeded,
  lang,
  settings: initialSettings,
  onBack,
  onRefreshCatalog,
}: AdminPanelProps) {
  const isPt = lang === 'pt';
  const [section, setSection] = useState<AdminSection>('overview');
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState('');
  const [feedback, setFeedback] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const [users, setUsers] = useState<UserAccount[]>([]);
  const [deposits, setDeposits] = useState<DepositRecord[]>([]);
  const [withdrawals, setWithdrawals] = useState<WithdrawalRequest[]>([]);
  const [contracts, setContracts] = useState<EquipmentContract[]>([]);
  const [companyLedger, setCompanyLedger] = useState<CompanyLedgerEntry[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [teamMembers, setTeamMembers] = useState<TeamMemberRecord[]>([]);
  const [settingsDraft, setSettingsDraft] = useState<PlatformSettings>(
    initialSettings || DEFAULT_SETTINGS
  );

  // Filters & search
  const [userSearch, setUserSearch] = useState('');
  const [userFilter, setUserFilter] = useState<'all' | 'active' | 'suspended' | 'admin'>('all');
  const [managedUser, setManagedUser] = useState<UserAccount | null>(null);
  const [adjDirection, setAdjDirection] = useState<'credit' | 'debit'>('credit');
  const [adjAmount, setAdjAmount] = useState('');
  const [adjReason, setAdjReason] = useState('');

  const [depSearch, setDepSearch] = useState('');
  const [depFilter, setDepFilter] = useState<'pending' | 'confirmed' | 'rejected' | 'all'>('pending');
  const [depNotes, setDepNotes] = useState<Record<string, string>>({});

  const [wdSearch, setWdSearch] = useState('');
  const [wdFilter, setWdFilter] = useState<'pending' | 'approved' | 'paid' | 'rejected' | 'all'>('pending');
  const [wdNotes, setWdNotes] = useState<Record<string, string>>({});

  const [productDrafts, setProductDrafts] = useState<
    Record<
      string,
      {
        name: string;
        nameEn: string;
        price: number;
        projectedDailyRevenue: number;
        durationDays: number;
        availableUnits: number;
        totalUnits: number;
        active: boolean;
      }
    >
  >({});

  const [contractSearch, setContractSearch] = useState('');
  const [contractFilter, setContractFilter] = useState<'all' | ContractStatus>('all');
  const [contractDrafts, setContractDrafts] = useState<
    Record<string, { status: ContractStatus; leaseReference: string; creditAmount: string }>
  >({});
  const [selectedContractIds, setSelectedContractIds] = useState<string[]>([]);
  const [batchLeaseRef, setBatchLeaseRef] = useState('');
  const [batchMode, setBatchMode] = useState<'projected_daily' | 'fixed_amount'>('projected_daily');
  const [batchFixedAmount, setBatchFixedAmount] = useState('');

  const [ledgerFilter, setLedgerFilter] = useState<'all' | 'revenue' | 'expense'>('all');
  const [ledgerKind, setLedgerKind] = useState<'revenue' | 'expense'>('revenue');
  const [ledgerCategory, setLedgerCategory] = useState('Aluguer Industrial');
  const [ledgerAmount, setLedgerAmount] = useState('');
  const [ledgerDesc, setLedgerDesc] = useState('');
  const [ledgerLeaseRef, setLedgerLeaseRef] = useState('');

  const [ticketFilter, setTicketFilter] = useState<'all' | SupportTicketStatus>('all');
  const [ticketReplies, setTicketReplies] = useState<
    Record<string, { status: SupportTicketStatus; reply: string }>
  >({});
  const [notifUserId, setNotifUserId] = useState('ALL');
  const [notifTitle, setNotifTitle] = useState('');
  const [notifMessage, setNotifMessage] = useState('');
  const [notifCategory, setNotifCategory] = useState<'finance' | 'contract' | 'security' | 'system'>('system');

  const [auditSearch, setAuditSearch] = useState('');

  const loadWorkspace = useCallback(async () => {
    setLoading(true);
    setErrorMsg('');
    try {
      const data = await fetchAdminWorkspaceData();
      setUsers(data.users);
      setDeposits(data.deposits);
      setWithdrawals(data.withdrawals);
      setContracts(data.contracts);
      setCompanyLedger(data.companyLedger);
      setAuditLogs(data.auditLogs);
      setTickets(data.tickets);
      setTeamMembers(data.teamMembers || []);
      if (data.settings) {
        setSettingsDraft(data.settings);
      }

      setManagedUser((prev) =>
        prev ? data.users.find((u) => u.uid === prev.uid) || null : null
      );

      const cDrafts: Record<string, { status: ContractStatus; leaseReference: string; creditAmount: string }> = {};
      for (const c of data.contracts) {
        cDrafts[c.id] = {
          status: c.status,
          leaseReference: c.leaseReference || '',
          creditAmount: '0',
        };
      }
      setContractDrafts(cDrafts);

      const tDrafts: Record<string, { status: SupportTicketStatus; reply: string }> = {};
      for (const tk of data.tickets) {
        tDrafts[tk.id] = { status: tk.status, reply: tk.adminReply || '' };
      }
      setTicketReplies(tDrafts);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao carregar painel administrativo.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadWorkspace();
  }, [loadWorkspace]);

  useEffect(() => {
    const pDrafts: Record<
      string,
      {
        name: string;
        nameEn: string;
        price: number;
        projectedDailyRevenue: number;
        durationDays: number;
        availableUnits: number;
        totalUnits: number;
        active: boolean;
      }
    > = {};
    for (const p of products) {
      pDrafts[p.id] = {
        name: p.name,
        nameEn: p.nameEn,
        price: p.price,
        projectedDailyRevenue: p.projectedDailyRevenue,
        durationDays: p.durationDays,
        availableUnits: p.availableUnits,
        totalUnits: p.totalUnits,
        active: p.active,
      };
    }
    setProductDrafts(pDrafts);
  }, [products]);

  async function runAction(id: string, fn: () => Promise<void>, okMessage: string) {
    setBusyId(id);
    setErrorMsg('');
    setFeedback('');
    try {
      await fn();
      setFeedback(okMessage);
      await loadWorkspace();
      onRefreshCatalog();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro na operação administrativa.');
    } finally {
      setBusyId('');
    }
  }

  // Live metrics computed strictly from real records
  const pendingDepositsCount = deposits.filter((d) => d.status === 'pending').length;
  const pendingWithdrawalsCount = withdrawals.filter(
    (w) => w.status === 'pending' || w.status === 'approved'
  ).length;
  const openTicketsCount = tickets.filter((t) => t.status !== 'resolved').length;
  const pendingContractsCount = contracts.filter((c) => c.status === 'pending_activation').length;

  const totalConfirmedDeposits = deposits
    .filter((d) => d.status === 'confirmed')
    .reduce((acc, d) => acc + d.amount, 0);
  const totalPaidWithdrawals = withdrawals
    .filter((w) => w.status === 'paid')
    .reduce((acc, w) => acc + w.amount, 0);
  const companyRevenue = companyLedger
    .filter((e) => e.kind === 'revenue')
    .reduce((acc, e) => acc + e.amount, 0);
  const companyExpenses = companyLedger
    .filter((e) => e.kind === 'expense')
    .reduce((acc, e) => acc + e.amount, 0);
  const netCorporateResult = companyRevenue - companyExpenses;
  const totalUserAvailable = users.reduce((acc, u) => acc + u.availableBalance, 0);
  const totalUserPendingHold = users.reduce((acc, u) => acc + u.pendingWithdrawalBalance, 0);
  const totalDistributedRevenue = contracts.reduce((acc, c) => acc + c.realizedRevenue, 0);
  const vipEspecial = products.find((p) => p.id === 'vip-especial' || p.isLimited);

  // Filtered lists
  const filteredUsers = useMemo(() => {
    const q = userSearch.trim().toLowerCase();
    return users.filter((u) => {
      if (userFilter === 'active' && u.accountStatus !== 'active') return false;
      if (userFilter === 'suspended' && u.accountStatus !== 'suspended') return false;
      if (userFilter === 'admin' && u.role !== 'admin') return false;
      if (!q) return true;
      return (
        u.phone.toLowerCase().includes(q) ||
        u.fullName.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        u.referralCode.toLowerCase().includes(q)
      );
    });
  }, [users, userSearch, userFilter]);

  const filteredDeposits = useMemo(() => {
    const q = depSearch.trim().toLowerCase();
    return deposits.filter((d) => {
      if (depFilter !== 'all' && d.status !== depFilter) return false;
      if (!q) return true;
      return (
        d.userEmail.toLowerCase().includes(q) ||
        d.transactionReference.toLowerCase().includes(q) ||
        d.id.toLowerCase().includes(q)
      );
    });
  }, [deposits, depSearch, depFilter]);

  const filteredWithdrawals = useMemo(() => {
    const q = wdSearch.trim().toLowerCase();
    return withdrawals.filter((w) => {
      if (wdFilter !== 'all' && w.status !== wdFilter) return false;
      if (!q) return true;
      return (
        w.userEmail.toLowerCase().includes(q) ||
        w.destinationAccount.toLowerCase().includes(q) ||
        w.operationReference.toLowerCase().includes(q) ||
        w.id.toLowerCase().includes(q)
      );
    });
  }, [withdrawals, wdSearch, wdFilter]);

  const filteredContracts = useMemo(() => {
    const q = contractSearch.trim().toLowerCase();
    return contracts.filter((c) => {
      if (contractFilter !== 'all' && c.status !== contractFilter) return false;
      if (!q) return true;
      return (
        c.id.toLowerCase().includes(q) ||
        c.userEmail.toLowerCase().includes(q) ||
        c.productCode.toLowerCase().includes(q) ||
        (c.leaseReference || '').toLowerCase().includes(q)
      );
    });
  }, [contracts, contractSearch, contractFilter]);

  const filteredCompanyLedger = useMemo(() => {
    if (ledgerFilter === 'all') return companyLedger;
    return companyLedger.filter((e) => e.kind === ledgerFilter);
  }, [companyLedger, ledgerFilter]);

  const filteredTickets = useMemo(() => {
    if (ticketFilter === 'all') return tickets;
    return tickets.filter((t) => t.status === ticketFilter);
  }, [tickets, ticketFilter]);

  const filteredAuditLogs = useMemo(() => {
    const q = auditSearch.trim().toLowerCase();
    if (!q) return auditLogs;
    return auditLogs.filter(
      (a) =>
        a.actorEmail.toLowerCase().includes(q) ||
        a.action.toLowerCase().includes(q) ||
        a.summary.toLowerCase().includes(q) ||
        a.targetId.toLowerCase().includes(q)
    );
  }, [auditLogs, auditSearch]);

  // CSV Exports
  function downloadCsv(filename: string, rows: string[][]) {
    const escapeCell = (cell: string) => `"${String(cell).replace(/"/g, '""')}"`;
    const csv = rows.map((r) => r.map(escapeCell).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    link.click();
    URL.revokeObjectURL(url);
  }

  function exportFinancialCsv() {
    downloadCsv(`industry-vip-financeiro-${new Date().toISOString().slice(0, 10)}.csv`, [
      ['Métrica', 'Valor (MT)'],
      ['Depósitos Confirmados', totalConfirmedDeposits.toFixed(2)],
      ['Levantamentos Pagos', totalPaidWithdrawals.toFixed(2)],
      ['Receitas Industriais Empresa', companyRevenue.toFixed(2)],
      ['Despesas Operacionais Empresa', companyExpenses.toFixed(2)],
      ['Resultado Líquido Corporativo', netCorporateResult.toFixed(2)],
      ['Passivo Saldos Disponíveis Utilizadores', totalUserAvailable.toFixed(2)],
      ['Passivo Levantamentos Retidos', totalUserPendingHold.toFixed(2)],
      ['Receitas Reais Distribuídas Contratos', totalDistributedRevenue.toFixed(2)],
      ['Total Utilizadores', String(users.length)],
      ['Total Contratos', String(contracts.length)],
    ]);
  }

  function exportUsersCsv() {
    downloadCsv(`industry-vip-utilizadores-${new Date().toISOString().slice(0, 10)}.csv`, [
      ['UID', 'Telefone / Email', 'Perfil', 'Estado', 'Código Convite', 'Saldo Disponível (MT)', 'Total Depositado (MT)', 'Total Levantado (MT)'],
      ...users.map((u) => [
        u.uid,
        u.phone || u.email,
        u.role,
        u.accountStatus,
        u.referralCode,
        u.availableBalance.toFixed(2),
        u.totalDeposited.toFixed(2),
        u.totalWithdrawn.toFixed(2),
      ]),
    ]);
  }

  function exportDepositsCsv() {
    downloadCsv(`industry-vip-depositos-${new Date().toISOString().slice(0, 10)}.csv`, [
      ['ID', 'Utilizador', 'Método', 'Referência', 'Montante (MT)', 'Estado', 'Data'],
      ...deposits.map((d) => [
        d.id,
        d.userEmail,
        d.paymentMethod.toUpperCase(),
        d.transactionReference,
        d.amount.toFixed(2),
        d.status,
        formatDateTime(d.createdAt),
      ]),
    ]);
  }

  const navItems: {
    id: AdminSection;
    label: string;
    icon: typeof BarChart3;
    badge?: number;
  }[] = [
    { id: 'overview', label: isPt ? 'Visão Geral' : 'Overview', icon: BarChart3 },
    { id: 'users', label: isPt ? 'Utilizadores' : 'Users', icon: Users, badge: users.length },
    {
      id: 'deposits',
      label: isPt ? 'Depósitos' : 'Deposits',
      icon: CreditCard,
      badge: pendingDepositsCount || undefined,
    },
    {
      id: 'withdrawals',
      label: isPt ? 'Levantamentos' : 'Withdrawals',
      icon: Wallet,
      badge: pendingWithdrawalsCount || undefined,
    },
    { id: 'products', label: isPt ? 'Catálogo VIP' : 'VIP Catalog', icon: Layers },
    {
      id: 'contracts',
      label: isPt ? 'Contratos' : 'Contracts',
      icon: FileText,
      badge: pendingContractsCount || undefined,
    },
    { id: 'ledger', label: isPt ? 'Finanças Empresa' : 'Corporate Ledger', icon: Landmark },
    {
      id: 'support',
      label: isPt ? 'Suporte & Mensagens' : 'Support & Notices',
      icon: MessageSquare,
      badge: openTicketsCount || undefined,
    },
    { id: 'audit', label: isPt ? 'Auditoria' : 'Audit Logs', icon: ClipboardList },
    { id: 'settings', label: isPt ? 'Configurações' : 'Settings', icon: Settings },
  ];

  // Real cashflow comparison bars for Overview chart
  const cashflowSeries = [
    { label: isPt ? 'Depósitos' : 'Deposits', value: totalConfirmedDeposits, color: '#0E5E8A' },
    { label: isPt ? 'Levantamentos' : 'Payouts', value: totalPaidWithdrawals, color: '#D97706' },
    { label: isPt ? 'Receita Emp.' : 'Corp. Rev.', value: companyRevenue, color: '#15803D' },
    { label: isPt ? 'Despesa Emp.' : 'Corp. Exp.', value: companyExpenses, color: '#DC2626' },
    { label: isPt ? 'Distribuído' : 'Distributed', value: totalDistributedRevenue, color: '#1D6D8A' },
  ];
  const maxCashflowValue = Math.max(1, ...cashflowSeries.map((item) => item.value));

  return (
    <div className="min-h-screen bg-[#F3F8FB] text-[#0F2744] pb-24 md:pb-12">
      {/* Top Executive Console Bar */}
      <div className="bg-white border-b border-[#CBE5F2]">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 py-4 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            {onBack && (
              <button
                type="button"
                onClick={onBack}
                className="min-h-[38px] px-3 py-1.5 text-xs font-semibold text-[#0F2744] bg-[#F3F8FB] border border-[#CBE5F2] rounded-lg hover:bg-[#E1F0F7] inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                {isPt ? 'Plataforma' : 'Platform'}
              </button>
            )}
            <div>
              <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#1D6D8A] tracking-wide">
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>INDUSTRY VIP / {isPt ? 'Painel Administrativo' : 'Admin Console'}</span>
              </div>
              <h1 className="font-editorial text-lg sm:text-xl font-bold text-[#0F2744] tracking-tight">
                {navItems.find((n) => n.id === section)?.label}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={exportFinancialCsv}
              className="min-h-[38px] px-3.5 py-1.5 text-xs font-semibold text-[#0F2744] bg-white border border-[#CBE5F2] rounded-lg hover:bg-[#F3F8FB] inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              {isPt ? 'Exportar CSV' : 'Export CSV'}
            </button>
            <button
              type="button"
              onClick={() => void loadWorkspace()}
              className="min-h-[38px] px-3.5 py-1.5 text-xs font-semibold text-white bg-[#1D6D8A] hover:bg-[#16576F] rounded-lg inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              {isPt ? 'Atualizar' : 'Refresh'}
            </button>
          </div>
        </div>
      </div>

      {/* Main Split Workspace: Fixed 256px Desktop Sidebar + Responsive Main Canvas */}
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 pt-6 flex flex-col lg:flex-row gap-6 items-start">
        {/* Desktop Sidebar */}
        <aside className="hidden lg:block w-64 shrink-0 bg-white border border-[#CBE5F2] rounded-xl p-3 space-y-1 sticky top-20">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = section === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setSection(item.id)}
                className={`w-full px-3 py-2.5 rounded-lg text-xs font-semibold flex items-center justify-between gap-2 transition-colors whitespace-nowrap cursor-pointer ${
                  active
                    ? 'bg-[#1D6D8A] text-white'
                    : 'text-[#0F2744] hover:bg-[#F3F8FB]'
                }`}
              >
                <span className="flex items-center gap-2.5 truncate">
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </span>
                {typeof item.badge === 'number' && item.badge > 0 && (
                  <span
                    className={`font-editorial text-[11px] tabular-nums px-1.5 py-0.5 rounded ${
                      active ? 'bg-white/20 text-white' : 'bg-[#E6F3F9] text-[#1D6D8A]'
                    }`}
                  >
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </aside>

        {/* Mobile / Tablet Compact Module Strip */}
        <div className="lg:hidden w-full overflow-x-auto pb-1">
          <div className="inline-flex gap-1.5 p-1 bg-white border border-[#CBE5F2] rounded-xl">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = section === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setSection(item.id)}
                  className={`px-3 py-2 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    active ? 'bg-[#1D6D8A] text-white' : 'text-slate-600 hover:bg-[#F3F8FB]'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{item.label}</span>
                  {typeof item.badge === 'number' && item.badge > 0 && (
                    <span className="font-editorial tabular-nums opacity-85">({item.badge})</span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Workspace Content */}
        <div className="flex-1 min-w-0 w-full space-y-5">
          {errorMsg && (
            <div className="p-3.5 rounded-xl border border-red-200 bg-red-50 flex items-start justify-between gap-3 text-xs text-red-800">
              <div className="flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{errorMsg}</span>
              </div>
              <button type="button" onClick={() => setErrorMsg('')} className="text-red-600 hover:text-red-900">
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {feedback && (
            <div className="p-3.5 rounded-xl border border-emerald-200 bg-emerald-50 flex items-start justify-between gap-3 text-xs text-emerald-900">
              <div className="flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{feedback}</span>
              </div>
              <button type="button" onClick={() => setFeedback('')} className="text-emerald-700 hover:text-emerald-950">
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {/* ================================================================
              1. VISÃO GERAL (EXECUTIVE OVERVIEW)
             ================================================================ */}
          {section === 'overview' && (
            <div className="space-y-5">
              {!isSeeded && (
                <div className="p-5 rounded-xl border border-amber-300 bg-amber-50 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div>
                    <p className="font-editorial text-sm font-bold text-amber-950">
                      {isPt
                        ? 'Catálogo VIP ainda não inicializado'
                        : 'VIP Catalog not initialized yet'}
                    </p>
                    <p className="text-xs text-amber-900 mt-1">
                      {isPt
                        ? 'Inicialize os 7 planos oficiais (VIP Especial limitado a 30 unidades e VIP 1 a VIP 6).'
                        : 'Seed the 7 official VIP plans including 30-unit VIP Especial.'}
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={busyId === 'seed'}
                    onClick={() =>
                      void runAction('seed', adminSeedCatalog, 'Catálogo VIP inicializado com sucesso.')
                    }
                    className="min-h-[40px] px-4 py-2 text-xs font-semibold text-white bg-[#103D6E] hover:bg-[#0B2A4D] rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {busyId === 'seed' ? 'A inicializar...' : 'Inicializar Catálogo VIP'}
                  </button>
                </div>
              )}

              {/* Primary 4-column KPI Strip */}
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 border border-[#CBE5F2] rounded-xl divide-y sm:divide-y-0 sm:divide-x divide-[#CBE5F2] bg-white">
                <div className="p-5">
                  <p className="text-xs font-medium text-slate-500">
                    {isPt ? 'Depósitos Confirmados' : 'Confirmed Deposits'}
                  </p>
                  <p className="mt-1.5 text-xl font-bold font-editorial text-[#0F2744] tabular-nums">
                    {formatMT(totalConfirmedDeposits)}
                  </p>
                </div>
                <div className="p-5">
                  <p className="text-xs font-medium text-slate-500">
                    {isPt ? 'Levantamentos Pagos' : 'Paid Withdrawals'}
                  </p>
                  <p className="mt-1.5 text-xl font-bold font-editorial text-[#0F2744] tabular-nums">
                    {formatMT(totalPaidWithdrawals)}
                  </p>
                </div>
                <div className="p-5">
                  <p className="text-xs font-medium text-slate-500">
                    {isPt ? 'Resultado Líquido Empresa' : 'Corporate Net Result'}
                  </p>
                  <p
                    className={`mt-1.5 text-xl font-bold font-editorial tabular-nums ${
                      netCorporateResult >= 0 ? 'text-[#15803D]' : 'text-red-700'
                    }`}
                  >
                    {formatMT(netCorporateResult)}
                  </p>
                </div>
                <div className="p-5">
                  <p className="text-xs font-medium text-slate-500">
                    {isPt ? 'Saldos dos Utilizadores' : 'User Wallet Balances'}
                  </p>
                  <p className="mt-1.5 text-xl font-bold font-editorial text-[#0F2744] tabular-nums">
                    {formatMT(totalUserAvailable)}
                  </p>
                </div>
              </div>

              {/* Secondary 4-column KPI Strip */}
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 border border-[#CBE5F2] rounded-xl divide-y sm:divide-y-0 sm:divide-x divide-[#CBE5F2] bg-white">
                <div className="p-5">
                  <p className="text-xs font-medium text-slate-500">
                    {isPt ? 'Retido em Levantamentos' : 'Pending Payout Holds'}
                  </p>
                  <p className="mt-1.5 text-lg font-bold font-editorial text-amber-700 tabular-nums">
                    {formatMT(totalUserPendingHold)}
                  </p>
                </div>
                <div className="p-5">
                  <p className="text-xs font-medium text-slate-500">
                    {isPt ? 'Receitas Distribuídas' : 'Distributed Revenue'}
                  </p>
                  <p className="mt-1.5 text-lg font-bold font-editorial text-[#1D6D8A] tabular-nums">
                    {formatMT(totalDistributedRevenue)}
                  </p>
                </div>
                <div className="p-5">
                  <p className="text-xs font-medium text-slate-500">
                    {isPt ? 'Stock VIP Especial' : 'VIP Especial Stock'}
                  </p>
                  <p className="mt-1.5 text-lg font-bold font-editorial text-[#0F2744] tabular-nums">
                    {vipEspecial ? `${vipEspecial.availableUnits} / ${vipEspecial.totalUnits}` : '30 / 30'}
                  </p>
                </div>
                <div className="p-5">
                  <p className="text-xs font-medium text-slate-500">
                    {isPt ? 'Contas Ativas / Equipa' : 'Active Accounts / Team'}
                  </p>
                  <p className="mt-1.5 text-lg font-bold font-editorial text-[#0F2744] tabular-nums">
                    {users.filter((u) => u.accountStatus === 'active').length} · {teamMembers.length} {isPt ? 'convidados' : 'invites'}
                  </p>
                </div>
              </div>

              {/* Real Cashflow Chart + Pending Operations Queue */}
              <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
                <div className="xl:col-span-7 bg-white border border-[#CBE5F2] rounded-xl p-5 space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <h2 className="font-editorial text-base font-bold text-[#0F2744]">
                        {isPt ? 'Comparativo Real de Fluxo Financeiro' : 'Verified Cashflow Breakdown'}
                      </h2>
                      <p className="text-xs text-slate-500">
                        {isPt
                          ? 'Valores reais consolidados da plataforma (MZN)'
                          : 'Consolidated platform ledger figures (MZN)'}
                      </p>
                    </div>
                    <span className="font-editorial text-xs font-semibold text-[#1D6D8A] tabular-nums">
                      {contracts.length} {isPt ? 'contratos' : 'contracts'}
                    </span>
                  </div>

                  {/* Clean Accessible SVG Bar Chart */}
                  <div className="pt-2">
                    <svg viewBox="0 0 520 190" className="w-full h-48" role="img" aria-label="Comparativo Financeiro">
                      <line x1="20" y1="150" x2="500" y2="150" stroke="#CBE5F2" strokeWidth="1" />
                      {cashflowSeries.map((item, idx) => {
                        const colW = 86;
                        const gap = 14;
                        const x = 24 + idx * (colW + gap);
                        const barHeight = Math.max(4, Math.round((item.value / maxCashflowValue) * 112));
                        const y = 150 - barHeight;
                        return (
                          <g key={item.label}>
                            <rect
                              x={x}
                              y={y}
                              width={colW}
                              height={barHeight}
                              rx={6}
                              fill={item.color}
                            />
                            <text
                              x={x + colW / 2}
                              y={y - 8}
                              textAnchor="middle"
                              fill="#0F2744"
                              fontSize="11"
                              fontWeight="600"
                            >
                              {item.value >= 1000 ? `${(item.value / 1000).toFixed(1)}k` : item.value.toFixed(0)}
                            </text>
                            <text
                              x={x + colW / 2}
                              y={170}
                              textAnchor="middle"
                              fill="#475569"
                              fontSize="11"
                            >
                              {item.label}
                            </text>
                          </g>
                        );
                      })}
                    </svg>
                  </div>
                </div>

                {/* Pending Operations Queue */}
                <div className="xl:col-span-5 bg-white border border-[#CBE5F2] rounded-xl p-5 space-y-4">
                  <h2 className="font-editorial text-base font-bold text-[#0F2744]">
                    {isPt ? 'Fila de Aprovação e Operações' : 'Operations Queue'}
                  </h2>

                  <div className="divide-y divide-slate-100 text-xs">
                    <div className="py-3 flex items-center justify-between gap-3">
                      <div>
                        <p className="font-semibold text-[#0F2744]">
                          {isPt ? 'Depósitos a validar' : 'Deposits pending verification'}
                        </p>
                        <p className="text-slate-500">
                          {isPt ? 'Conferência de ID SMS M-PESA / Movitel' : 'Verify SMS reference IDs'}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setDepFilter('pending');
                          setSection('deposits');
                        }}
                        className="px-3 py-1.5 font-editorial font-semibold text-white bg-[#1D6D8A] hover:bg-[#16576F] rounded-lg tabular-nums whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        {pendingDepositsCount} {isPt ? 'abrir' : 'review'}
                      </button>
                    </div>

                    <div className="py-3 flex items-center justify-between gap-3">
                      <div>
                        <p className="font-semibold text-[#0F2744]">
                          {isPt ? 'Levantamentos pendentes' : 'Withdrawals awaiting payout'}
                        </p>
                        <p className="text-slate-500">
                          {isPt ? 'Aprovação e liquidação de saques' : 'Approve and settle payouts'}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setWdFilter('pending');
                          setSection('withdrawals');
                        }}
                        className="px-3 py-1.5 font-editorial font-semibold text-white bg-[#1D6D8A] hover:bg-[#16576F] rounded-lg tabular-nums whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        {pendingWithdrawalsCount} {isPt ? 'abrir' : 'review'}
                      </button>
                    </div>

                    <div className="py-3 flex items-center justify-between gap-3">
                      <div>
                        <p className="font-semibold text-[#0F2744]">
                          {isPt ? 'Contratos a alocar' : 'Contracts awaiting allocation'}
                        </p>
                        <p className="text-slate-500">
                          {isPt ? 'Associar referência real de aluguer' : 'Assign real lease proof'}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setContractFilter('pending_activation');
                          setSection('contracts');
                        }}
                        className="px-3 py-1.5 font-editorial font-semibold text-white bg-[#103D6E] hover:bg-[#0B2A4D] rounded-lg tabular-nums whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        {pendingContractsCount} {isPt ? 'gerir' : 'manage'}
                      </button>
                    </div>

                    <div className="py-3 flex items-center justify-between gap-3">
                      <div>
                        <p className="font-semibold text-[#0F2744]">
                          {isPt ? 'Pedidos de suporte em aberto' : 'Open support tickets'}
                        </p>
                        <p className="text-slate-500">
                          {isPt ? 'Responder clientes da plataforma' : 'Reply to user inquiries'}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setTicketFilter('open');
                          setSection('support');
                        }}
                        className="px-3 py-1.5 font-editorial font-semibold text-[#0F2744] bg-[#E6F3F9] hover:bg-[#CBE5F2] rounded-lg tabular-nums whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        {openTicketsCount} {isPt ? 'ver' : 'view'}
                      </button>
                    </div>
                  </div>

                  <div className="pt-2 border-t border-slate-100 flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={exportUsersCsv}
                      className="px-3 py-1.5 text-xs font-semibold text-[#0F2744] border border-[#CBE5F2] rounded-lg hover:bg-[#F3F8FB] inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      {isPt ? 'CSV Utilizadores' : 'Users CSV'}
                    </button>
                    <button
                      type="button"
                      onClick={exportDepositsCsv}
                      className="px-3 py-1.5 text-xs font-semibold text-[#0F2744] border border-[#CBE5F2] rounded-lg hover:bg-[#F3F8FB] inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      {isPt ? 'CSV Depósitos' : 'Deposits CSV'}
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* ================================================================
              2. UTILIZADORES (SEARCH, FILTER, ROLE, BALANCE ADJUSTMENT, DETAILS)
             ================================================================ */}
          {section === 'users' && (
            <div className="space-y-4">
              <div className="bg-white border border-[#CBE5F2] rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="relative flex-1 max-w-sm">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={userSearch}
                    onChange={(e) => setUserSearch(e.target.value)}
                    placeholder={isPt ? 'Pesquisar telefone, nome ou código...' : 'Search phone, name or code...'}
                    className="w-full h-10 pl-9 pr-3 text-xs border border-[#CBE5F2] rounded-lg focus:outline-none focus:border-[#1D6D8A]"
                  />
                </div>

                <div className="inline-flex p-1 bg-[#F3F8FB] border border-[#CBE5F2] rounded-lg text-xs">
                  {(
                    [
                      { id: 'all', label: isPt ? 'Todos' : 'All' },
                      { id: 'active', label: isPt ? 'Ativos' : 'Active' },
                      { id: 'suspended', label: isPt ? 'Suspensos' : 'Suspended' },
                      { id: 'admin', label: 'Admins' },
                    ] as const
                  ).map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setUserFilter(f.id)}
                      className={`px-3 py-1.5 rounded-md font-semibold whitespace-nowrap cursor-pointer ${
                        userFilter === f.id ? 'bg-[#1D6D8A] text-white' : 'text-slate-600 hover:text-[#0F2744]'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="bg-white border border-[#CBE5F2] rounded-xl overflow-hidden">
                {filteredUsers.length === 0 ? (
                  <p className="p-8 text-center text-sm text-slate-500">
                    {isPt ? 'Nenhum utilizador encontrado.' : 'No users found.'}
                  </p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="border-b border-[#CBE5F2] bg-[#F3F8FB] text-xs font-semibold text-slate-600">
                          <th className="py-3 px-4">{isPt ? 'Conta' : 'Account'}</th>
                          <th className="py-3 px-4">{isPt ? 'Convite / Patrocinador' : 'Code / Sponsor'}</th>
                          <th className="py-3 px-4">{isPt ? 'Perfil / Estado' : 'Role / Status'}</th>
                          <th className="py-3 px-4 text-right">{isPt ? 'Saldo Disp.' : 'Available'}</th>
                          <th className="py-3 px-4 text-right">{isPt ? 'Depositado' : 'Deposited'}</th>
                          <th className="py-3 px-4 text-right">{isPt ? 'Ações' : 'Actions'}</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 text-xs">
                        {filteredUsers.map((u) => (
                          <tr key={u.uid} className="hover:bg-[#F8FBFD]">
                            <td className="py-3 px-4">
                              <div className="font-semibold text-[#0F2744]">
                                {u.phone || u.email || u.fullName}
                              </div>
                              <div className="text-[11px] text-slate-500">
                                {u.boundAccountType ? `${u.boundAccountType} · ${u.boundAccountNumber}` : u.uid}
                              </div>
                            </td>
                            <td className="py-3 px-4 font-editorial text-xs">
                              <div className="font-semibold text-[#0F2744]">{u.referralCode}</div>
                              <div className="text-[11px] text-slate-500">
                                {u.referredBy ? `Ref: ${u.referredBy}` : '—'}
                              </div>
                            </td>
                            <td className="py-3 px-4 whitespace-nowrap">
                              <span className="font-semibold uppercase text-[#1D6D8A]">{u.role}</span>
                              {' · '}
                              <span
                                className={
                                  u.accountStatus === 'active'
                                    ? 'text-[#15803D] font-semibold'
                                    : 'text-red-600 font-semibold'
                                }
                              >
                                {u.accountStatus === 'active' ? (isPt ? 'Ativo' : 'Active') : isPt ? 'Suspenso' : 'Suspended'}
                              </span>
                            </td>
                            <td className="py-3 px-4 text-right font-editorial tabular-nums font-bold">
                              {formatMT(u.availableBalance)}
                            </td>
                            <td className="py-3 px-4 text-right font-editorial tabular-nums">
                              {formatMT(u.totalDeposited)}
                            </td>
                            <td className="py-3 px-4 text-right whitespace-nowrap space-x-2">
                              <button
                                type="button"
                                onClick={() => {
                                  setManagedUser(u);
                                  setAdjAmount('');
                                  setAdjReason('');
                                  setAdjDirection('credit');
                                }}
                                className="px-3 py-1.5 text-[11px] font-semibold text-white bg-[#1D6D8A] hover:bg-[#16576F] rounded-lg cursor-pointer"
                              >
                                {isPt ? 'Gerir / Saldo' : 'Manage'}
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ================================================================
              3. DEPÓSITOS
             ================================================================ */}
          {section === 'deposits' && (
            <div className="space-y-4">
              <div className="bg-white border border-[#CBE5F2] rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="relative flex-1 max-w-sm">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={depSearch}
                    onChange={(e) => setDepSearch(e.target.value)}
                    placeholder={isPt ? 'Pesquisar ID SMS, utilizador ou ref...' : 'Search SMS ID or user...'}
                    className="w-full h-10 pl-9 pr-3 text-xs border border-[#CBE5F2] rounded-lg focus:outline-none focus:border-[#1D6D8A]"
                  />
                </div>

                <div className="inline-flex p-1 bg-[#F3F8FB] border border-[#CBE5F2] rounded-lg text-xs">
                  {(
                    [
                      { id: 'pending', label: isPt ? 'Pendentes' : 'Pending' },
                      { id: 'confirmed', label: isPt ? 'Confirmados' : 'Confirmed' },
                      { id: 'rejected', label: isPt ? 'Rejeitados' : 'Rejected' },
                      { id: 'all', label: isPt ? 'Todos' : 'All' },
                    ] as const
                  ).map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setDepFilter(f.id)}
                      className={`px-3 py-1.5 rounded-md font-semibold whitespace-nowrap cursor-pointer ${
                        depFilter === f.id ? 'bg-[#1D6D8A] text-white' : 'text-slate-600 hover:text-[#0F2744]'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="bg-white border border-[#CBE5F2] rounded-xl overflow-hidden">
                {filteredDeposits.length === 0 ? (
                  <p className="p-8 text-center text-sm text-slate-500">
                    {isPt ? 'Sem depósitos nesta categoria.' : 'No deposits in this category.'}
                  </p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="border-b border-[#CBE5F2] bg-[#F3F8FB] text-xs font-semibold text-slate-600">
                          <th className="py-3 px-4">{isPt ? 'Utilizador / ID SMS' : 'User / SMS Ref'}</th>
                          <th className="py-3 px-4">{isPt ? 'Detalhes & Data' : 'Proof & Date'}</th>
                          <th className="py-3 px-4 text-right">{isPt ? 'Valor' : 'Amount'}</th>
                          <th className="py-3 px-4">{isPt ? 'Nota / Estado' : 'Note / Status'}</th>
                          <th className="py-3 px-4 text-right">{isPt ? 'Validação' : 'Validation'}</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 text-xs">
                        {filteredDeposits.map((d) => (
                          <tr key={d.id} className="hover:bg-[#F8FBFD]">
                            <td className="py-3 px-4">
                              <div className="font-semibold text-[#0F2744]">{d.userEmail}</div>
                              <div className="font-editorial text-[11px] text-[#1D6D8A] font-semibold">
                                {d.paymentMethod.toUpperCase()} · {d.transactionReference}
                              </div>
                            </td>
                            <td className="py-3 px-4 text-slate-600 max-w-xs break-words">
                              <div>{d.proofReference || '—'}</div>
                              <div className="text-[11px] text-slate-400 tabular-nums mt-0.5">
                                {formatDateTime(d.createdAt)}
                              </div>
                            </td>
                            <td className="py-3 px-4 text-right font-editorial font-bold tabular-nums">
                              {formatMT(d.amount)}
                            </td>
                            <td className="py-3 px-4">
                              {d.status === 'pending' ? (
                                <input
                                  type="text"
                                  value={depNotes[d.id] ?? ''}
                                  onChange={(e) =>
                                    setDepNotes((prev) => ({ ...prev, [d.id]: e.target.value }))
                                  }
                                  placeholder={isPt ? 'Observação opcional...' : 'Optional note...'}
                                  className="w-44 h-8 px-2 text-xs border border-[#CBE5F2] rounded-md"
                                />
                              ) : (
                                <div>
                                  <span
                                    className={`font-semibold uppercase ${
                                      d.status === 'confirmed' ? 'text-[#15803D]' : 'text-red-600'
                                    }`}
                                  >
                                    {d.status === 'confirmed' ? 'Confirmado' : 'Rejeitado'}
                                  </span>
                                  {d.reviewNote && (
                                    <p className="text-[11px] text-slate-500 mt-0.5">{d.reviewNote}</p>
                                  )}
                                </div>
                              )}
                            </td>
                            <td className="py-3 px-4 text-right space-x-2 whitespace-nowrap">
                              {d.status === 'pending' && (
                                <>
                                  <button
                                    type="button"
                                    disabled={busyId === d.id}
                                    onClick={() =>
                                      void runAction(
                                        d.id,
                                        () =>
                                          adminConfirmDeposit(
                                            d,
                                            depNotes[d.id] || 'Validado após conferência.'
                                          ),
                                        `Depósito ${d.id} confirmado e creditado.`
                                      )
                                    }
                                    className="px-3 py-1.5 bg-[#15803D] hover:bg-[#166534] text-white rounded-lg text-[11px] font-semibold cursor-pointer"
                                  >
                                    Confirmar
                                  </button>
                                  <button
                                    type="button"
                                    disabled={busyId === d.id}
                                    onClick={() =>
                                      void runAction(
                                        d.id,
                                        () =>
                                          adminRejectDeposit(
                                            d,
                                            depNotes[d.id] || 'Referência não localizada.'
                                          ),
                                        `Depósito ${d.id} rejeitado.`
                                      )
                                    }
                                    className="px-3 py-1.5 border border-red-300 text-red-700 hover:bg-red-50 rounded-lg text-[11px] font-semibold cursor-pointer"
                                  >
                                    Rejeitar
                                  </button>
                                </>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ================================================================
              4. LEVANTAMENTOS
             ================================================================ */}
          {section === 'withdrawals' && (
            <div className="space-y-4">
              <div className="bg-white border border-[#CBE5F2] rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="relative flex-1 max-w-sm">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={wdSearch}
                    onChange={(e) => setWdSearch(e.target.value)}
                    placeholder={isPt ? 'Pesquisar conta destino ou referência...' : 'Search account or ref...'}
                    className="w-full h-10 pl-9 pr-3 text-xs border border-[#CBE5F2] rounded-lg focus:outline-none focus:border-[#1D6D8A]"
                  />
                </div>

                <div className="inline-flex p-1 bg-[#F3F8FB] border border-[#CBE5F2] rounded-lg text-xs overflow-x-auto">
                  {(
                    [
                      { id: 'pending', label: isPt ? 'Pendentes' : 'Pending' },
                      { id: 'approved', label: isPt ? 'Aprovados' : 'Approved' },
                      { id: 'paid', label: isPt ? 'Pagos' : 'Paid' },
                      { id: 'rejected', label: isPt ? 'Rejeitados' : 'Rejected' },
                      { id: 'all', label: isPt ? 'Todos' : 'All' },
                    ] as const
                  ).map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setWdFilter(f.id)}
                      className={`px-3 py-1.5 rounded-md font-semibold whitespace-nowrap cursor-pointer ${
                        wdFilter === f.id ? 'bg-[#1D6D8A] text-white' : 'text-slate-600 hover:text-[#0F2744]'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="bg-white border border-[#CBE5F2] rounded-xl overflow-hidden">
                {filteredWithdrawals.length === 0 ? (
                  <p className="p-8 text-center text-sm text-slate-500">
                    {isPt ? 'Sem levantamentos nesta categoria.' : 'No withdrawals in this category.'}
                  </p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="border-b border-[#CBE5F2] bg-[#F3F8FB] text-xs font-semibold text-slate-600">
                          <th className="py-3 px-4">{isPt ? 'Utilizador / Ref' : 'User / Ref'}</th>
                          <th className="py-3 px-4">{isPt ? 'Destino' : 'Destination'}</th>
                          <th className="py-3 px-4 text-right">{isPt ? 'Bruto / Líquido' : 'Gross / Net'}</th>
                          <th className="py-3 px-4">{isPt ? 'Nota / Estado' : 'Note / Status'}</th>
                          <th className="py-3 px-4 text-right">{isPt ? 'Processamento' : 'Processing'}</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 text-xs">
                        {filteredWithdrawals.map((w) => (
                          <tr key={w.id} className="hover:bg-[#F8FBFD]">
                            <td className="py-3 px-4">
                              <div className="font-semibold text-[#0F2744]">{w.userEmail}</div>
                              <div className="font-editorial text-[11px] text-slate-500">
                                {w.operationReference} · {w.payoutMethod.toUpperCase()} · {formatDateTime(w.createdAt)}
                              </div>
                            </td>
                            <td className="py-3 px-4 font-editorial font-semibold tabular-nums">
                              {w.destinationAccount}
                            </td>
                            <td className="py-3 px-4 text-right font-editorial tabular-nums">
                              <div className="font-bold text-[#0F2744]">{formatMT(w.amount)}</div>
                              {typeof w.netPayoutAmount === 'number' && w.feeAmount ? (
                                <div className="text-[11px] text-[#15803D]">
                                  Líq: {formatMT(w.netPayoutAmount)}
                                </div>
                              ) : null}
                            </td>
                            <td className="py-3 px-4">
                              {w.status === 'pending' || w.status === 'approved' ? (
                                <div className="space-y-1">
                                  <span className="text-[11px] font-semibold uppercase text-amber-700">
                                    {w.status}
                                  </span>
                                  <input
                                    type="text"
                                    value={wdNotes[w.id] ?? ''}
                                    onChange={(e) =>
                                      setWdNotes((prev) => ({ ...prev, [w.id]: e.target.value }))
                                    }
                                    placeholder={isPt ? 'Nota / comprovativo...' : 'Note...'}
                                    className="block w-40 h-8 px-2 text-xs border border-[#CBE5F2] rounded-md"
                                  />
                                </div>
                              ) : (
                                <div>
                                  <span
                                    className={`font-semibold uppercase ${
                                      w.status === 'paid' ? 'text-[#15803D]' : 'text-red-600'
                                    }`}
                                  >
                                    {w.status === 'paid' ? 'Pago' : 'Rejeitado'}
                                  </span>
                                  {w.reviewNote && (
                                    <p className="text-[11px] text-slate-500 mt-0.5">{w.reviewNote}</p>
                                  )}
                                </div>
                              )}
                            </td>
                            <td className="py-3 px-4 text-right space-x-1.5 whitespace-nowrap">
                              {w.status === 'pending' && (
                                <button
                                  type="button"
                                  disabled={busyId === w.id}
                                  onClick={() =>
                                    void runAction(
                                      w.id,
                                      () =>
                                        adminProcessWithdrawal(
                                          w,
                                          'approved',
                                          wdNotes[w.id] || 'Aprovado para liquidação.'
                                        ),
                                      'Levantamento aprovado.'
                                    )
                                  }
                                  className="px-2.5 py-1.5 bg-[#1D6D8A] hover:bg-[#16576F] text-white rounded-lg text-[11px] font-semibold cursor-pointer"
                                >
                                  Aprovar
                                </button>
                              )}
                              {(w.status === 'pending' || w.status === 'approved') && (
                                <>
                                  <button
                                    type="button"
                                    disabled={busyId === w.id}
                                    onClick={() =>
                                      void runAction(
                                        w.id,
                                        () =>
                                          adminProcessWithdrawal(
                                            w,
                                            'paid',
                                            wdNotes[w.id] || 'Transferência liquidada.'
                                          ),
                                        'Levantamento marcado como pago.'
                                      )
                                    }
                                    className="px-2.5 py-1.5 bg-[#15803D] hover:bg-[#166534] text-white rounded-lg text-[11px] font-semibold cursor-pointer"
                                  >
                                    Marcar Pago
                                  </button>
                                  <button
                                    type="button"
                                    disabled={busyId === w.id}
                                    onClick={() =>
                                      void runAction(
                                        w.id,
                                        () =>
                                          adminProcessWithdrawal(
                                            w,
                                            'rejected',
                                            wdNotes[w.id] || 'Devolvido ao saldo.'
                                          ),
                                        'Levantamento rejeitado e valor restituído.'
                                      )
                                    }
                                    className="px-2.5 py-1.5 border border-red-300 text-red-700 hover:bg-red-50 rounded-lg text-[11px] font-semibold cursor-pointer"
                                  >
                                    Rejeitar
                                  </button>
                                </>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ================================================================
              5. CATÁLOGO VIP
             ================================================================ */}
          {section === 'products' && (
            <div className="space-y-4">
              {!isSeeded && (
                <button
                  type="button"
                  onClick={() =>
                    void runAction('seed', adminSeedCatalog, 'Catálogo VIP inicializado com sucesso.')
                  }
                  className="px-4 py-2 text-xs font-semibold text-white bg-[#103D6E] rounded-lg cursor-pointer"
                >
                  Inicializar Catálogo VIP (7 Produtos)
                </button>
              )}

              <div className="bg-white border border-[#CBE5F2] rounded-xl overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-[#CBE5F2] bg-[#F3F8FB] text-xs font-semibold text-slate-600">
                        <th className="py-3 px-4">Código / Nome</th>
                        <th className="py-3 px-4">Preço (MT)</th>
                        <th className="py-3 px-4">Receita Diária (MT)</th>
                        <th className="py-3 px-4">Dias</th>
                        <th className="py-3 px-4">Stock Disp. / Total</th>
                        <th className="py-3 px-4">Ativo</th>
                        <th className="py-3 px-4 text-right">Guardar</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-xs">
                      {products.map((p) => {
                        const draft = productDrafts[p.id];
                        if (!draft) return null;
                        return (
                          <tr key={p.id} className="hover:bg-[#F8FBFD]">
                            <td className="py-3 px-4 space-y-1">
                              <div className="font-bold text-[#0F2744]">
                                {p.code}
                                {p.isLimited ? ' · Limite 30' : ''}
                              </div>
                              <input
                                type="text"
                                value={draft.name}
                                onChange={(e) =>
                                  setProductDrafts((prev) => ({
                                    ...prev,
                                    [p.id]: { ...draft, name: e.target.value },
                                  }))
                                }
                                className="w-48 h-8 px-2 text-xs border border-[#CBE5F2] rounded"
                              />
                            </td>
                            <td className="py-3 px-4">
                              <input
                                type="number"
                                value={draft.price}
                                onChange={(e) =>
                                  setProductDrafts((prev) => ({
                                    ...prev,
                                    [p.id]: { ...draft, price: Number(e.target.value) },
                                  }))
                                }
                                className="w-24 h-8 px-2 font-editorial border border-[#CBE5F2] rounded tabular-nums"
                              />
                            </td>
                            <td className="py-3 px-4">
                              <input
                                type="number"
                                value={draft.projectedDailyRevenue}
                                onChange={(e) =>
                                  setProductDrafts((prev) => ({
                                    ...prev,
                                    [p.id]: {
                                      ...draft,
                                      projectedDailyRevenue: Number(e.target.value),
                                    },
                                  }))
                                }
                                className="w-24 h-8 px-2 font-editorial border border-[#CBE5F2] rounded tabular-nums"
                              />
                            </td>
                            <td className="py-3 px-4">
                              <input
                                type="number"
                                value={draft.durationDays}
                                onChange={(e) =>
                                  setProductDrafts((prev) => ({
                                    ...prev,
                                    [p.id]: { ...draft, durationDays: Number(e.target.value) },
                                  }))
                                }
                                className="w-16 h-8 px-2 font-editorial border border-[#CBE5F2] rounded tabular-nums"
                              />
                            </td>
                            <td className="py-3 px-4">
                              <div className="flex items-center gap-1">
                                <input
                                  type="number"
                                  value={draft.availableUnits}
                                  onChange={(e) =>
                                    setProductDrafts((prev) => ({
                                      ...prev,
                                      [p.id]: { ...draft, availableUnits: Number(e.target.value) },
                                    }))
                                  }
                                  className="w-16 h-8 px-2 font-editorial border border-[#CBE5F2] rounded tabular-nums"
                                />
                                <span>/</span>
                                <input
                                  type="number"
                                  value={draft.totalUnits}
                                  onChange={(e) =>
                                    setProductDrafts((prev) => ({
                                      ...prev,
                                      [p.id]: { ...draft, totalUnits: Number(e.target.value) },
                                    }))
                                  }
                                  className="w-16 h-8 px-2 font-editorial border border-[#CBE5F2] rounded tabular-nums"
                                />
                              </div>
                            </td>
                            <td className="py-3 px-4">
                              <input
                                type="checkbox"
                                checked={draft.active}
                                onChange={(e) =>
                                  setProductDrafts((prev) => ({
                                    ...prev,
                                    [p.id]: { ...draft, active: e.target.checked },
                                  }))
                                }
                                className="w-4 h-4 accent-[#1D6D8A]"
                              />
                            </td>
                            <td className="py-3 px-4 text-right">
                              <button
                                type="button"
                                disabled={!isSeeded || busyId === p.id}
                                onClick={() =>
                                  void runAction(
                                    p.id,
                                    () => adminUpdateProduct(p.id, draft),
                                    `${p.code} atualizado.`
                                  )
                                }
                                className="px-3 py-1.5 text-[11px] font-semibold text-white bg-[#1D6D8A] hover:bg-[#16576F] rounded-lg disabled:opacity-50 cursor-pointer"
                              >
                                Guardar
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* ================================================================
              6. CONTRATOS & DISTRIBUIÇÃO EM LOTE
             ================================================================ */}
          {section === 'contracts' && (
            <div className="space-y-4">
              {/* Batch Revenue Distribution Bar */}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void runAction(
                    'batch-distribute',
                    async () => {
                      const res = await adminBatchDistributeRevenue({
                        leaseReference: batchLeaseRef,
                        contractIds: selectedContractIds.length > 0 ? selectedContractIds : undefined,
                        mode: batchMode,
                        fixedAmount: batchMode === 'fixed_amount' ? Number(batchFixedAmount) : undefined,
                      });
                      setSelectedContractIds([]);
                      setBatchLeaseRef('');
                      setBatchFixedAmount('');
                      setFeedback(
                        `Distribuição aplicada a ${res.count} contratos (${formatMT(res.totalCredited)}).`
                      );
                    },
                    'Distribuição em lote concluída.'
                  );
                }}
                className="bg-white border border-[#CBE5F2] rounded-xl p-5 space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="font-editorial text-sm font-bold text-[#0F2744]">
                      {isPt
                        ? 'Distribuição em Lote de Receita Real de Aluguer'
                        : 'Batch Real Lease Revenue Distribution'}
                    </h2>
                    <p className="text-xs text-slate-500">
                      {selectedContractIds.length > 0
                        ? `${selectedContractIds.length} contratos selecionados`
                        : isPt
                        ? 'Aplica a todos os contratos ativos caso nenhum seja marcado abaixo.'
                        : 'Applies to all active contracts if none checked below.'}
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                  <input
                    type="text"
                    required
                    value={batchLeaseRef}
                    onChange={(e) => setBatchLeaseRef(e.target.value)}
                    placeholder="Ref. Contrato Real (ex: LEASE-2026-01)"
                    className="h-10 px-3 text-xs border border-[#CBE5F2] rounded-lg"
                  />
                  <select
                    value={batchMode}
                    onChange={(e) =>
                      setBatchMode(e.target.value as 'projected_daily' | 'fixed_amount')
                    }
                    className="h-10 px-3 text-xs border border-[#CBE5F2] rounded-lg bg-white"
                  >
                    <option value="projected_daily">
                      {isPt ? 'Usar renda diária do plano VIP' : 'Use plan projected daily'}
                    </option>
                    <option value="fixed_amount">
                      {isPt ? 'Valor fixo por contrato (MT)' : 'Fixed amount per contract'}
                    </option>
                  </select>
                  <input
                    type="number"
                    min="0.01"
                    step="0.01"
                    disabled={batchMode !== 'fixed_amount'}
                    required={batchMode === 'fixed_amount'}
                    value={batchFixedAmount}
                    onChange={(e) => setBatchFixedAmount(e.target.value)}
                    placeholder={batchMode === 'fixed_amount' ? 'Valor fixo (MT)' : 'Automático por VIP'}
                    className="h-10 px-3 text-xs border border-[#CBE5F2] rounded-lg disabled:bg-slate-50"
                  />
                  <button
                    type="submit"
                    disabled={busyId === 'batch-distribute' || contracts.length === 0}
                    className="h-10 px-4 text-xs font-semibold text-white bg-[#15803D] hover:bg-[#166534] rounded-lg disabled:opacity-50 cursor-pointer"
                  >
                    {busyId === 'batch-distribute'
                      ? 'A distribuir...'
                      : isPt
                      ? 'Distribuir Receita Real'
                      : 'Distribute Revenue'}
                  </button>
                </div>
              </form>

              {/* Filter Bar */}
              <div className="bg-white border border-[#CBE5F2] rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="relative flex-1 max-w-sm">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={contractSearch}
                    onChange={(e) => setContractSearch(e.target.value)}
                    placeholder={isPt ? 'Pesquisar contrato, cliente ou ref...' : 'Search contract or user...'}
                    className="w-full h-10 pl-9 pr-3 text-xs border border-[#CBE5F2] rounded-lg focus:outline-none focus:border-[#1D6D8A]"
                  />
                </div>

                <div className="inline-flex p-1 bg-[#F3F8FB] border border-[#CBE5F2] rounded-lg text-xs overflow-x-auto">
                  {(
                    [
                      { id: 'all', label: isPt ? 'Todos' : 'All' },
                      { id: 'pending_activation', label: isPt ? 'A aguardar' : 'Pending' },
                      { id: 'active', label: isPt ? 'Ativos' : 'Active' },
                      { id: 'completed', label: isPt ? 'Concluídos' : 'Completed' },
                      { id: 'cancelled', label: isPt ? 'Cancelados' : 'Cancelled' },
                    ] as const
                  ).map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setContractFilter(f.id)}
                      className={`px-3 py-1.5 rounded-md font-semibold whitespace-nowrap cursor-pointer ${
                        contractFilter === f.id
                          ? 'bg-[#1D6D8A] text-white'
                          : 'text-slate-600 hover:text-[#0F2744]'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Contracts Table */}
              <div className="bg-white border border-[#CBE5F2] rounded-xl overflow-hidden">
                {filteredContracts.length === 0 ? (
                  <p className="p-8 text-center text-sm text-slate-500">
                    {isPt ? 'Sem contratos nesta vista.' : 'No contracts match the filter.'}
                  </p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="border-b border-[#CBE5F2] bg-[#F3F8FB] text-xs font-semibold text-slate-600">
                          <th className="py-3 px-4 w-8"></th>
                          <th className="py-3 px-4">Contrato / Participante</th>
                          <th className="py-3 px-4">Ref. Aluguer Real</th>
                          <th className="py-3 px-4">Estado</th>
                          <th className="py-3 px-4">Creditar (MT)</th>
                          <th className="py-3 px-4 text-right">Aplicar</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 text-xs">
                        {filteredContracts.map((c) => {
                          const draft = contractDrafts[c.id];
                          if (!draft) return null;
                          const checked = selectedContractIds.includes(c.id);
                          return (
                            <tr key={c.id} className="hover:bg-[#F8FBFD]">
                              <td className="py-3 px-4">
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  onChange={(e) =>
                                    setSelectedContractIds((prev) =>
                                      e.target.checked
                                        ? [...prev, c.id]
                                        : prev.filter((id) => id !== c.id)
                                    )
                                  }
                                  className="w-4 h-4 accent-[#1D6D8A]"
                                />
                              </td>
                              <td className="py-3 px-4">
                                <div className="font-semibold text-[#0F2744]">
                                  {c.productCode} · {c.userEmail}
                                </div>
                                <div className="font-editorial text-[11px] text-slate-500 tabular-nums">
                                  {c.id} · Pago: {formatMT(c.realizedRevenue)} · Diária:{' '}
                                  {formatMT(c.projectedDailyRevenue)}
                                </div>
                              </td>
                              <td className="py-3 px-4">
                                <input
                                  type="text"
                                  value={draft.leaseReference}
                                  onChange={(e) =>
                                    setContractDrafts((prev) => ({
                                      ...prev,
                                      [c.id]: { ...draft, leaseReference: e.target.value },
                                    }))
                                  }
                                  placeholder="LEASE-FAB-2026-01"
                                  className="w-40 h-8 px-2 font-editorial border border-[#CBE5F2] rounded"
                                />
                              </td>
                              <td className="py-3 px-4">
                                <select
                                  value={draft.status}
                                  onChange={(e) =>
                                    setContractDrafts((prev) => ({
                                      ...prev,
                                      [c.id]: { ...draft, status: e.target.value as ContractStatus },
                                    }))
                                  }
                                  className="h-8 px-2 border border-[#CBE5F2] rounded bg-white"
                                >
                                  <option value="pending_activation">A aguardar</option>
                                  <option value="active">Ativo</option>
                                  <option value="completed">Concluído</option>
                                  <option value="cancelled">Cancelado</option>
                                </select>
                              </td>
                              <td className="py-3 px-4">
                                <input
                                  type="number"
                                  min="0"
                                  step="0.01"
                                  value={draft.creditAmount}
                                  onChange={(e) =>
                                    setContractDrafts((prev) => ({
                                      ...prev,
                                      [c.id]: { ...draft, creditAmount: e.target.value },
                                    }))
                                  }
                                  className="w-24 h-8 px-2 font-editorial border border-[#CBE5F2] rounded tabular-nums"
                                />
                              </td>
                              <td className="py-3 px-4 text-right">
                                <button
                                  type="button"
                                  disabled={busyId === c.id}
                                  onClick={() =>
                                    void runAction(
                                      c.id,
                                      () =>
                                        adminUpdateContractAndCreditRevenue({
                                          contract: c,
                                          status: draft.status,
                                          leaseReference: draft.leaseReference,
                                          creditAmount: Number(draft.creditAmount || 0),
                                        }),
                                      `Contrato ${c.id} atualizado.`
                                    )
                                  }
                                  className="px-3 py-1.5 text-[11px] font-semibold text-white bg-[#1D6D8A] hover:bg-[#16576F] rounded-lg cursor-pointer"
                                >
                                  Guardar
                                </button>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ================================================================
              7. FINANÇAS DA EMPRESA (RECEITAS & DESPESAS)
             ================================================================ */}
          {section === 'ledger' && (
            <div className="space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-3 border border-[#CBE5F2] rounded-xl divide-y sm:divide-y-0 sm:divide-x divide-[#CBE5F2] bg-white">
                <div className="p-4">
                  <p className="text-xs text-slate-500">{isPt ? 'Total Receitas Industriais' : 'Total Revenues'}</p>
                  <p className="mt-1 font-editorial text-lg font-bold text-[#15803D] tabular-nums">
                    {formatMT(companyRevenue)}
                  </p>
                </div>
                <div className="p-4">
                  <p className="text-xs text-slate-500">{isPt ? 'Total Despesas Operacionais' : 'Total Expenses'}</p>
                  <p className="mt-1 font-editorial text-lg font-bold text-red-700 tabular-nums">
                    {formatMT(companyExpenses)}
                  </p>
                </div>
                <div className="p-4">
                  <p className="text-xs text-slate-500">{isPt ? 'Saldo Operacional Líquido' : 'Net Result'}</p>
                  <p
                    className={`mt-1 font-editorial text-lg font-bold tabular-nums ${
                      netCorporateResult >= 0 ? 'text-[#0F2744]' : 'text-red-700'
                    }`}
                  >
                    {formatMT(netCorporateResult)}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void runAction(
                      'company-ledger',
                      () =>
                        adminRecordCompanyLedger({
                          kind: ledgerKind,
                          category: ledgerCategory,
                          amount: Number(ledgerAmount),
                          description: ledgerDesc,
                          leaseReference: ledgerLeaseRef,
                        }),
                      'Movimento corporativo registado.'
                    ).then(() => {
                      setLedgerAmount('');
                      setLedgerDesc('');
                      setLedgerLeaseRef('');
                    });
                  }}
                  className="lg:col-span-4 border border-[#CBE5F2] rounded-xl p-5 bg-white space-y-3 self-start"
                >
                  <h2 className="font-editorial text-sm font-bold text-[#0F2744]">
                    {isPt ? 'Registar Movimento Corporativo' : 'Record Corporate Entry'}
                  </h2>
                  <select
                    value={ledgerKind}
                    onChange={(e) => setLedgerKind(e.target.value as 'revenue' | 'expense')}
                    className="w-full h-10 px-3 text-xs border border-[#CBE5F2] rounded-lg bg-white"
                  >
                    <option value="revenue">{isPt ? 'Receita de Aluguer Real' : 'Leasing Revenue'}</option>
                    <option value="expense">{isPt ? 'Despesa / Manutenção' : 'Expense / Maintenance'}</option>
                  </select>
                  <input
                    type="text"
                    required
                    value={ledgerCategory}
                    onChange={(e) => setLedgerCategory(e.target.value)}
                    placeholder="Categoria"
                    className="w-full h-10 px-3 text-xs border border-[#CBE5F2] rounded-lg"
                  />
                  <input
                    type="number"
                    step="0.01"
                    min="1"
                    required
                    value={ledgerAmount}
                    onChange={(e) => setLedgerAmount(e.target.value)}
                    placeholder="Valor (MT)"
                    className="w-full h-10 px-3 text-xs font-editorial border border-[#CBE5F2] rounded-lg tabular-nums"
                  />
                  <input
                    type="text"
                    value={ledgerLeaseRef}
                    onChange={(e) => setLedgerLeaseRef(e.target.value)}
                    placeholder="Ref. Fatura / Contrato"
                    className="w-full h-10 px-3 text-xs font-editorial border border-[#CBE5F2] rounded-lg"
                  />
                  <textarea
                    rows={3}
                    required
                    value={ledgerDesc}
                    onChange={(e) => setLedgerDesc(e.target.value)}
                    placeholder={isPt ? 'Descrição detalhada...' : 'Description...'}
                    className="w-full p-3 text-xs border border-[#CBE5F2] rounded-lg"
                  />
                  <button
                    type="submit"
                    disabled={busyId === 'company-ledger'}
                    className="w-full min-h-[42px] py-2 text-xs font-semibold text-white bg-[#1D6D8A] hover:bg-[#16576F] rounded-lg cursor-pointer"
                  >
                    {isPt ? 'Registar Movimento' : 'Save Entry'}
                  </button>
                </form>

                <div className="lg:col-span-8 border border-[#CBE5F2] rounded-xl bg-white overflow-hidden">
                  <div className="px-4 py-3 border-b border-[#CBE5F2] flex flex-wrap items-center justify-between gap-2">
                    <h2 className="font-editorial text-sm font-bold text-[#0F2744]">
                      {isPt ? 'Livro-Razão da Empresa' : 'Corporate Ledger'}
                    </h2>
                    <div className="inline-flex p-1 bg-[#F3F8FB] border border-[#CBE5F2] rounded-lg text-xs">
                      {(
                        [
                          { id: 'all', label: isPt ? 'Todos' : 'All' },
                          { id: 'revenue', label: isPt ? 'Receitas' : 'Revenue' },
                          { id: 'expense', label: isPt ? 'Despesas' : 'Expenses' },
                        ] as const
                      ).map((f) => (
                        <button
                          key={f.id}
                          type="button"
                          onClick={() => setLedgerFilter(f.id)}
                          className={`px-2.5 py-1 rounded font-semibold cursor-pointer ${
                            ledgerFilter === f.id ? 'bg-[#1D6D8A] text-white' : 'text-slate-600'
                          }`}
                        >
                          {f.label}
                        </button>
                      ))}
                    </div>
                  </div>
                  {filteredCompanyLedger.length === 0 ? (
                    <p className="p-8 text-center text-sm text-slate-500">
                      {isPt ? 'Sem lançamentos corporativos.' : 'No ledger entries.'}
                    </p>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse">
                        <thead>
                          <tr className="border-b border-[#CBE5F2] bg-[#F3F8FB] text-xs font-semibold text-slate-600">
                            <th className="py-3 px-4">Categoria / Ref</th>
                            <th className="py-3 px-4">Descrição / Data</th>
                            <th className="py-3 px-4 text-right">Valor</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 text-xs">
                          {filteredCompanyLedger.map((entry) => (
                            <tr key={entry.id}>
                              <td className="py-3 px-4">
                                <div className="font-semibold text-[#0F2744]">{entry.category}</div>
                                <div className="text-[11px] font-editorial text-slate-500">
                                  {entry.leaseReference || entry.id}
                                </div>
                              </td>
                              <td className="py-3 px-4 text-slate-600">
                                <div>{entry.description}</div>
                                <div className="text-[11px] text-slate-400 tabular-nums mt-0.5">
                                  {formatDateTime(entry.createdAt)}
                                </div>
                              </td>
                              <td
                                className={`py-3 px-4 text-right font-editorial font-bold tabular-nums whitespace-nowrap ${
                                  entry.kind === 'revenue' ? 'text-[#15803D]' : 'text-red-700'
                                }`}
                              >
                                {entry.kind === 'revenue' ? '+' : '-'}
                                {formatMT(entry.amount)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* ================================================================
              8. SUPORTE & COMUNICADOS
             ================================================================ */}
          {section === 'support' && (
            <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
              {/* Support Tickets List */}
              <div className="xl:col-span-7 bg-white border border-[#CBE5F2] rounded-xl p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="font-editorial text-base font-bold text-[#0F2744]">
                    {isPt ? 'Tickets de Atendimento ao Cliente' : 'Support Tickets'}
                  </h2>
                  <div className="inline-flex p-1 bg-[#F3F8FB] border border-[#CBE5F2] rounded-lg text-xs">
                    {(
                      [
                        { id: 'all', label: isPt ? 'Todos' : 'All' },
                        { id: 'open', label: isPt ? 'Abertos' : 'Open' },
                        { id: 'in_progress', label: isPt ? 'Em Curso' : 'In Progress' },
                        { id: 'resolved', label: isPt ? 'Resolvidos' : 'Resolved' },
                      ] as const
                    ).map((f) => (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => setTicketFilter(f.id)}
                        className={`px-2.5 py-1 rounded font-semibold cursor-pointer ${
                          ticketFilter === f.id ? 'bg-[#1D6D8A] text-white' : 'text-slate-600'
                        }`}
                      >
                        {f.label}
                      </button>
                    ))}
                  </div>
                </div>

                {filteredTickets.length === 0 ? (
                  <p className="py-8 text-center text-sm text-slate-500">
                    {isPt ? 'Sem tickets de suporte nesta categoria.' : 'No tickets found.'}
                  </p>
                ) : (
                  <div className="space-y-3">
                    {filteredTickets.map((tk) => {
                      const draft = ticketReplies[tk.id] || {
                        status: tk.status,
                        reply: tk.adminReply || '',
                      };
                      return (
                        <div
                          key={tk.id}
                          className="border border-[#CBE5F2] rounded-xl p-4 space-y-2.5 bg-[#FAFDFE]"
                        >
                          <div className="flex flex-wrap justify-between gap-2 text-xs">
                            <span className="font-bold text-[#0F2744]">
                              {tk.subject} · {tk.userEmail}
                            </span>
                            <span className="font-editorial text-[11px] text-slate-500 tabular-nums">
                              {tk.category} · {formatDateTime(tk.createdAt)}
                            </span>
                          </div>
                          <p className="text-xs text-slate-700 leading-relaxed">{tk.message}</p>

                          <div className="flex flex-col sm:flex-row gap-2 pt-1">
                            <select
                              value={draft.status}
                              onChange={(e) =>
                                setTicketReplies((prev) => ({
                                  ...prev,
                                  [tk.id]: {
                                    ...draft,
                                    status: e.target.value as SupportTicketStatus,
                                  },
                                }))
                              }
                              className="h-9 px-2.5 text-xs border border-[#CBE5F2] rounded-lg bg-white"
                            >
                              <option value="open">Aberto</option>
                              <option value="in_progress">Em Curso</option>
                              <option value="resolved">Resolvido</option>
                            </select>
                            <input
                              type="text"
                              value={draft.reply}
                              onChange={(e) =>
                                setTicketReplies((prev) => ({
                                  ...prev,
                                  [tk.id]: { ...draft, reply: e.target.value },
                                }))
                              }
                              placeholder={isPt ? 'Escrever resposta oficial...' : 'Official reply...'}
                              className="flex-1 h-9 px-3 text-xs border border-[#CBE5F2] rounded-lg bg-white"
                            />
                            <button
                              type="button"
                              disabled={busyId === tk.id}
                              onClick={() =>
                                void runAction(
                                  tk.id,
                                  () => adminReplySupportTicket(tk, draft.status, draft.reply),
                                  'Resposta ao ticket enviada.'
                                )
                              }
                              className="h-9 px-4 text-xs font-semibold text-white bg-[#1D6D8A] hover:bg-[#16576F] rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
                            >
                              Responder
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Global Broadcast or Direct Notification */}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void runAction(
                    'send-notif',
                    () =>
                      adminSendUserNotification({
                        userId: notifUserId,
                        title: notifTitle,
                        message: notifMessage,
                        category: notifCategory,
                      }),
                    notifUserId === 'ALL'
                      ? 'Comunicado global enviado para todas as contas ativas.'
                      : 'Notificação enviada ao utilizador.'
                  ).then(() => {
                    setNotifTitle('');
                    setNotifMessage('');
                  });
                }}
                className="xl:col-span-5 bg-white border border-[#CBE5F2] rounded-xl p-5 space-y-3 self-start"
              >
                <div className="flex items-center gap-2">
                  <Bell className="w-4 h-4 text-[#1D6D8A]" />
                  <h2 className="font-editorial text-base font-bold text-[#0F2744]">
                    {isPt ? 'Comunicados e Notificações' : 'Broadcast & Direct Notifications'}
                  </h2>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-600">
                    {isPt ? 'Destinatário' : 'Recipient'}
                  </label>
                  <select
                    value={notifUserId}
                    onChange={(e) => setNotifUserId(e.target.value)}
                    className="w-full h-10 px-3 text-xs border border-[#CBE5F2] rounded-lg bg-white"
                  >
                    <option value="ALL">
                      {isPt
                        ? `Todos os utilizadores ativos (${users.filter((u) => u.accountStatus === 'active').length})`
                        : 'All active users'}
                    </option>
                    {users.map((u) => (
                      <option key={u.uid} value={u.uid}>
                        {u.phone || u.email || u.fullName} ({u.referralCode})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-600">
                    {isPt ? 'Categoria' : 'Category'}
                  </label>
                  <select
                    value={notifCategory}
                    onChange={(e) =>
                      setNotifCategory(
                        e.target.value as 'finance' | 'contract' | 'security' | 'system'
                      )
                    }
                    className="w-full h-10 px-3 text-xs border border-[#CBE5F2] rounded-lg bg-white"
                  >
                    <option value="system">Sistema / Comunicado</option>
                    <option value="finance">Financeiro</option>
                    <option value="contract">Contratos</option>
                    <option value="security">Segurança</option>
                  </select>
                </div>

                <input
                  type="text"
                  required
                  value={notifTitle}
                  onChange={(e) => setNotifTitle(e.target.value)}
                  placeholder={isPt ? 'Título da notificação' : 'Notification title'}
                  className="w-full h-10 px-3 text-xs border border-[#CBE5F2] rounded-lg"
                />

                <textarea
                  rows={4}
                  required
                  value={notifMessage}
                  onChange={(e) => setNotifMessage(e.target.value)}
                  placeholder={isPt ? 'Escreva o comunicado para os participantes...' : 'Message...'}
                  className="w-full p-3 text-xs border border-[#CBE5F2] rounded-lg"
                />

                <button
                  type="submit"
                  disabled={busyId === 'send-notif'}
                  className="w-full min-h-[42px] py-2 text-xs font-semibold text-white bg-[#1D6D8A] hover:bg-[#16576F] rounded-lg disabled:opacity-50 cursor-pointer"
                >
                  {notifUserId === 'ALL'
                    ? isPt
                      ? 'Enviar Comunicado Global'
                      : 'Send Global Broadcast'
                    : isPt
                    ? 'Enviar Notificação'
                    : 'Send Notification'}
                </button>
              </form>
            </div>
          )}

          {/* ================================================================
              9. AUDITORIA IMUTÁVEL
             ================================================================ */}
          {section === 'audit' && (
            <div className="space-y-4">
              <div className="bg-white border border-[#CBE5F2] rounded-xl p-4 flex items-center justify-between gap-3">
                <div className="relative flex-1 max-w-sm">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={auditSearch}
                    onChange={(e) => setAuditSearch(e.target.value)}
                    placeholder={isPt ? 'Filtrar por ator, ação ou resumo...' : 'Filter audit logs...'}
                    className="w-full h-10 pl-9 pr-3 text-xs border border-[#CBE5F2] rounded-lg focus:outline-none focus:border-[#1D6D8A]"
                  />
                </div>
                <span className="font-editorial text-xs text-slate-500 tabular-nums">
                  {filteredAuditLogs.length} {isPt ? 'registos' : 'entries'}
                </span>
              </div>

              <div className="bg-white border border-[#CBE5F2] rounded-xl overflow-hidden">
                {filteredAuditLogs.length === 0 ? (
                  <p className="p-8 text-center text-sm text-slate-500">
                    {isPt ? 'Sem registos de auditoria.' : 'No audit logs found.'}
                  </p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="border-b border-[#CBE5F2] bg-[#F3F8FB] text-xs font-semibold text-slate-600">
                          <th className="py-3 px-4">Ator / Ação</th>
                          <th className="py-3 px-4">Resumo</th>
                          <th className="py-3 px-4">Alvo / Assinatura</th>
                          <th className="py-3 px-4 text-right">Data / Hora</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 text-xs">
                        {filteredAuditLogs.map((log) => (
                          <tr key={log.id} className="hover:bg-[#F8FBFD]">
                            <td className="py-3 px-4">
                              <div className="font-semibold text-[#0F2744]">{log.action}</div>
                              <div className="text-[11px] text-slate-500">
                                {log.actorEmail || log.actorUid} · {log.actorRole.toUpperCase()}
                              </div>
                            </td>
                            <td className="py-3 px-4 text-slate-700 max-w-md">{log.summary}</td>
                            <td className="py-3 px-4 font-editorial text-[11px] text-slate-500">
                              <div>
                                {log.targetCollection} / {log.targetId}
                              </div>
                              <div className="truncate max-w-[160px] text-slate-400">
                                {log.serverSignature}
                              </div>
                            </td>
                            <td className="py-3 px-4 text-right font-editorial text-[11px] text-slate-500 tabular-nums whitespace-nowrap">
                              {formatDateTime(log.createdAt)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ================================================================
              10. CONFIGURAÇÕES DA PLATAFORMA & CONTAS DE RECEBIMENTO
             ================================================================ */}
          {section === 'settings' && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void runAction(
                  'save-settings',
                  async () => {
                    const updated = await adminUpdatePlatformSettings(settingsDraft);
                    setSettingsDraft(updated);
                  },
                  'Configurações oficiais da plataforma guardadas e publicadas.'
                );
              }}
              className="bg-white border border-[#CBE5F2] rounded-xl p-5 sm:p-6 space-y-6"
            >
              <div className="border-b border-slate-100 pb-4">
                <h2 className="font-editorial text-base font-bold text-[#0F2744]">
                  {isPt
                    ? 'Contas de Recebimento & Regras Operacionais'
                    : 'Merchant Accounts & Platform Rules'}
                </h2>
                <p className="text-xs text-slate-500 mt-1">
                  {isPt
                    ? 'Todas as alterações refletem imediatamente nos ecrãs de Recarga, Retirada, Aviso Inicial e Atendimento ao Cliente.'
                    : 'All updates apply immediately across Recharge, Withdrawals, Welcome Notice, and Support.'}
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-[#0F2744]">
                    {isPt ? 'Número M-PESA Oficial' : 'Official M-PESA Account'}
                  </label>
                  <input
                    type="text"
                    required
                    value={settingsDraft.mpesaAccount}
                    onChange={(e) =>
                      setSettingsDraft((prev) => ({ ...prev, mpesaAccount: e.target.value }))
                    }
                    className="w-full h-10 px-3 text-sm font-editorial border border-[#CBE5F2] rounded-lg tabular-nums"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-[#0F2744]">
                    {isPt ? 'Titular M-PESA' : 'M-PESA Account Name'}
                  </label>
                  <input
                    type="text"
                    required
                    value={settingsDraft.mpesaAccountName}
                    onChange={(e) =>
                      setSettingsDraft((prev) => ({ ...prev, mpesaAccountName: e.target.value }))
                    }
                    className="w-full h-10 px-3 text-sm border border-[#CBE5F2] rounded-lg"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-[#0F2744]">
                    {isPt ? 'Número Movitel (e-Mola) Oficial' : 'Official Movitel Account'}
                  </label>
                  <input
                    type="text"
                    required
                    value={settingsDraft.emolaAccount}
                    onChange={(e) =>
                      setSettingsDraft((prev) => ({ ...prev, emolaAccount: e.target.value }))
                    }
                    className="w-full h-10 px-3 text-sm font-editorial border border-[#CBE5F2] rounded-lg tabular-nums"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-[#0F2744]">
                    {isPt ? 'Titular Movitel' : 'Movitel Account Name'}
                  </label>
                  <input
                    type="text"
                    required
                    value={settingsDraft.emolaAccountName}
                    onChange={(e) =>
                      setSettingsDraft((prev) => ({ ...prev, emolaAccountName: e.target.value }))
                    }
                    className="w-full h-10 px-3 text-sm border border-[#CBE5F2] rounded-lg"
                  />
                </div>

                <div className="md:col-span-2 space-y-1.5">
                  <label className="text-xs font-semibold text-[#0F2744]">
                    {isPt ? 'IBAN / NIB Bancário Oficial' : 'Official Bank IBAN / NIB'}
                  </label>
                  <input
                    type="text"
                    required
                    value={settingsDraft.bankIban}
                    onChange={(e) =>
                      setSettingsDraft((prev) => ({ ...prev, bankIban: e.target.value }))
                    }
                    className="w-full h-10 px-3 text-sm font-editorial border border-[#CBE5F2] rounded-lg tabular-nums"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-[#0F2744]">
                    {isPt ? 'Depósito Mínimo (MZN)' : 'Minimum Deposit (MZN)'}
                  </label>
                  <input
                    type="number"
                    min="10"
                    step="1"
                    required
                    value={settingsDraft.minDeposit}
                    onChange={(e) =>
                      setSettingsDraft((prev) => ({ ...prev, minDeposit: Number(e.target.value) }))
                    }
                    className="w-full h-10 px-3 text-sm font-editorial border border-[#CBE5F2] rounded-lg tabular-nums"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-[#0F2744]">
                    {isPt ? 'Levantamento Mínimo (MZN)' : 'Minimum Withdrawal (MZN)'}
                  </label>
                  <input
                    type="number"
                    min="10"
                    step="1"
                    required
                    value={settingsDraft.minWithdrawal}
                    onChange={(e) =>
                      setSettingsDraft((prev) => ({
                        ...prev,
                        minWithdrawal: Number(e.target.value),
                      }))
                    }
                    className="w-full h-10 px-3 text-sm font-editorial border border-[#CBE5F2] rounded-lg tabular-nums"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-[#0F2744]">
                    {isPt ? 'Taxa de Levantamento (%)' : 'Withdrawal Fee (%)'}
                  </label>
                  <input
                    type="number"
                    min="0"
                    max="25"
                    step="0.1"
                    required
                    value={settingsDraft.withdrawalFeePercent}
                    onChange={(e) =>
                      setSettingsDraft((prev) => ({
                        ...prev,
                        withdrawalFeePercent: Number(e.target.value),
                      }))
                    }
                    className="w-full h-10 px-3 text-sm font-editorial border border-[#CBE5F2] rounded-lg tabular-nums"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-[#0F2744]">
                    {isPt ? 'Horário de Saque' : 'Withdrawal Hours'}
                  </label>
                  <input
                    type="text"
                    required
                    value={settingsDraft.withdrawalHours}
                    onChange={(e) =>
                      setSettingsDraft((prev) => ({ ...prev, withdrawalHours: e.target.value }))
                    }
                    className="w-full h-10 px-3 text-sm border border-[#CBE5F2] rounded-lg"
                  />
                </div>

                <div className="md:col-span-2 space-y-1.5">
                  <label className="text-xs font-semibold text-[#0F2744]">
                    {isPt ? 'Contacto / Informação de Atendimento' : 'Support Contact Notice'}
                  </label>
                  <input
                    type="text"
                    required
                    value={settingsDraft.supportContact}
                    onChange={(e) =>
                      setSettingsDraft((prev) => ({ ...prev, supportContact: e.target.value }))
                    }
                    className="w-full h-10 px-3 text-sm border border-[#CBE5F2] rounded-lg"
                  />
                </div>

                <div className="md:col-span-2 space-y-1.5">
                  <label className="text-xs font-semibold text-[#0F2744]">
                    {isPt ? 'Comunicado da Janela de Boas-Vindas' : 'Welcome Notice Modal Text'}
                  </label>
                  <textarea
                    rows={4}
                    required
                    value={settingsDraft.welcomeNotice}
                    onChange={(e) =>
                      setSettingsDraft((prev) => ({ ...prev, welcomeNotice: e.target.value }))
                    }
                    className="w-full p-3 text-xs sm:text-sm font-editorial border border-[#CBE5F2] rounded-lg leading-relaxed"
                  />
                </div>
              </div>

              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={busyId === 'save-settings'}
                  className="min-h-[44px] px-6 py-2.5 text-xs font-semibold text-white bg-[#1D6D8A] hover:bg-[#16576F] rounded-lg disabled:opacity-50 cursor-pointer"
                >
                  {busyId === 'save-settings'
                    ? isPt
                      ? 'A guardar...'
                      : 'Saving...'
                    : isPt
                    ? 'Guardar Configurações Oficiais'
                    : 'Save Official Settings'}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>

      {/* ====================================================================
          MANAGED USER MODAL (DETAILS + MANUAL CREDIT/DEBIT + ROLE + STATUS)
         ==================================================================== */}
      {managedUser && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="max-w-lg w-full bg-white border border-[#CBE5F2] rounded-2xl p-6 space-y-5 shadow-xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-start justify-between gap-4 border-b border-slate-100 pb-3">
              <div>
                <p className="text-[11px] font-semibold uppercase text-[#1D6D8A]">
                  {managedUser.role} · {managedUser.accountStatus}
                </p>
                <h3 className="font-editorial text-lg font-bold text-[#0F2744]">
                  {managedUser.phone || managedUser.email || managedUser.fullName}
                </h3>
                <p className="font-editorial text-xs text-slate-500">
                  UID: {managedUser.uid} · Convite: {managedUser.referralCode}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setManagedUser(null)}
                className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg"
                aria-label="Fechar"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Key Stats */}
            <div className="grid grid-cols-3 border border-[#CBE5F2] rounded-xl divide-x divide-[#CBE5F2] bg-[#F3F8FB] text-center">
              <div className="p-3">
                <p className="text-[11px] text-slate-500">{isPt ? 'Disponível' : 'Available'}</p>
                <p className="font-editorial text-sm font-bold text-[#0F2744] tabular-nums">
                  {formatMT(managedUser.availableBalance)}
                </p>
              </div>
              <div className="p-3">
                <p className="text-[11px] text-slate-500">{isPt ? 'Depositado' : 'Deposited'}</p>
                <p className="font-editorial text-sm font-bold text-[#15803D] tabular-nums">
                  {formatMT(managedUser.totalDeposited)}
                </p>
              </div>
              <div className="p-3">
                <p className="text-[11px] text-slate-500">{isPt ? 'Contratos / Equipa' : 'Contracts / Team'}</p>
                <p className="font-editorial text-sm font-bold text-[#0F2744] tabular-nums">
                  {contracts.filter((c) => c.userId === managedUser.uid).length} ·{' '}
                  {teamMembers.filter((m) => m.sponsorUid === managedUser.uid).length}
                </p>
              </div>
            </div>

            {/* Bound Payout Account */}
            <div className="p-3.5 rounded-xl border border-[#CBE5F2] bg-white text-xs space-y-1">
              <p className="font-semibold text-[#0F2744]">
                {isPt ? 'Conta Bancária / Móvel Vinculada' : 'Bound Payout Account'}
              </p>
              {managedUser.boundAccountNumber ? (
                <p className="text-slate-600 font-editorial tabular-nums">
                  {managedUser.boundAccountType} · {managedUser.boundAccountNumber} ({managedUser.boundAccountName})
                </p>
              ) : (
                <p className="text-slate-400">
                  {isPt ? 'Ainda não vinculou conta de recebimento.' : 'Not bound yet.'}
                </p>
              )}
            </div>

            {/* Manual Balance Adjustment */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const current = managedUser;
                void runAction(
                  `adj-${current.uid}`,
                  () =>
                    adminAdjustUserBalance({
                      uid: current.uid,
                      direction: adjDirection,
                      amount: Number(adjAmount),
                      reason: adjReason,
                    }),
                  'Saldo ajustado com registo de auditoria.'
                ).then(() => {
                  setAdjAmount('');
                  setAdjReason('');
                });
              }}
              className="border border-[#CBE5F2] rounded-xl p-4 space-y-3 bg-[#FAFDFE]"
            >
              <div className="flex items-center gap-2 text-xs font-bold text-[#0F2744]">
                <Coins className="w-4 h-4 text-[#1D6D8A]" />
                <span>{isPt ? 'Ajuste Manual de Saldo (Auditado)' : 'Manual Balance Adjustment'}</span>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <select
                  value={adjDirection}
                  onChange={(e) => setAdjDirection(e.target.value as 'credit' | 'debit')}
                  className="h-9 px-3 text-xs border border-[#CBE5F2] rounded-lg bg-white"
                >
                  <option value="credit">{isPt ? 'Creditar (+ MT)' : 'Credit (+ MT)'}</option>
                  <option value="debit">{isPt ? 'Debitar (- MT)' : 'Debit (- MT)'}</option>
                </select>
                <input
                  type="number"
                  step="0.01"
                  min="0.01"
                  required
                  value={adjAmount}
                  onChange={(e) => setAdjAmount(e.target.value)}
                  placeholder="Montante (MT)"
                  className="h-9 px-3 text-xs font-editorial border border-[#CBE5F2] rounded-lg tabular-nums"
                />
              </div>

              <input
                type="text"
                required
                minLength={3}
                value={adjReason}
                onChange={(e) => setAdjReason(e.target.value)}
                placeholder={isPt ? 'Motivo obrigatório para auditoria...' : 'Mandatory audit reason...'}
                className="w-full h-9 px-3 text-xs border border-[#CBE5F2] rounded-lg"
              />

              <button
                type="submit"
                disabled={busyId === `adj-${managedUser.uid}`}
                className="w-full h-9 text-xs font-semibold text-white bg-[#1D6D8A] hover:bg-[#16576F] rounded-lg disabled:opacity-50 cursor-pointer"
              >
                {isPt ? 'Aplicar Ajuste de Saldo' : 'Apply Balance Adjustment'}
              </button>
            </form>

            {/* Role & Account Status Controls */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                disabled={busyId === managedUser.uid}
                onClick={() =>
                  void runAction(
                    managedUser.uid,
                    () =>
                      adminToggleUserStatus(
                        managedUser,
                        managedUser.accountStatus === 'active' ? 'suspended' : 'active'
                      ),
                    'Estado da conta atualizado.'
                  )
                }
                className="px-3.5 py-2 text-xs font-semibold border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
              >
                {managedUser.accountStatus === 'active'
                  ? isPt
                    ? 'Suspender Conta'
                    : 'Suspend Account'
                  : isPt
                  ? 'Reativar Conta'
                  : 'Reactivate Account'}
              </button>

              <button
                type="button"
                disabled={busyId === `role-${managedUser.uid}`}
                onClick={() => {
                  const nextRole: UserRole = managedUser.role === 'admin' ? 'user' : 'admin';
                  void runAction(
                    `role-${managedUser.uid}`,
                    () => adminUpdateUserRole(managedUser.uid, nextRole),
                    `Perfil atualizado para ${nextRole.toUpperCase()}.`
                  );
                }}
                className="px-3.5 py-2 text-xs font-semibold text-white bg-[#103D6E] hover:bg-[#0B2A4D] rounded-lg cursor-pointer"
              >
                {managedUser.role === 'admin'
                  ? isPt
                    ? 'Remover Perfil Admin'
                    : 'Revoke Admin'
                  : isPt
                  ? 'Promover a Admin'
                  : 'Promote to Admin'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
