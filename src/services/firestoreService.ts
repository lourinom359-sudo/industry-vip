import type {
  AccountStatus,
  AuditLog,
  CompanyLedgerEntry,
  ContractStatus,
  DepositRecord,
  EquipmentContract,
  IndustrialProduct,
  LanguageCode,
  LedgerTransaction,
  PaymentMethod,
  PayoutMethod,
  PlatformSettings,
  SupportTicket,
  SupportTicketCategory,
  SupportTicketStatus,
  TeamMemberRecord,
  UserAccount,
  UserNotification,
  UserRole,
  WithdrawalRequest,
} from '../types/industry';
import { apiRequest } from './session';

export async function checkIsUserAdmin(
  _uid: string,
  _email?: string | null,
  _emailVerified?: boolean
): Promise<boolean> {
  try {
    const res = await apiRequest<{ user: UserAccount; isAdmin: boolean }>('/api/auth/me');
    return Boolean(res.isAdmin);
  } catch {
    return false;
  }
}

export async function getUserProfile(_uid: string): Promise<UserAccount | null> {
  try {
    const res = await apiRequest<{ user: UserAccount; isAdmin: boolean }>('/api/auth/me');
    return res.user;
  } catch {
    return null;
  }
}

export async function ensureUserProfile(_params: {
  uid: string;
  fullName: string;
  email: string;
  phone: string;
  country: string;
  referredBy?: string;
  preferredLanguage?: LanguageCode;
}): Promise<UserAccount> {
  const res = await apiRequest<{ user: UserAccount; isAdmin: boolean }>('/api/auth/me');
  return res.user;
}

export async function updateUserProfileFields(
  _uid: string,
  updates: {
    fullName: string;
    phone: string;
    country: string;
    preferredLanguage: LanguageCode;
  }
): Promise<void> {
  await apiRequest('/api/account/profile', {
    method: 'POST',
    body: updates,
  });
}

export async function updateBoundPayoutAccount(
  _uid: string,
  updates: {
    boundAccountName: string;
    boundAccountNumber: string;
    boundAccountType: 'M-PESA' | 'Movitel' | 'Banco';
  }
): Promise<void> {
  await apiRequest('/api/account/bind', {
    method: 'POST',
    body: updates,
  });
}

export async function fetchProductsCatalog(): Promise<{
  products: IndustrialProduct[];
  isSeeded: boolean;
}> {
  return apiRequest<{ products: IndustrialProduct[]; isSeeded: boolean }>('/api/catalog');
}

export async function fetchPlatformSettings(): Promise<PlatformSettings> {
  return apiRequest<PlatformSettings>('/api/settings');
}

export async function adminSeedCatalog(): Promise<void> {
  await apiRequest('/api/admin/catalog/seed', { method: 'POST' });
}

export async function purchaseVipProduct(productId: string): Promise<string> {
  const res = await apiRequest<{ contractId: string }>('/api/purchases', {
    method: 'POST',
    body: { productId },
  });
  return res.contractId;
}

export async function submitDepositIntent(params: {
  amount: number;
  paymentMethod: PaymentMethod;
  transactionReference: string;
  proofReference: string;
}): Promise<string> {
  const res = await apiRequest<{ depositId: string; intentHash: string }>('/api/deposits', {
    method: 'POST',
    body: params,
  });
  return res.depositId;
}

export async function requestWithdrawal(params: {
  amount: number;
  payoutMethod: PayoutMethod;
  destinationAccount: string;
}): Promise<string> {
  const res = await apiRequest<{ withdrawalId: string }>('/api/withdrawals', {
    method: 'POST',
    body: params,
  });
  return res.withdrawalId;
}

export async function fetchUserDashboardData(_uid: string): Promise<{
  user?: UserAccount;
  isAdmin?: boolean;
  contracts: EquipmentContract[];
  deposits: DepositRecord[];
  withdrawals: WithdrawalRequest[];
  ledger: LedgerTransaction[];
  notifications: UserNotification[];
  tickets: SupportTicket[];
  team: TeamMemberRecord[];
  settings?: PlatformSettings;
}> {
  return apiRequest('/api/dashboard');
}

export async function markNotificationRead(notifId: string): Promise<void> {
  await apiRequest(`/api/support/notifications/${encodeURIComponent(notifId)}/read`, {
    method: 'POST',
  });
}

export async function createSupportTicket(params: {
  subject: string;
  category: SupportTicketCategory;
  message: string;
}): Promise<string> {
  const res = await apiRequest<{ ticketId: string }>('/api/support/tickets', {
    method: 'POST',
    body: params,
  });
  return res.ticketId;
}

// =============================================================================
// Administrative Protected Operations
// =============================================================================

