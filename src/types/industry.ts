import type { Timestamp } from 'firebase/firestore';

export type LanguageCode = 'pt' | 'en';

export type AppRoute =
  | 'home'
  | 'products'
  | 'team'
  | 'wallet'
  | 'account'
  | 'auth'
  | 'admin'
  | 'about'
  | 'help'
  | 'terms'
  | 'privacy';

export type UserRole = 'user' | 'admin';
export type AccountStatus = 'active' | 'suspended';

export interface UserAccount {
  uid: string;
  fullName: string;
  email: string;
  phone: string;
  country: string;
  referralCode: string;
  referredBy: string;
  role: UserRole;
  accountStatus: AccountStatus;
  termsAccepted: boolean;
  termsAcceptedAt: Timestamp;
  availableBalance: number;
  pendingWithdrawalBalance: number;
  totalDeposited: number;
  totalWithdrawn: number;
  totalEarned: number;
  activeOperationId: string;
  boundAccountName?: string;
  boundAccountNumber?: string;
  boundAccountType?: '' | 'M-PESA' | 'Movitel' | 'Banco';
  preferredLanguage: LanguageCode;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface IndustrialProduct {
  id: string;
  code: string;
  name: string;
  nameEn: string;
  category: string;
  description: string;
  descriptionEn: string;
  imageKey: string;
  price: number;
  projectedDailyRevenue: number;
  durationDays: number;
  isLimited: boolean;
  totalUnits: number;
  availableUnits: number;
  active: boolean;
  sortOrder: number;
  lastContractId: string;
  updatedAt?: Timestamp;
}

export type ContractStatus = 'pending_activation' | 'active' | 'completed' | 'cancelled';
export type LeaseVerificationStatus = 'awaiting_lease_proof' | 'verified_lease';

export interface EquipmentContract {
  id: string;
  userId: string;
  userEmail: string;
  productId: string;
  productCode: string;
  productName: string;
  purchasePrice: number;
  projectedDailyRevenue: number;
  durationDays: number;
  realizedRevenue: number;
  status: ContractStatus;
  leaseVerificationStatus: LeaseVerificationStatus;
  leaseReference: string;
  serverSignature: string;
  startDate: Timestamp;
  endDate: Timestamp;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export type PaymentMethod = 'mpesa' | 'emola' | 'bank_transfer' | 'card_gateway';
export type DepositProviderStatus =
  | 'awaiting_provider_verification'
  | 'provider_webhook_verified'
  | 'admin_verified'
  | 'rejected';
export type DepositStatus = 'pending' | 'confirmed' | 'rejected';

export interface DepositRecord {
  id: string;
  userId: string;
  userEmail: string;
  amount: number;
  paymentMethod: PaymentMethod;
  transactionReference: string;
  proofReference: string;
  providerStatus: DepositProviderStatus;
  status: DepositStatus;
  serverIntentHash: string;
  reviewedBy: string;
  reviewNote: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export type PayoutMethod = 'mpesa' | 'emola' | 'bank_transfer';
export type WithdrawalStatus = 'pending' | 'approved' | 'paid' | 'rejected';

export interface WithdrawalRequest {
  id: string;
  userId: string;
  userEmail: string;
  amount: number;
  feeAmount?: number;
  netPayoutAmount?: number;
  payoutMethod: PayoutMethod;
  destinationAccount: string;
  operationReference: string;
  status: WithdrawalStatus;
  reviewedBy: string;
  reviewNote: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export type LedgerTxType =
  | 'deposit_request'
  | 'deposit_confirmed'
  | 'purchase'
  | 'revenue_payout'
  | 'withdrawal_request'
  | 'withdrawal_paid'
  | 'withdrawal_rejected'
  | 'admin_adjustment';

export interface LedgerTransaction {
  id: string;
  userId: string;
  type: LedgerTxType;
  amount: number;
  direction: 'credit' | 'debit' | 'neutral';
  reference: string;
  description: string;
  relatedDocId: string;
  createdAt: Timestamp;
}

export interface CompanyLedgerEntry {
  id: string;
  kind: 'revenue' | 'expense';
  category: string;
  amount: number;
  description: string;
  leaseReference: string;
  recordedBy: string;
  createdAt: Timestamp;
}

export interface AuditLog {
  id: string;
  actorUid: string;
  actorEmail: string;
  actorRole: UserRole;
  action: string;
  targetCollection: string;
  targetId: string;
  summary: string;
  serverSignature: string;
  createdAt: Timestamp;
}

export interface UserNotification {
  id: string;
  userId: string;
  title: string;
  message: string;
  category: 'finance' | 'contract' | 'security' | 'system';
  read: boolean;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export type SupportTicketCategory = 'deposits' | 'withdrawals' | 'contracts' | 'account' | 'technical';
export type SupportTicketStatus = 'open' | 'in_progress' | 'resolved';

export interface SupportTicket {
  id: string;
  userId: string;
  userEmail: string;
  subject: string;
  category: SupportTicketCategory;
  message: string;
  status: SupportTicketStatus;
  adminReply: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface TeamMemberRecord {
  id: string;
  sponsorUid: string;
  memberUid: string;
  referredCode: string;
  memberDisplayName: string;
  level?: 1 | 2 | 3;
  realizedContribution?: number;
  status: 'active' | 'pending';
  joinedAt: Timestamp;
}

export interface PaymentProviderAdapterInfo {
  id: PaymentMethod;
  name: string;
  mode: 'live_configured' | 'awaiting_provider_credentials' | 'manual_audit_verification';
  supportsWebhook: boolean;
  merchantAccount?: string;
  merchantAccountName?: string;
}

export interface PlatformSettings {
  mpesaAccount: string;
  mpesaAccountName: string;
  emolaAccount: string;
  emolaAccountName: string;
  bankIban: string;
  minDeposit: number;
  minWithdrawal: number;
  withdrawalFeePercent: number;
  withdrawalHours: string;
  welcomeNotice: string;
  supportContact: string;
  updatedAt?: string;
}