export async function fetchAdminWorkspaceData(): Promise<{
  users: UserAccount[];
  deposits: DepositRecord[];
  withdrawals: WithdrawalRequest[];
  contracts: EquipmentContract[];
  companyLedger: CompanyLedgerEntry[];
  auditLogs: AuditLog[];
  tickets: SupportTicket[];
  teamMembers: TeamMemberRecord[];
  settings: PlatformSettings;
}> {
  return apiRequest('/api/admin/overview');
}

export async function adminConfirmDeposit(
  deposit: DepositRecord,
  reviewNote: string
): Promise<void> {
  await apiRequest(`/api/admin/deposits/${encodeURIComponent(deposit.id)}/confirm`, {
    method: 'POST',
    body: { reviewNote },
  });
}

export async function adminRejectDeposit(
  deposit: DepositRecord,
  reviewNote: string
): Promise<void> {
  await apiRequest(`/api/admin/deposits/${encodeURIComponent(deposit.id)}/reject`, {
    method: 'POST',
    body: { reviewNote },
  });
}

export async function adminProcessWithdrawal(
  withdrawal: WithdrawalRequest,
  nextStatus: 'approved' | 'paid' | 'rejected',
  reviewNote: string
): Promise<void> {
  await apiRequest(`/api/admin/withdrawals/${encodeURIComponent(withdrawal.id)}/process`, {
    method: 'POST',
    body: { nextStatus, reviewNote },
  });
}

export async function adminUpdateProduct(
  productId: string,
  updates: {
    price: number;
    projectedDailyRevenue: number;
    durationDays: number;
    availableUnits: number;
    totalUnits: number;
    active: boolean;
    name?: string;
    nameEn?: string;
  }
): Promise<void> {
  await apiRequest(`/api/admin/products/${encodeURIComponent(productId)}`, {
    method: 'POST',
    body: updates,
  });
}

export async function adminUpdateContractAndCreditRevenue(params: {
  contract: EquipmentContract;
  status: ContractStatus;
  leaseReference: string;
  creditAmount: number;
}): Promise<void> {
  await apiRequest(`/api/admin/contracts/${encodeURIComponent(params.contract.id)}`, {
    method: 'POST',
    body: {
      status: params.status,
      leaseReference: params.leaseReference,
      creditAmount: params.creditAmount,
    },
  });
}

export async function adminBatchDistributeRevenue(params: {
  leaseReference: string;
  contractIds?: string[];
  mode: 'projected_daily' | 'fixed_amount';
  fixedAmount?: number;
}): Promise<{ count: number; totalCredited: number }> {
  return apiRequest('/api/admin/contracts/batch-distribute', {
    method: 'POST',
    body: params,
  });
}

export async function adminRecordCompanyLedger(params: {
  kind: 'revenue' | 'expense';
  category: string;
  amount: number;
  description: string;
  leaseReference: string;
}): Promise<void> {
  await apiRequest('/api/admin/company-ledger', {
    method: 'POST',
    body: params,
  });
}

export async function adminToggleUserStatus(
  user: UserAccount,
  nextStatus: AccountStatus
): Promise<void> {
  await apiRequest(`/api/admin/users/${encodeURIComponent(user.uid)}/status`, {
    method: 'POST',
    body: { nextStatus },
  });
}

export async function adminAdjustUserBalance(params: {
  uid: string;
  direction: 'credit' | 'debit';
  amount: number;
  reason: string;
}): Promise<void> {
  await apiRequest(`/api/admin/users/${encodeURIComponent(params.uid)}/adjust-balance`, {
    method: 'POST',
    body: {
      direction: params.direction,
      amount: params.amount,
      reason: params.reason,
    },
  });
}

export async function adminUpdateUserRole(targetUid: string, nextRole: UserRole): Promise<void> {
  await apiRequest(`/api/admin/users/${encodeURIComponent(targetUid)}/role`, {
    method: 'POST',
    body: { nextRole },
  });
}

export async function adminGrantAdminAccess(targetUser: UserAccount): Promise<void> {
  await apiRequest(`/api/admin/users/${encodeURIComponent(targetUser.uid)}/grant-admin`, {
    method: 'POST',
  });
}

export async function adminReplySupportTicket(
  ticket: SupportTicket,
  status: SupportTicketStatus,
  adminReply: string
): Promise<void> {
  await apiRequest(`/api/admin/tickets/${encodeURIComponent(ticket.id)}/reply`, {
    method: 'POST',
    body: { status, adminReply },
  });
}

export async function adminSendUserNotification(params: {
  userId: string;
  title: string;
  message: string;
  category: 'finance' | 'contract' | 'security' | 'system';
}): Promise<void> {
  await apiRequest('/api/admin/notifications', {
    method: 'POST',
    body: params,
  });
}

export async function adminUpdatePlatformSettings(
  updates: Partial<PlatformSettings>
): Promise<PlatformSettings> {
  const res = await apiRequest<{ settings: PlatformSettings }>('/api/admin/settings', {
    method: 'POST',
    body: updates,
  });
  return res.settings;
}
