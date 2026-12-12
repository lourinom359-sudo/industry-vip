import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PROVISIONAL_VIP_CATALOG } from './src/data/catalog.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const DATA_DIR = path.resolve(__dirname, 'data');
const STORE_PATH = path.join(DATA_DIR, 'store.json');
const SECRET_PATH = path.join(DATA_DIR, '.secret');
const BOOTSTRAPPED_ADMIN_EMAIL = 'lourinom359@gmail.com';

function ensureDataDir(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

function loadOrCreateSigningSecret(): string {
  if (process.env.PAYMENT_SIGNING_SECRET && process.env.PAYMENT_SIGNING_SECRET.length >= 16) {
    return process.env.PAYMENT_SIGNING_SECRET;
  }
  ensureDataDir();
  if (fs.existsSync(SECRET_PATH)) {
    const existing = fs.readFileSync(SECRET_PATH, 'utf-8').trim();
    if (existing.length >= 32) return existing;
  }
  const generated = crypto.randomBytes(32).toString('hex');
  fs.writeFileSync(SECRET_PATH, generated, { mode: 0o600 });
  return generated;
}

const SIGNING_SECRET = loadOrCreateSigningSecret();

interface FirebaseConfig {
  projectId: string;
}

function loadFirebaseProjectId(): string {
  try {
    const configPath = path.resolve(__dirname, 'firebase-applet-config.json');
    const raw = fs.readFileSync(configPath, 'utf-8');
    const parsed = JSON.parse(raw) as FirebaseConfig;
    return parsed.projectId || '';
  } catch {
    return '';
  }
}

const FIREBASE_PROJECT_ID = loadFirebaseProjectId();

let cachedCerts: Record<string, string> = {};
let certsExpireAt = 0;

async function getGooglePublicCerts(): Promise<Record<string, string>> {
  const now = Date.now();
  if (now < certsExpireAt && Object.keys(cachedCerts).length > 0) {
    return cachedCerts;
  }
  const response = await fetch(
    'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com'
  );
  if (!response.ok) {
    throw new Error('Unable to fetch Firebase public certificates');
  }
  const cacheControl = response.headers.get('cache-control') || '';
  const maxAgeMatch = cacheControl.match(/max-age=(\d+)/);
  const maxAgeSec = maxAgeMatch ? Number(maxAgeMatch[1]) : 3600;
  cachedCerts = (await response.json()) as Record<string, string>;
  certsExpireAt = now + maxAgeSec * 1000;
  return cachedCerts;
}

function decodeBase64Url(input: string): Buffer {
  const normalized = input.replace(/-/g, '+').replace(/_/g, '/');
  const pad = normalized.length % 4 === 0 ? '' : '='.repeat(4 - (normalized.length % 4));
  return Buffer.from(normalized + pad, 'base64');
}

function encodeBase64Url(input: Buffer | string): string {
  const buf = typeof input === 'string' ? Buffer.from(input, 'utf-8') : input;
  return buf.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

interface VerifiedFirebasePayload {
  sub: string;
  email?: string;
  email_verified?: boolean;
  name?: string;
  phone_number?: string;
  aud: string;
  iss: string;
  exp: number;
  iat: number;
}

async function verifyFirebaseJwt(token: string): Promise<VerifiedFirebasePayload> {
  const parts = token.split('.');
  if (parts.length !== 3) {
    throw new Error('Malformed JWT');
  }
  const [headerB64, payloadB64, signatureB64] = parts;
  const header = JSON.parse(decodeBase64Url(headerB64).toString('utf-8')) as {
    alg?: string;
    kid?: string;
  };
  const payload = JSON.parse(decodeBase64Url(payloadB64).toString('utf-8')) as VerifiedFirebasePayload;

  if (header.alg !== 'RS256' || !header.kid) {
    throw new Error('Unsupported token algorithm');
  }

  const certs = await getGooglePublicCerts();
  const cert = certs[header.kid];
  if (!cert) {
    throw new Error('Unknown signing key');
  }

  const verifier = crypto.createVerify('RSA-SHA256');
  verifier.update(`${headerB64}.${payloadB64}`);
  verifier.end();
  const signature = decodeBase64Url(signatureB64);
  if (!verifier.verify(cert, signature)) {
    throw new Error('Invalid token signature');
  }

  const nowSec = Math.floor(Date.now() / 1000);
  if (payload.exp <= nowSec) {
    throw new Error('Token expired');
  }
  if (!FIREBASE_PROJECT_ID || payload.aud !== FIREBASE_PROJECT_ID) {
    throw new Error('Invalid audience');
  }
  if (payload.iss !== `https://securetoken.google.com/${FIREBASE_PROJECT_ID}`) {
    throw new Error('Invalid issuer');
  }
  if (!payload.sub || typeof payload.sub !== 'string') {
    throw new Error('Missing subject');
  }
  return payload;
}

// =============================================================================
// Persistent Store Types & Helpers
// =============================================================================

interface StoredUser {
  uid: string;
  fullName: string;
  email: string;
  phone: string;
  phoneDigits: string;
  passwordHash: string;
  country: string;
  referralCode: string;
  referredBy: string;
  referredByUid: string;
  role: 'user' | 'admin';
  accountStatus: 'active' | 'suspended';
  termsAccepted: boolean;
  termsAcceptedAt: string;
  availableBalance: number;
  pendingWithdrawalBalance: number;
  totalDeposited: number;
  totalWithdrawn: number;
  totalEarned: number;
  activeOperationId: string;
  boundAccountName: string;
  boundAccountNumber: string;
  boundAccountType: '' | 'M-PESA' | 'Movitel' | 'Banco';
  preferredLanguage: 'pt' | 'en';
  createdAt: string;
  updatedAt: string;
}

interface StoredProduct {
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
  updatedAt: string;
}

interface StoredContract {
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
  status: 'pending_activation' | 'active' | 'completed' | 'cancelled';
  leaseVerificationStatus: 'awaiting_lease_proof' | 'verified_lease';
  leaseReference: string;
  serverSignature: string;
  startDate: string;
  endDate: string;
  createdAt: string;
  updatedAt: string;
}

interface StoredDeposit {
  id: string;
  userId: string;
  userEmail: string;
  amount: number;
  paymentMethod: 'mpesa' | 'emola' | 'bank_transfer' | 'card_gateway';
  transactionReference: string;
  proofReference: string;
  providerStatus:
    | 'awaiting_provider_verification'
    | 'provider_webhook_verified'
    | 'admin_verified'
    | 'rejected';
  status: 'pending' | 'confirmed' | 'rejected';
  serverIntentHash: string;
  reviewedBy: string;
  reviewNote: string;
  createdAt: string;
  updatedAt: string;
}

interface StoredWithdrawal {
  id: string;
  userId: string;
  userEmail: string;
  amount: number;
  feeAmount?: number;
  netPayoutAmount?: number;
  payoutMethod: 'mpesa' | 'emola' | 'bank_transfer';
  destinationAccount: string;
  operationReference: string;
  status: 'pending' | 'approved' | 'paid' | 'rejected';
  reviewedBy: string;
  reviewNote: string;
  createdAt: string;
  updatedAt: string;
}

interface StoredLedgerTx {
  id: string;
  userId: string;
  type:
    | 'deposit_request'
    | 'deposit_confirmed'
    | 'purchase'
    | 'revenue_payout'
    | 'withdrawal_request'
    | 'withdrawal_paid'
    | 'withdrawal_rejected'
    | 'admin_adjustment';
  amount: number;
  direction: 'credit' | 'debit' | 'neutral';
  reference: string;
  description: string;
  relatedDocId: string;
  createdAt: string;
}

interface StoredPlatformSettings {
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
  updatedAt: string;
}

interface StoredCompanyLedgerEntry {
  id: string;
  kind: 'revenue' | 'expense';
  category: string;
  amount: number;
  description: string;
  leaseReference: string;
  recordedBy: string;
  createdAt: string;
}

interface StoredAuditLog {
  id: string;
  actorUid: string;
  actorEmail: string;
  actorRole: 'user' | 'admin';
  action: string;
  targetCollection: string;
  targetId: string;
  summary: string;
  serverSignature: string;
  createdAt: string;
}

interface StoredNotification {
  id: string;
  userId: string;
  title: string;
  message: string;
  category: 'finance' | 'contract' | 'security' | 'system';
  read: boolean;
  createdAt: string;
  updatedAt: string;
}

interface StoredTicket {
  id: string;
  userId: string;
  userEmail: string;
  subject: string;
  category: 'deposits' | 'withdrawals' | 'contracts' | 'account' | 'technical';
  message: string;
  status: 'open' | 'in_progress' | 'resolved';
  adminReply: string;
  createdAt: string;
  updatedAt: string;
}

interface StoredTeamMember {
  id: string;
  sponsorUid: string;
  memberUid: string;
  referredCode: string;
  memberDisplayName: string;
  level: 1 | 2 | 3;
  realizedContribution: number;
  status: 'active' | 'pending';
  joinedAt: string;
}

interface StoreData {
  users: Record<string, StoredUser>;
  phoneToUid: Record<string, string>;
  referralCodes: Record<string, string>;
  products: Record<string, StoredProduct>;
  contracts: Record<string, StoredContract>;
  deposits: Record<string, StoredDeposit>;
  withdrawals: Record<string, StoredWithdrawal>;
  ledgerTransactions: StoredLedgerTx[];
  companyLedger: StoredCompanyLedgerEntry[];
  auditLogs: StoredAuditLog[];
  notifications: Record<string, StoredNotification>;
  supportTickets: Record<string, StoredTicket>;
  teamMembers: StoredTeamMember[];
  admins: Record<string, { uid: string; email: string; createdAt: string }>;
  settings: StoredPlatformSettings;
}

function buildSeededProducts(): Record<string, StoredProduct> {
  const now = new Date().toISOString();
  const map: Record<string, StoredProduct> = {};
  for (const item of PROVISIONAL_VIP_CATALOG) {
    map[item.id] = {
      ...item,
      lastContractId: item.lastContractId || '',
      updatedAt: now,
    };
  }
  return map;
}

function createDefaultSettings(): StoredPlatformSettings {
  return {
    mpesaAccount: process.env.MPESA_MERCHANT_ACCOUNT || 'Aguarda conta oficial M-Pesa',
    mpesaAccountName: 'INDUSTRY VIP M-PESA',
    emolaAccount: process.env.EMOLA_MERCHANT_ACCOUNT || 'Aguarda conta oficial Movitel',
    emolaAccountName: 'INDUSTRY VIP Movitel',
    bankIban: process.env.BANK_IBAN_ACCOUNT || 'Solicitar IBAN corporativo ao suporte',
    minDeposit: 250,
    minWithdrawal: 100,
    withdrawalFeePercent: 0,
    withdrawalHours: 'Segunda a sexta das 9h às 21h',
    welcomeNotice:
      '1. VIP Especial limitado a 30 unidades (bloqueia ao chegar a zero) e VIP 1 a VIP 6.\n2. Depósito mínimo: 250 MZN via M-PESA ou Movitel.\n3. Levantamento mínimo: 100 MZN até ao saldo disponível.\n4. Horário de saque: segunda a sexta das 9h às 21h.',
    supportContact: 'Atendimento ao cliente disponível dentro da plataforma.',
    updatedAt: new Date().toISOString(),
  };
}

function createInitialStore(): StoreData {
  return {
    users: {},
    phoneToUid: {},
    referralCodes: {},
    products: buildSeededProducts(),
    contracts: {},
    deposits: {},
    withdrawals: {},
    ledgerTransactions: [],
    companyLedger: [],
    auditLogs: [],
    notifications: {},
    supportTickets: {},
    teamMembers: [],
    admins: {},
    settings: createDefaultSettings(),
  };
}

function loadStore(): StoreData {
  ensureDataDir();
  if (!fs.existsSync(STORE_PATH)) {
    const initial = createInitialStore();
    saveStore(initial);
    return initial;
  }
  try {
    const raw = fs.readFileSync(STORE_PATH, 'utf-8');
    const parsed = JSON.parse(raw) as Partial<StoreData>;
    const base = createInitialStore();
    const merged: StoreData = {
      ...base,
      ...parsed,
      users: parsed.users || {},
      phoneToUid: parsed.phoneToUid || {},
      referralCodes: parsed.referralCodes || {},
      products:
        parsed.products && Object.keys(parsed.products).length > 0
          ? parsed.products
          : base.products,
      contracts: parsed.contracts || {},
      deposits: parsed.deposits || {},
      withdrawals: parsed.withdrawals || {},
      ledgerTransactions: parsed.ledgerTransactions || [],
      companyLedger: parsed.companyLedger || [],
      auditLogs: parsed.auditLogs || [],
      notifications: parsed.notifications || {},
      supportTickets: parsed.supportTickets || {},
      teamMembers: parsed.teamMembers || [],
      admins: parsed.admins || {},
      settings: {
        ...base.settings,
        ...(parsed.settings || {}),
      },
    };
    return merged;
  } catch {
    const initial = createInitialStore();
    saveStore(initial);
    return initial;
  }
}

function saveStore(data: StoreData): void {
  ensureDataDir();
  const tmpPath = `${STORE_PATH}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(data, null, 2), 'utf-8');
  fs.renameSync(tmpPath, STORE_PATH);
}

const store: StoreData = loadStore();

function roundMT(n: number): number {
  return Math.round(n * 100) / 100;
}

function makeId(prefix: string): string {
  return `${prefix}-${Date.now()}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
}

function normalizeMozDigits(raw: string): string {
  let digits = raw.replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('00258') && digits.length >= 13) {
    digits = digits.slice(2);
  } else if (digits.startsWith('0') && digits.length === 10) {
    digits = digits.slice(1);
  }
  if (digits.startsWith('258') && digits.length >= 11) {
    return digits;
  }
  if (digits.length === 9) {
    return `258${digits}`;
  }
  return digits;
}

function maskPhone(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  if (digits.length <= 6) return phone;
  return `+${digits.slice(0, 5)}***${digits.slice(-3)}`;
}

function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPassword(password: string, storedHash: string): boolean {
  const [salt, hashHex] = storedHash.split(':');
  if (!salt || !hashHex) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(hashHex, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

interface SessionPayload {
  sub: string;
  phone: string;
  role: 'user' | 'admin';
  typ: 'session';
  iat: number;
  exp: number;
}

function createSessionToken(user: StoredUser): string {
  const nowSec = Math.floor(Date.now() / 1000);
  const payload: SessionPayload = {
    sub: user.uid,
    phone: user.phone,
    role: user.role,
    typ: 'session',
    iat: nowSec,
    exp: nowSec + 30 * 24 * 3600, // 30 days
  };
  const payloadB64 = encodeBase64Url(JSON.stringify(payload));
  const sig = crypto
    .createHmac('sha256', SIGNING_SECRET)
    .update(`ivip.${payloadB64}`)
    .digest();
  return `ivip.${payloadB64}.${encodeBase64Url(sig)}`;
}

function verifySessionToken(token: string): SessionPayload {
  const parts = token.split('.');
  if (parts.length !== 3 || parts[0] !== 'ivip') {
    throw new Error('Token de sessão inválido.');
  }
  const [, payloadB64, sigB64] = parts;
  const expectedSig = crypto
    .createHmac('sha256', SIGNING_SECRET)
    .update(`ivip.${payloadB64}`)
    .digest();
  const providedSig = decodeBase64Url(sigB64);
  if (
    expectedSig.length !== providedSig.length ||
    !crypto.timingSafeEqual(expectedSig, providedSig)
  ) {
    throw new Error('Assinatura de sessão inválida.');
  }
  const payload = JSON.parse(decodeBase64Url(payloadB64).toString('utf-8')) as SessionPayload;
  if (payload.typ !== 'session' || !payload.sub) {
    throw new Error('Sessão inválida.');
  }
  if (payload.exp <= Math.floor(Date.now() / 1000)) {
    throw new Error('Sessão expirada. Inicie sessão novamente.');
  }
  return payload;
}

function generateUniqueReferralCode(): string {
  for (let i = 0; i < 10; i++) {
    const code = `IND-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
    if (!store.referralCodes[code]) {
      return code;
    }
  }
  return `IND-${Date.now().toString(36).toUpperCase().slice(-6)}`;
}

function sanitizeUser(u: StoredUser) {
  const { passwordHash: _ph, phoneDigits: _pd, referredByUid: _rbu, ...publicUser } = u;
  return publicUser;
}

function signOperationPayload(parts: string[]): string {
  return crypto
    .createHmac('sha256', SIGNING_SECRET)
    .update(parts.join('|'))
    .digest('hex')
    .slice(0, 48);
}

interface AuthContext {
  uid: string;
  email: string;
  phone: string;
  role: 'user' | 'admin';
  isAdmin: boolean;
  user: StoredUser;
}

async function authenticateRequest(req: Request): Promise<AuthContext> {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    throw new Error('Sessão não autenticada.');
  }
  const token = authHeader.slice(7).trim();
  if (!token) {
    throw new Error('Sessão não autenticada.');
  }

  if (token.startsWith('ivip.')) {
    const payload = verifySessionToken(token);
    const user = store.users[payload.sub];
    if (!user) {
      throw new Error('Conta não encontrada.');
    }
    if (user.accountStatus !== 'active') {
      throw new Error('A sua conta encontra-se suspensa.');
    }
    const isAdmin = user.role === 'admin' || Boolean(store.admins[user.uid]);
    return {
      uid: user.uid,
      email: user.email,
      phone: user.phone,
      role: isAdmin ? 'admin' : 'user',
      isAdmin,
      user,
    };
  }

  // Fallback: Firebase JWT (used by Admin Google Sign-In)
  const fb = await verifyFirebaseJwt(token);
  const isBootstrappedAdmin =
    Boolean(fb.email && fb.email === BOOTSTRAPPED_ADMIN_EMAIL && fb.email_verified);

  let user = store.users[fb.sub];
  if (!user) {
    const now = new Date().toISOString();
    const referralCode = generateUniqueReferralCode();
    user = {
      uid: fb.sub,
      fullName: fb.name || fb.email?.split('@')[0] || 'Participante',
      email: fb.email || '',
      phone: fb.phone_number || '',
      phoneDigits: fb.phone_number ? normalizeMozDigits(fb.phone_number) : '',
      passwordHash: '',
      country: 'Moçambique',
      referralCode,
      referredBy: '',
      referredByUid: '',
      role: isBootstrappedAdmin ? 'admin' : 'user',
      accountStatus: 'active',
      termsAccepted: true,
      termsAcceptedAt: now,
      availableBalance: 0,
      pendingWithdrawalBalance: 0,
      totalDeposited: 0,
      totalWithdrawn: 0,
      totalEarned: 0,
      activeOperationId: '',
      boundAccountName: '',
      boundAccountNumber: '',
      boundAccountType: '',
      preferredLanguage: 'pt',
      createdAt: now,
      updatedAt: now,
    };
    store.users[fb.sub] = user;
    store.referralCodes[referralCode] = fb.sub;
    if (isBootstrappedAdmin) {
      store.admins[fb.sub] = {
        uid: fb.sub,
        email: fb.email || BOOTSTRAPPED_ADMIN_EMAIL,
        createdAt: now,
      };
    }
    saveStore(store);
  } else if (isBootstrappedAdmin && user.role !== 'admin') {
    user.role = 'admin';
    store.admins[fb.sub] = {
      uid: fb.sub,
      email: fb.email || BOOTSTRAPPED_ADMIN_EMAIL,
      createdAt: new Date().toISOString(),
    };
    saveStore(store);
  }

  if (user.accountStatus !== 'active') {
    throw new Error('A sua conta encontra-se suspensa.');
  }

  const isAdmin =
    isBootstrappedAdmin || user.role === 'admin' || Boolean(store.admins[user.uid]);

  return {
    uid: user.uid,
    email: user.email,
    phone: user.phone,
    role: isAdmin ? 'admin' : 'user',
    isAdmin,
    user,
  };
}

async function requireAdmin(req: Request): Promise<AuthContext> {
  const ctx = await authenticateRequest(req);
  if (!ctx.isAdmin) {
    throw new Error('Acesso reservado à administração.');
  }
  return ctx;
}

function sendAuthError(res: Response, err: unknown): void {
  const message = err instanceof Error ? err.message : 'Erro de autenticação.';
  const status = message.includes('Acesso reservado')
    ? 403
    : message.includes('suspensa')
    ? 403
    : 401;
  res.status(status).json({ error: message });
}

// =============================================================================
// Express Server Setup
// =============================================================================

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '128kb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, service: 'industry-vip-api' });
  });

  // ---------------------------------------------------------------------------
  // Phone + Password Authentication Endpoints
  // ---------------------------------------------------------------------------

  app.post('/api/auth/register', (req, res) => {
    try {
      const { phone, password, confirmPassword, referralCode, preferredLanguage } = req.body as {
        phone?: unknown;
        password?: unknown;
        confirmPassword?: unknown;
        referralCode?: unknown;
        preferredLanguage?: unknown;
      };

      if (typeof phone !== 'string') {
        res.status(400).json({ error: 'Por favor insira o número de telefone.' });
        return;
      }
      const digits = normalizeMozDigits(phone);
      if (digits.length < 6 || digits.length > 15) {
        res.status(400).json({ error: 'Número de telefone inválido.' });
        return;
      }

      if (typeof password !== 'string' || password.length < 6) {
        res.status(400).json({ error: 'A senha deve ter pelo menos 6 caracteres.' });
        return;
      }
      if (typeof confirmPassword === 'string' && password !== confirmPassword) {
        res.status(400).json({ error: 'As senhas não coincidem.' });
        return;
      }

      if (store.phoneToUid[digits]) {
        res.status(409).json({ error: 'Este número de telefone já está registado.' });
        return;
      }

      const uid = `usr_${crypto.randomBytes(8).toString('hex')}`;
      const displayPhone = `+${digits}`;
      const cleanRefInput =
        typeof referralCode === 'string' ? referralCode.trim().toUpperCase().slice(0, 24) : '';
      const sponsorUid =
        cleanRefInput.length >= 4 && store.referralCodes[cleanRefInput]
          ? store.referralCodes[cleanRefInput]
          : '';

      const ownReferralCode = generateUniqueReferralCode();
      const now = new Date().toISOString();
      const lang: 'pt' | 'en' = preferredLanguage === 'en' ? 'en' : 'pt';

      const newUser: StoredUser = {
        uid,
        fullName: displayPhone,
        email: '',
        phone: displayPhone,
        phoneDigits: digits,
        passwordHash: hashPassword(password),
        country: 'Moçambique',
        referralCode: ownReferralCode,
        referredBy: sponsorUid ? cleanRefInput : '',
        referredByUid: sponsorUid,
        role: 'user',
        accountStatus: 'active',
        termsAccepted: true,
        termsAcceptedAt: now,
        availableBalance: 0,
        pendingWithdrawalBalance: 0,
        totalDeposited: 0,
        totalWithdrawn: 0,
        totalEarned: 0,
        activeOperationId: '',
        boundAccountName: '',
        boundAccountNumber: '',
        boundAccountType: '',
        preferredLanguage: lang,
        createdAt: now,
        updatedAt: now,
      };

      store.users[uid] = newUser;
      store.phoneToUid[digits] = uid;
      store.referralCodes[ownReferralCode] = uid;

      // Record up to 3 levels of team attribution (Nível 1, Nível 2, Nível 3)
      let currentSponsorUid = sponsorUid;
      let level: 1 | 2 | 3 = 1;
      const visitedSponsors = new Set<string>([uid]);
      while (currentSponsorUid && !visitedSponsors.has(currentSponsorUid) && level <= 3) {
        visitedSponsors.add(currentSponsorUid);
        const sponsorUser = store.users[currentSponsorUid];
        if (!sponsorUser) break;
        store.teamMembers.push({
          id: makeId('TM'),
          sponsorUid: sponsorUser.uid,
          memberUid: uid,
          referredCode: sponsorUser.referralCode,
          memberDisplayName: `${maskPhone(displayPhone)} (${ownReferralCode})`,
          level,
          realizedContribution: 0,
          status: 'active',
          joinedAt: now,
        });
        currentSponsorUid = sponsorUser.referredByUid;
        level = (level + 1) as 1 | 2 | 3;
      }

      store.auditLogs.unshift({
        id: makeId('AUD'),
        actorUid: uid,
        actorEmail: displayPhone,
        actorRole: 'user',
        action: 'register_phone_account',
        targetCollection: 'users',
        targetId: uid,
        summary: `Conta criada com telefone ${displayPhone}`,
        serverSignature: signOperationPayload([uid, displayPhone, now]),
        createdAt: now,
      });

      saveStore(store);

      const token = createSessionToken(newUser);
      res.status(201).json({
        token,
        user: sanitizeUser(newUser),
        isAdmin: false,
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Erro ao criar conta.',
      });
    }
  });

  app.post('/api/auth/login', (req, res) => {
    try {
      const { phone, password } = req.body as { phone?: unknown; password?: unknown };
      if (typeof phone !== 'string' || typeof password !== 'string') {
        res.status(400).json({ error: 'Número de telefone e senha são obrigatórios.' });
        return;
      }
      const digits = normalizeMozDigits(phone);
      const uid = store.phoneToUid[digits];
      const user = uid ? store.users[uid] : undefined;

      if (!user || !user.passwordHash || !verifyPassword(password, user.passwordHash)) {
        res.status(401).json({ error: 'Número de telefone ou palavra-passe inválidos.' });
        return;
      }
      if (user.accountStatus !== 'active') {
        res.status(403).json({ error: 'A sua conta encontra-se suspensa.' });
        return;
      }

      const token = createSessionToken(user);
      const isAdmin = user.role === 'admin' || Boolean(store.admins[user.uid]);
      res.json({
        token,
        user: sanitizeUser(user),
        isAdmin,
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Erro ao iniciar sessão.',
      });
    }
  });

  app.get('/api/auth/me', async (req, res) => {
    try {
      const ctx = await authenticateRequest(req);
      res.json({
        user: sanitizeUser(ctx.user),
        isAdmin: ctx.isAdmin,
      });
    } catch (err) {
      sendAuthError(res, err);
    }
  });

  app.post('/api/auth/change-password', async (req, res) => {
    try {
      const ctx = await authenticateRequest(req);
      const { newPassword } = req.body as { newPassword?: unknown };
      if (typeof newPassword !== 'string' || newPassword.length < 6) {
        res.status(400).json({ error: 'A nova palavra-passe deve ter pelo menos 6 caracteres.' });
        return;
      }
      ctx.user.passwordHash = hashPassword(newPassword);
      ctx.user.updatedAt = new Date().toISOString();
      store.auditLogs.unshift({
        id: makeId('AUD'),
        actorUid: ctx.uid,
        actorEmail: ctx.phone || ctx.email,
        actorRole: ctx.role,
        action: 'change_password',
        targetCollection: 'users',
        targetId: ctx.uid,
        summary: 'Palavra-passe atualizada pelo utilizador.',
        serverSignature: signOperationPayload([ctx.uid, 'password_change', ctx.user.updatedAt]),
        createdAt: ctx.user.updatedAt,
      });
      saveStore(store);
      res.json({ ok: true });
    } catch (err) {
      sendAuthError(res, err);
    }
  });

  // ---------------------------------------------------------------------------
  // Auth-Gated Catalog & User Dashboard Operations
  // ---------------------------------------------------------------------------

  app.get('/api/catalog', async (req, res) => {
    try {
      await authenticateRequest(req);
      const products = Object.values(store.products).sort((a, b) => a.sortOrder - b.sortOrder);
      res.json({
        products,
        isSeeded: products.length > 0,
      });
    } catch (err) {
      sendAuthError(res, err);
    }
  });

  app.get('/api/dashboard', async (req, res) => {
    try {
      const ctx = await authenticateRequest(req);
      const uid = ctx.uid;

      const byCreatedDesc = <T extends { createdAt: string }>(items: T[]) =>
        items.sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));

      const contracts = byCreatedDesc(
        Object.values(store.contracts).filter((c) => c.userId === uid)
      );
      const deposits = byCreatedDesc(
        Object.values(store.deposits).filter((d) => d.userId === uid)
      );
      const withdrawals = byCreatedDesc(
        Object.values(store.withdrawals).filter((w) => w.userId === uid)
      );
      const ledger = store.ledgerTransactions
        .filter((l) => l.userId === uid)
        .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
        .slice(0, 100);
      const notifications = byCreatedDesc(
        Object.values(store.notifications).filter((n) => n.userId === uid)
      );
      const tickets = byCreatedDesc(
        Object.values(store.supportTickets).filter((t) => t.userId === uid)
      );
      const team = store.teamMembers
        .filter((m) => m.sponsorUid === uid)
        .sort((a, b) => Date.parse(b.joinedAt) - Date.parse(a.joinedAt));

      res.json({
        user: sanitizeUser(ctx.user),
        isAdmin: ctx.isAdmin,
        contracts,
        deposits,
        withdrawals,
        ledger,
        notifications,
        tickets,
        team,
        settings: store.settings,
      });
    } catch (err) {
      sendAuthError(res, err);
    }
  });

  app.get('/api/settings', async (req, res) => {
    try {
      await authenticateRequest(req);
      res.json(store.settings);
    } catch (err) {
      sendAuthError(res, err);
    }
  });

  app.post('/api/account/profile', async (req, res) => {
    try {
      const ctx = await authenticateRequest(req);
      const { fullName, phone, country, preferredLanguage } = req.body as {
        fullName?: string;
        phone?: string;
        country?: string;
        preferredLanguage?: 'pt' | 'en';
      };
      if (typeof fullName === 'string' && fullName.trim().length >= 2) {
        ctx.user.fullName = fullName.trim().slice(0, 120);
      }
      if (typeof phone === 'string' && phone.trim().length >= 6) {
        ctx.user.phone = phone.trim().slice(0, 40);
      }
      if (typeof country === 'string' && country.trim().length >= 2) {
        ctx.user.country = country.trim().slice(0, 80);
      }
      if (preferredLanguage === 'pt' || preferredLanguage === 'en') {
        ctx.user.preferredLanguage = preferredLanguage;
      }
      ctx.user.updatedAt = new Date().toISOString();
      saveStore(store);
      res.json({ user: sanitizeUser(ctx.user) });
    } catch (err) {
      sendAuthError(res, err);
    }
  });

  app.post('/api/account/bind', async (req, res) => {
    try {
      const ctx = await authenticateRequest(req);
      const { boundAccountName, boundAccountNumber, boundAccountType } = req.body as {
        boundAccountName?: unknown;
        boundAccountNumber?: unknown;
        boundAccountType?: unknown;
      };
      if (typeof boundAccountName !== 'string' || boundAccountName.trim().length < 2) {
        res.status(400).json({ error: 'Nome real da conta inválido.' });
        return;
      }
      if (typeof boundAccountNumber !== 'string' || boundAccountNumber.trim().length < 4) {
        res.status(400).json({ error: 'Número de conta inválido.' });
        return;
      }
      if (
        boundAccountType !== 'M-PESA' &&
        boundAccountType !== 'Movitel' &&
        boundAccountType !== 'Banco'
      ) {
        res.status(400).json({ error: 'Tipo de conta inválido.' });
        return;
      }

      ctx.user.boundAccountName = boundAccountName.trim().slice(0, 120);
      ctx.user.boundAccountNumber = boundAccountNumber.trim().slice(0, 80);
      ctx.user.boundAccountType = boundAccountType;
      ctx.user.updatedAt = new Date().toISOString();
      saveStore(store);

      res.json({ user: sanitizeUser(ctx.user) });
    } catch (err) {
      sendAuthError(res, err);
    }
  });

  app.post('/api/purchases', async (req, res) => {
    try {
      const ctx = await authenticateRequest(req);
      const { productId } = req.body as { productId?: unknown };
      if (typeof productId !== 'string' || !store.products[productId]) {
        res.status(404).json({ error: 'Produto não encontrado no catálogo.' });
        return;
      }

      const product = store.products[productId];
      if (!product.active) {
        res.status(400).json({ error: 'Este equipamento encontra-se temporariamente indisponível.' });
        return;
      }
      if (product.isLimited && product.availableUnits <= 0) {
        res.status(400).json({
          error: `Unidades esgotadas para este produto (0/${product.totalUnits} disponíveis).`,
        });
        return;
      }
      if (ctx.user.availableBalance < product.price) {
        res.status(400).json({
          error: 'Saldo disponível insuficiente para contratar este equipamento.',
        });
        return;
      }

      const contractId = makeId('CTR');
      const now = new Date();
      const nowIso = now.toISOString();
      const endIso = new Date(now.getTime() + product.durationDays * 86400 * 1000).toISOString();
      const serverSignature = signOperationPayload([
        ctx.uid,
        'purchase',
        contractId,
        product.price.toFixed(2),
        nowIso,
      ]);

      ctx.user.availableBalance = roundMT(ctx.user.availableBalance - product.price);
      ctx.user.activeOperationId = contractId;
      ctx.user.updatedAt = nowIso;

      if (product.isLimited || product.availableUnits > 0) {
        product.availableUnits = Math.max(0, product.availableUnits - 1);
      }
      product.lastContractId = contractId;
      product.updatedAt = nowIso;

      store.contracts[contractId] = {
        id: contractId,
        userId: ctx.uid,
        userEmail: ctx.phone || ctx.email || ctx.user.referralCode,
        productId: product.id,
        productCode: product.code,
        productName: product.name,
        purchasePrice: product.price,
        projectedDailyRevenue: product.projectedDailyRevenue,
        durationDays: product.durationDays,
        realizedRevenue: 0,
        status: 'pending_activation',
        leaseVerificationStatus: 'awaiting_lease_proof',
        leaseReference: '',
        serverSignature,
        startDate: nowIso,
        endDate: endIso,
        createdAt: nowIso,
        updatedAt: nowIso,
      };

      store.ledgerTransactions.unshift({
        id: makeId('TX'),
        userId: ctx.uid,
        type: 'purchase',
        amount: product.price,
        direction: 'debit',
        reference: contractId,
        description: `Contratação ${product.code} — ${product.name}`,
        relatedDocId: contractId,
        createdAt: nowIso,
      });

      store.auditLogs.unshift({
        id: makeId('AUD'),
        actorUid: ctx.uid,
        actorEmail: ctx.phone || ctx.email,
        actorRole: ctx.role,
        action: 'purchase_vip_product',
        targetCollection: 'contracts',
        targetId: contractId,
        summary: `Compra ${product.code} (${product.price} MT). Unidades restantes: ${product.availableUnits}`,
        serverSignature,
        createdAt: nowIso,
      });

      saveStore(store);
      res.status(201).json({ contractId });
    } catch (err) {
      sendAuthError(res, err);
    }
  });

  app.post('/api/deposits', async (req, res) => {
    try {
      const ctx = await authenticateRequest(req);
      const { amount, paymentMethod, transactionReference, proofReference } = req.body as {
        amount?: unknown;
        paymentMethod?: unknown;
        transactionReference?: unknown;
        proofReference?: unknown;
      };

      const numericAmount = typeof amount === 'number' ? amount : Number(amount);
      const minDep = Math.max(10, Number(store.settings.minDeposit || 250));
      if (!Number.isFinite(numericAmount) || numericAmount < minDep || numericAmount > 10_000_000) {
        res.status(400).json({ error: `O valor mínimo de depósito é ${minDep} MZN.` });
        return;
      }

      const allowedMethods = ['mpesa', 'emola', 'bank_transfer', 'card_gateway'];
      if (typeof paymentMethod !== 'string' || !allowedMethods.includes(paymentMethod)) {
        res.status(400).json({ error: 'Método de pagamento inválido.' });
        return;
      }

      if (
        typeof transactionReference !== 'string' ||
        transactionReference.trim().length < 4 ||
        transactionReference.trim().length > 80
      ) {
        res.status(400).json({
          error: 'Referência da transação deve ter entre 4 e 80 caracteres.',
        });
        return;
      }

      const depositId = makeId('DEP');
      const nowIso = new Date().toISOString();
      const cleanAmount = roundMT(numericAmount);
      const cleanRef = transactionReference.trim().slice(0, 80);
      const cleanProof =
        typeof proofReference === 'string' ? proofReference.trim().slice(0, 300) : '';
      const intentHash = signOperationPayload([
        ctx.uid,
        depositId,
        cleanAmount.toFixed(2),
        paymentMethod,
        cleanRef,
        nowIso,
      ]);

      store.deposits[depositId] = {
        id: depositId,
        userId: ctx.uid,
        userEmail: ctx.phone || ctx.email || ctx.user.referralCode,
        amount: cleanAmount,
        paymentMethod: paymentMethod as StoredDeposit['paymentMethod'],
        transactionReference: cleanRef,
        proofReference: cleanProof,
        providerStatus: 'awaiting_provider_verification',
        status: 'pending',
        serverIntentHash: intentHash,
        reviewedBy: '',
        reviewNote: '',
        createdAt: nowIso,
        updatedAt: nowIso,
      };

      store.ledgerTransactions.unshift({
        id: makeId('TX'),
        userId: ctx.uid,
        type: 'deposit_request',
        amount: cleanAmount,
        direction: 'neutral',
        reference: cleanRef,
        description: `Pedido de depósito via ${paymentMethod.toUpperCase()} (aguarda validação)`,
        relatedDocId: depositId,
        createdAt: nowIso,
      });

      store.auditLogs.unshift({
        id: makeId('AUD'),
        actorUid: ctx.uid,
        actorEmail: ctx.phone || ctx.email,
        actorRole: ctx.role,
        action: 'deposit_intent_created',
        targetCollection: 'deposits',
        targetId: depositId,
        summary: `Depósito submetido: ${cleanAmount} MT (${paymentMethod})`,
        serverSignature: intentHash,
        createdAt: nowIso,
      });

      saveStore(store);
      res.status(201).json({ depositId, intentHash });
    } catch (err) {
      sendAuthError(res, err);
    }
  });

  app.post('/api/withdrawals', async (req, res) => {
    try {
      const ctx = await authenticateRequest(req);
      const { amount, payoutMethod, destinationAccount } = req.body as {
        amount?: unknown;
        payoutMethod?: unknown;
        destinationAccount?: unknown;
      };

      const numericAmount = typeof amount === 'number' ? amount : Number(amount);
      const minWd = Math.max(10, Number(store.settings.minWithdrawal || 100));
      if (!Number.isFinite(numericAmount) || numericAmount < minWd || numericAmount > 10_000_000) {
        res.status(400).json({ error: `O valor mínimo de levantamento é ${minWd} MZN.` });
        return;
      }
      const cleanAmount = roundMT(numericAmount);
      if (cleanAmount > ctx.user.availableBalance) {
        res.status(400).json({ error: 'O valor solicitado excede o saldo disponível.' });
        return;
      }

      const allowedPayouts = ['mpesa', 'emola', 'bank_transfer'];
      if (typeof payoutMethod !== 'string' || !allowedPayouts.includes(payoutMethod)) {
        res.status(400).json({ error: 'Método de recebimento inválido.' });
        return;
      }
      if (typeof destinationAccount !== 'string' || destinationAccount.trim().length < 4) {
        res.status(400).json({ error: 'Conta de destino inválida.' });
        return;
      }

      const feePercent = Math.min(25, Math.max(0, Number(store.settings.withdrawalFeePercent || 0)));
      const feeAmount = roundMT((cleanAmount * feePercent) / 100);
      const netPayoutAmount = roundMT(Math.max(0, cleanAmount - feeAmount));

      const withdrawalId = makeId('WDR');
      const opRef = `OP-${withdrawalId.slice(-8)}`;
      const nowIso = new Date().toISOString();
      const serverSignature = signOperationPayload([
        ctx.uid,
        'withdrawal_request',
        withdrawalId,
        cleanAmount.toFixed(2),
        nowIso,
      ]);

      ctx.user.availableBalance = roundMT(ctx.user.availableBalance - cleanAmount);
      ctx.user.pendingWithdrawalBalance = roundMT(ctx.user.pendingWithdrawalBalance + cleanAmount);
      ctx.user.activeOperationId = withdrawalId;
      ctx.user.updatedAt = nowIso;

      store.withdrawals[withdrawalId] = {
        id: withdrawalId,
        userId: ctx.uid,
        userEmail: ctx.phone || ctx.email || ctx.user.referralCode,
        amount: cleanAmount,
        feeAmount,
        netPayoutAmount,
        payoutMethod: payoutMethod as StoredWithdrawal['payoutMethod'],
        destinationAccount: destinationAccount.trim().slice(0, 120),
        operationReference: opRef,
        status: 'pending',
        reviewedBy: '',
        reviewNote: '',
        createdAt: nowIso,
        updatedAt: nowIso,
      };

      store.ledgerTransactions.unshift({
        id: makeId('TX'),
        userId: ctx.uid,
        type: 'withdrawal_request',
        amount: cleanAmount,
        direction: 'debit',
        reference: opRef,
        description: `Pedido de levantamento via ${payoutMethod.toUpperCase()}`,
        relatedDocId: withdrawalId,
        createdAt: nowIso,
      });

      store.auditLogs.unshift({
        id: makeId('AUD'),
        actorUid: ctx.uid,
        actorEmail: ctx.phone || ctx.email,
        actorRole: ctx.role,
        action: 'withdrawal_requested',
        targetCollection: 'withdrawals',
        targetId: withdrawalId,
        summary: `Levantamento solicitado: ${cleanAmount} MT (${payoutMethod})`,
        serverSignature,
        createdAt: nowIso,
      });

      saveStore(store);
      res.status(201).json({ withdrawalId });
    } catch (err) {
      sendAuthError(res, err);
    }
  });

  app.post('/api/support/tickets', async (req, res) => {
    try {
      const ctx = await authenticateRequest(req);
      const { subject, category, message } = req.body as {
        subject?: unknown;
        category?: unknown;
        message?: unknown;
      };
      if (typeof subject !== 'string' || subject.trim().length < 2) {
        res.status(400).json({ error: 'Assunto obrigatório.' });
        return;
      }
      if (typeof message !== 'string' || message.trim().length < 2) {
        res.status(400).json({ error: 'Mensagem obrigatória.' });
        return;
      }
      const allowedCats = ['deposits', 'withdrawals', 'contracts', 'account', 'technical'];
      const cleanCat =
        typeof category === 'string' && allowedCats.includes(category)
          ? (category as StoredTicket['category'])
          : 'account';

      const ticketId = makeId('SUP');
      const nowIso = new Date().toISOString();
      store.supportTickets[ticketId] = {
        id: ticketId,
        userId: ctx.uid,
        userEmail: ctx.phone || ctx.email || ctx.user.referralCode,
        subject: subject.trim().slice(0, 140),
        category: cleanCat,
        message: message.trim().slice(0, 1000),
        status: 'open',
        adminReply: '',
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      saveStore(store);
      res.status(201).json({ ticketId });
    } catch (err) {
      sendAuthError(res, err);
    }
  });

  app.post('/api/support/notifications/:id/read', async (req, res) => {
    try {
      const ctx = await authenticateRequest(req);
      const notif = store.notifications[req.params.id];
      if (!notif || (notif.userId !== ctx.uid && !ctx.isAdmin)) {
        res.status(404).json({ error: 'Notificação não encontrada.' });
        return;
      }
      notif.read = true;
      notif.updatedAt = new Date().toISOString();
      saveStore(store);
      res.json({ ok: true });
    } catch (err) {
      sendAuthError(res, err);
    }
  });

  // ---------------------------------------------------------------------------
  // Payment Provider Endpoints (Unified Auth)
  // ---------------------------------------------------------------------------

  app.get('/api/payments/providers', (_req, res) => {
    const s = store.settings;
    res.json({
      providers: [
        {
          id: 'mpesa',
          name: 'M-PESA',
          mode: process.env.MPESA_PROVIDER_API_KEY
            ? 'live_configured'
            : 'awaiting_provider_credentials',
          supportsWebhook: Boolean(process.env.MPESA_PUBLIC_KEY),
          merchantAccount: s.mpesaAccount,
          merchantAccountName: s.mpesaAccountName,
        },
        {
          id: 'emola',
          name: 'Movitel',
          mode: process.env.EMOLA_PARTNER_ID
            ? 'live_configured'
            : 'awaiting_provider_credentials',
          supportsWebhook: Boolean(process.env.EMOLA_WEBHOOK_SECRET),
          merchantAccount: s.emolaAccount,
          merchantAccountName: s.emolaAccountName,
        },
        {
          id: 'bank_transfer',
          name: 'Transferência Bancária / IBAN',
          mode: 'manual_audit_verification',
          supportsWebhook: false,
          merchantAccount: s.bankIban,
          merchantAccountName: 'INDUSTRY VIP Corporate',
        },
        {
          id: 'card_gateway',
          name: 'Gateway Bancário Internacional',
          mode: process.env.CARD_GATEWAY_WEBHOOK_SECRET
            ? 'live_configured'
            : 'awaiting_provider_credentials',
          supportsWebhook: Boolean(process.env.CARD_GATEWAY_WEBHOOK_SECRET),
          merchantAccount: 'Gateway Autorizado',
          merchantAccountName: 'INDUSTRY VIP Gateway',
        },
      ],
    });
  });

  app.post('/api/payments/initiate', async (req, res) => {
    try {
      const caller = await authenticateRequest(req);
      const { amount, paymentMethod, transactionReference } = req.body as {
        amount?: unknown;
        paymentMethod?: unknown;
        transactionReference?: unknown;
      };

      const numericAmount = typeof amount === 'number' ? amount : Number(amount);
      if (!Number.isFinite(numericAmount) || numericAmount <= 0 || numericAmount > 10_000_000) {
        res.status(400).json({ error: 'Montante de depósito inválido.' });
        return;
      }

      const allowedMethods = ['mpesa', 'emola', 'bank_transfer', 'card_gateway'];
      if (typeof paymentMethod !== 'string' || !allowedMethods.includes(paymentMethod)) {
        res.status(400).json({ error: 'Método de pagamento inválido.' });
        return;
      }

      if (
        typeof transactionReference !== 'string' ||
        transactionReference.trim().length < 4 ||
        transactionReference.trim().length > 80
      ) {
        res.status(400).json({
          error: 'Referência da transação deve ter entre 4 e 80 caracteres.',
        });
        return;
      }

      const depositId = makeId('DEP');
      const issuedAt = new Date().toISOString();
      const intentHash = signOperationPayload([
        caller.uid,
        depositId,
        numericAmount.toFixed(2),
        paymentMethod,
        transactionReference.trim(),
        issuedAt,
      ]);

      res.json({
        depositId,
        intentHash,
        issuedAt,
        verificationMode: 'awaiting_provider_or_admin_validation',
      });
    } catch (error) {
      sendAuthError(res, error);
    }
  });

  app.post('/api/payments/webhook/:provider', (req, res) => {
    const provider = req.params.provider;
    const secretMap: Record<string, string | undefined> = {
      mpesa: process.env.MPESA_PUBLIC_KEY,
      emola: process.env.EMOLA_WEBHOOK_SECRET,
      card_gateway: process.env.CARD_GATEWAY_WEBHOOK_SECRET,
    };

    const secret = secretMap[provider];
    if (!secret) {
      res.status(503).json({
        error: 'Provedor não configurado neste ambiente. Utilize validação administrativa segura.',
      });
      return;
    }

    const signatureHeader = req.headers['x-webhook-signature'];
    if (typeof signatureHeader !== 'string' || !signatureHeader) {
      res.status(401).json({ error: 'Assinatura do webhook em falta.' });
      return;
    }

    const expected = crypto
      .createHmac('sha256', secret)
      .update(JSON.stringify(req.body || {}))
      .digest('hex');

    const providedBuf = Buffer.from(signatureHeader, 'utf8');
    const expectedBuf = Buffer.from(expected, 'utf8');
    if (providedBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(providedBuf, expectedBuf)) {
      res.status(401).json({ error: 'Assinatura criptográfica inválida.' });
      return;
    }

    res.json({ received: true, provider, verified: true });
  });

  app.post('/api/finance/validate-operation', async (req, res) => {
    try {
      const caller = await authenticateRequest(req);
      const { operationType, targetId, amount } = req.body as {
        operationType?: unknown;
        targetId?: unknown;
        amount?: unknown;
      };

      const allowedOps = [
        'purchase',
        'withdrawal_request',
        'admin_deposit_confirm',
        'admin_payout',
        'admin_lease_revenue',
      ];
      if (typeof operationType !== 'string' || !allowedOps.includes(operationType)) {
        res.status(400).json({ error: 'Tipo de operação inválido.' });
        return;
      }

      if (typeof targetId !== 'string' || targetId.length < 2 || targetId.length > 128) {
        res.status(400).json({ error: 'Identificador de destino inválido.' });
        return;
      }

      const numericAmount = typeof amount === 'number' ? amount : Number(amount);
      if (!Number.isFinite(numericAmount) || numericAmount <= 0 || numericAmount > 10_000_000) {
        res.status(400).json({ error: 'Valor operacional inválido.' });
        return;
      }

      const validatedAt = new Date().toISOString();
      const serverSignature = signOperationPayload([
        caller.uid,
        operationType,
        targetId,
        numericAmount.toFixed(2),
        validatedAt,
      ]);

      res.json({
        validated: true,
        actorUid: caller.uid,
        validatedAt,
        serverSignature,
      });
    } catch (error) {
      sendAuthError(res, error);
    }
  });

  // ---------------------------------------------------------------------------
  // Administrative Protected API Endpoints
  // ---------------------------------------------------------------------------

  app.get('/api/admin/overview', async (req, res) => {
    try {
      await requireAdmin(req);
      const byCreatedDesc = <T extends { createdAt: string }>(arr: T[]) =>
        arr.sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt)).slice(0, 300);

      res.json({
        users: byCreatedDesc(Object.values(store.users).map(sanitizeUser)),
        deposits: byCreatedDesc(Object.values(store.deposits)),
        withdrawals: byCreatedDesc(Object.values(store.withdrawals)),
        contracts: byCreatedDesc(Object.values(store.contracts)),
        companyLedger: [...store.companyLedger].slice(0, 300),
        auditLogs: [...store.auditLogs].slice(0, 300),
        tickets: byCreatedDesc(Object.values(store.supportTickets)),
        teamMembers: [...store.teamMembers].slice(0, 500),
        settings: store.settings,
      });
    } catch (err) {
      sendAuthError(res, err);
    }
  });

  app.post('/api/admin/settings', async (req, res) => {
    try {
      const ctx = await requireAdmin(req);
      const body = req.body as Partial<StoredPlatformSettings>;
      const nowIso = new Date().toISOString();

      if (typeof body.mpesaAccount === 'string') {
        store.settings.mpesaAccount = body.mpesaAccount.trim().slice(0, 120);
      }
      if (typeof body.mpesaAccountName === 'string') {
        store.settings.mpesaAccountName = body.mpesaAccountName.trim().slice(0, 120);
      }
      if (typeof body.emolaAccount === 'string') {
        store.settings.emolaAccount = body.emolaAccount.trim().slice(0, 120);
      }
      if (typeof body.emolaAccountName === 'string') {
        store.settings.emolaAccountName = body.emolaAccountName.trim().slice(0, 120);
      }
      if (typeof body.bankIban === 'string') {
        store.settings.bankIban = body.bankIban.trim().slice(0, 120);
      }
      if (body.minDeposit !== undefined) {
        const minDep = Number(body.minDeposit);
        if (Number.isFinite(minDep) && minDep >= 10 && minDep <= 100000) {
          store.settings.minDeposit = roundMT(minDep);
        }
      }
      if (body.minWithdrawal !== undefined) {
        const minWd = Number(body.minWithdrawal);
        if (Number.isFinite(minWd) && minWd >= 10 && minWd <= 100000) {
          store.settings.minWithdrawal = roundMT(minWd);
        }
      }
      if (body.withdrawalFeePercent !== undefined) {
        const fee = Number(body.withdrawalFeePercent);
        if (Number.isFinite(fee) && fee >= 0 && fee <= 25) {
          store.settings.withdrawalFeePercent = roundMT(fee);
        }
      }
      if (typeof body.withdrawalHours === 'string' && body.withdrawalHours.trim()) {
        store.settings.withdrawalHours = body.withdrawalHours.trim().slice(0, 200);
      }
      if (typeof body.welcomeNotice === 'string' && body.welcomeNotice.trim()) {
        store.settings.welcomeNotice = body.welcomeNotice.trim().slice(0, 1000);
      }
      if (typeof body.supportContact === 'string' && body.supportContact.trim()) {
        store.settings.supportContact = body.supportContact.trim().slice(0, 300);
      }
      store.settings.updatedAt = nowIso;

      store.auditLogs.unshift({
        id: makeId('AUD'),
        actorUid: ctx.uid,
        actorEmail: ctx.email || ctx.phone,
        actorRole: 'admin',
        action: 'admin_update_settings',
        targetCollection: 'settings',
        targetId: 'platform',
        summary: `Configurações operacionais e contas de pagamento atualizadas.`,
        serverSignature: signOperationPayload([ctx.uid, 'admin_settings', nowIso]),
        createdAt: nowIso,
      });

      saveStore(store);
      res.json({ settings: store.settings });
    } catch (err) {
      sendAuthError(res, err);
    }
  });

  app.post('/api/admin/catalog/seed', async (req, res) => {
    try {
      const ctx = await requireAdmin(req);
      store.products = buildSeededProducts();
      const nowIso = new Date().toISOString();
      store.auditLogs.unshift({
        id: makeId('AUD'),
        actorUid: ctx.uid,
        actorEmail: ctx.email || ctx.phone,
        actorRole: 'admin',
        action: 'seed_vip_catalog',
        targetCollection: 'products',
        targetId: 'all-7-vip-products',
        summary: 'Catálogo oficial VIP (7 produtos, incluindo VIP Especial com 30 unidades) inicializado.',
        serverSignature: 'admin-catalog-init',
        createdAt: nowIso,
      });
      saveStore(store);
      res.json({ ok: true });
    } catch (err) {
      sendAuthError(res, err);
    }
  });

  app.post('/api/admin/products/:id', async (req, res) => {
    try {
      const ctx = await requireAdmin(req);
      const prod = store.products[req.params.id];
      if (!prod) {
        res.status(404).json({ error: 'Produto não encontrado.' });
        return;
      }
      const { price, projectedDailyRevenue, durationDays, availableUnits, totalUnits, active, name, nameEn } =
        req.body as {
          price: number;
          projectedDailyRevenue: number;
          durationDays: number;
          availableUnits: number;
          totalUnits: number;
          active: boolean;
          name?: string;
          nameEn?: string;
        };
      const nowIso = new Date().toISOString();
      prod.price = roundMT(Number(price));
      prod.projectedDailyRevenue = roundMT(Number(projectedDailyRevenue));
      prod.durationDays = Math.max(1, Math.round(Number(durationDays)));
      prod.availableUnits = Math.max(0, Math.round(Number(availableUnits)));
      prod.totalUnits = Math.max(0, Math.round(Number(totalUnits)));
      prod.active = Boolean(active);
      if (typeof name === 'string' && name.trim()) prod.name = name.trim().slice(0, 120);
      if (typeof nameEn === 'string' && nameEn.trim()) prod.nameEn = nameEn.trim().slice(0, 120);
      prod.updatedAt = nowIso;

      store.auditLogs.unshift({
        id: makeId('AUD'),
        actorUid: ctx.uid,
        actorEmail: ctx.email || ctx.phone,
        actorRole: 'admin',
        action: 'admin_update_product',
        targetCollection: 'products',
        targetId: prod.id,
        summary: `Produto ${prod.id} atualizado: ${prod.price} MT, receita ${prod.projectedDailyRevenue} MT/dia, stock ${prod.availableUnits}/${prod.totalUnits}, ativo=${prod.active}`,
        serverSignature: 'admin-product-update',
        createdAt: nowIso,
      });
      saveStore(store);
      res.json({ ok: true });
    } catch (err) {
      sendAuthError(res, err);
    }
  });

  app.post('/api/admin/deposits/:id/confirm', async (req, res) => {
    try {
      const ctx = await requireAdmin(req);
      const deposit = store.deposits[req.params.id];
      if (!deposit) {
        res.status(404).json({ error: 'Registo de depósito inexistente.' });
        return;
      }
      if (deposit.status !== 'pending') {
        res.status(400).json({ error: 'Este depósito já foi processado.' });
        return;
      }
      const user = store.users[deposit.userId];
      if (!user) {
        res.status(404).json({ error: 'Utilizador inexistente.' });
        return;
      }
      const { reviewNote } = req.body as { reviewNote?: string };
      const nowIso = new Date().toISOString();

      deposit.status = 'confirmed';
      deposit.providerStatus = 'admin_verified';
      deposit.reviewedBy = ctx.uid;
      deposit.reviewNote = (reviewNote || 'Depósito validado pelo departamento financeiro.').slice(
        0,
        300
      );
      deposit.updatedAt = nowIso;

      user.availableBalance = roundMT(user.availableBalance + deposit.amount);
      user.totalDeposited = roundMT(user.totalDeposited + deposit.amount);
      user.updatedAt = nowIso;

      store.ledgerTransactions.unshift({
        id: makeId('TX'),
        userId: deposit.userId,
        type: 'deposit_confirmed',
        amount: deposit.amount,
        direction: 'credit',
        reference: deposit.transactionReference,
        description: `Depósito confirmado (${deposit.paymentMethod.toUpperCase()})`,
        relatedDocId: deposit.id,
        createdAt: nowIso,
      });

      const notifId = makeId('NTF');
      store.notifications[notifId] = {
        id: notifId,
        userId: deposit.userId,
        title: 'Depósito confirmado',
        message: `O seu depósito de ${deposit.amount.toFixed(2)} MT (${deposit.transactionReference}) foi confirmado e creditado no saldo disponível.`,
        category: 'finance',
        read: false,
        createdAt: nowIso,
        updatedAt: nowIso,
      };

      store.auditLogs.unshift({
        id: makeId('AUD'),
        actorUid: ctx.uid,
        actorEmail: ctx.email || ctx.phone,
        actorRole: 'admin',
        action: 'admin_confirm_deposit',
        targetCollection: 'deposits',
        targetId: deposit.id,
        summary: `Depósito ${deposit.id} confirmado (${deposit.amount} MT) para ${deposit.userEmail}`,
        serverSignature: signOperationPayload([ctx.uid, 'admin_deposit_confirm', deposit.id, nowIso]),
        createdAt: nowIso,
      });

      saveStore(store);
      res.json({ ok: true });
    } catch (err) {
      sendAuthError(res, err);
    }
  });

  app.post('/api/admin/deposits/:id/reject', async (req, res) => {
    try {
      const ctx = await requireAdmin(req);
      const deposit = store.deposits[req.params.id];
      if (!deposit) {
        res.status(404).json({ error: 'Registo de depósito inexistente.' });
        return;
      }
      if (deposit.status !== 'pending') {
        res.status(400).json({ error: 'Este depósito já foi processado.' });
        return;
      }
      const { reviewNote } = req.body as { reviewNote?: string };
      const nowIso = new Date().toISOString();

      deposit.status = 'rejected';
      deposit.providerStatus = 'rejected';
      deposit.reviewedBy = ctx.uid;
      deposit.reviewNote = (reviewNote || 'Comprovativo ou referência não validada.').slice(0, 300);
      deposit.updatedAt = nowIso;

      const notifId = makeId('NTF');
      store.notifications[notifId] = {
        id: notifId,
        userId: deposit.userId,
        title: 'Depósito rejeitado',
        message: `O pedido de depósito ${deposit.transactionReference} foi rejeitado. Motivo: ${deposit.reviewNote}`,
        category: 'finance',
        read: false,
        createdAt: nowIso,
        updatedAt: nowIso,
      };

      store.auditLogs.unshift({
        id: makeId('AUD'),
        actorUid: ctx.uid,
        actorEmail: ctx.email || ctx.phone,
        actorRole: 'admin',
        action: 'admin_reject_deposit',
        targetCollection: 'deposits',
        targetId: deposit.id,
        summary: `Depósito ${deposit.id} rejeitado: ${deposit.reviewNote}`,
        serverSignature: 'admin-reject',
        createdAt: nowIso,
      });

      saveStore(store);
      res.json({ ok: true });
    } catch (err) {
      sendAuthError(res, err);
    }
  });

  app.post('/api/admin/withdrawals/:id/process', async (req, res) => {
    try {
      const ctx = await requireAdmin(req);
      const withdrawal = store.withdrawals[req.params.id];
      if (!withdrawal) {
        res.status(404).json({ error: 'Pedido de levantamento não encontrado.' });
        return;
      }
      const user = store.users[withdrawal.userId];
      if (!user) {
        res.status(404).json({ error: 'Utilizador inexistente.' });
        return;
      }
      if (withdrawal.status === 'paid' || withdrawal.status === 'rejected') {
        res.status(400).json({ error: 'Este pedido já atingiu um estado final.' });
        return;
      }
      const { nextStatus, reviewNote } = req.body as {
        nextStatus?: 'approved' | 'paid' | 'rejected';
        reviewNote?: string;
      };
      if (nextStatus !== 'approved' && nextStatus !== 'paid' && nextStatus !== 'rejected') {
        res.status(400).json({ error: 'Estado inválido.' });
        return;
      }

      const nowIso = new Date().toISOString();
      withdrawal.status = nextStatus;
      withdrawal.reviewedBy = ctx.uid;
      withdrawal.reviewNote = (reviewNote || '').slice(0, 300);
      withdrawal.updatedAt = nowIso;

      if (nextStatus === 'paid') {
        user.pendingWithdrawalBalance = Math.max(
          0,
          roundMT(user.pendingWithdrawalBalance - withdrawal.amount)
        );
        user.totalWithdrawn = roundMT(user.totalWithdrawn + withdrawal.amount);
        user.updatedAt = nowIso;
        store.ledgerTransactions.unshift({
          id: makeId('TX'),
          userId: withdrawal.userId,
          type: 'withdrawal_paid',
          amount: withdrawal.amount,
          direction: 'debit',
          reference: withdrawal.operationReference,
          description: `Levantamento pago via ${withdrawal.payoutMethod.toUpperCase()}`,
          relatedDocId: withdrawal.id,
          createdAt: nowIso,
        });
      } else if (nextStatus === 'rejected') {
        user.availableBalance = roundMT(user.availableBalance + withdrawal.amount);
        user.pendingWithdrawalBalance = Math.max(
          0,
          roundMT(user.pendingWithdrawalBalance - withdrawal.amount)
        );
        user.updatedAt = nowIso;
        store.ledgerTransactions.unshift({
          id: makeId('TX'),
          userId: withdrawal.userId,
          type: 'withdrawal_rejected',
          amount: withdrawal.amount,
          direction: 'credit',
          reference: withdrawal.operationReference,
          description: 'Levantamento rejeitado — valor restituído ao saldo',
          relatedDocId: withdrawal.id,
          createdAt: nowIso,
        });
      }

      const notifId = makeId('NTF');
      store.notifications[notifId] = {
        id: notifId,
        userId: withdrawal.userId,
        title: `Levantamento ${nextStatus === 'paid' ? 'pago' : nextStatus === 'approved' ? 'aprovado' : 'rejeitado'}`,
        message: `Pedido ${withdrawal.operationReference} (${withdrawal.amount.toFixed(2)} MT): estado atualizado para ${nextStatus.toUpperCase()}.`,
        category: 'finance',
        read: false,
        createdAt: nowIso,
        updatedAt: nowIso,
      };

      store.auditLogs.unshift({
        id: makeId('AUD'),
        actorUid: ctx.uid,
        actorEmail: ctx.email || ctx.phone,
        actorRole: 'admin',
        action: `admin_withdrawal_${nextStatus}`,
        targetCollection: 'withdrawals',
        targetId: withdrawal.id,
        summary: `Levantamento ${withdrawal.id} atualizado para ${nextStatus} (${withdrawal.amount} MT)`,
        serverSignature: signOperationPayload([ctx.uid, 'admin_payout', withdrawal.id, nowIso]),
        createdAt: nowIso,
      });

      saveStore(store);
      res.json({ ok: true });
    } catch (err) {
      sendAuthError(res, err);
    }
  });

  app.post('/api/admin/contracts/:id', async (req, res) => {
    try {
      const ctx = await requireAdmin(req);
      const contract = store.contracts[req.params.id];
      if (!contract) {
        res.status(404).json({ error: 'Contrato não encontrado.' });
        return;
      }
      const user = store.users[contract.userId];
      if (!user) {
        res.status(404).json({ error: 'Utilizador do contrato não encontrado.' });
        return;
      }
      const { status, leaseReference, creditAmount } = req.body as {
        status: StoredContract['status'];
        leaseReference: string;
        creditAmount: number;
      };
      const cleanCredit = roundMT(Math.max(0, Number(creditAmount || 0)));
      const cleanLeaseRef = (leaseReference || '').trim().slice(0, 120);
      if (cleanCredit > 0 && cleanLeaseRef.length < 3) {
        res.status(400).json({
          error:
            'É obrigatório associar uma referência de contrato de aluguer comprovado antes de distribuir receitas reais.',
        });
        return;
      }

      const nowIso = new Date().toISOString();
      contract.status = status;
      contract.leaseReference = cleanLeaseRef;
      contract.leaseVerificationStatus =
        cleanLeaseRef.length >= 3 ? 'verified_lease' : 'awaiting_lease_proof';
      contract.realizedRevenue = roundMT(contract.realizedRevenue + cleanCredit);
      contract.updatedAt = nowIso;

      if (cleanCredit > 0) {
        user.availableBalance = roundMT(user.availableBalance + cleanCredit);
        user.totalEarned = roundMT(user.totalEarned + cleanCredit);
        user.updatedAt = nowIso;

        store.ledgerTransactions.unshift({
          id: makeId('TX'),
          userId: contract.userId,
          type: 'revenue_payout',
          amount: cleanCredit,
          direction: 'credit',
          reference: cleanLeaseRef,
          description: `Receita real de aluguer — ${contract.productCode} (${contract.id})`,
          relatedDocId: contract.id,
          createdAt: nowIso,
        });

        const notifId = makeId('NTF');
        store.notifications[notifId] = {
          id: notifId,
          userId: contract.userId,
          title: 'Receita real creditada',
          message: `Recebeu ${cleanCredit.toFixed(2)} MT referente ao contrato de aluguer ${cleanLeaseRef} (${contract.productCode}).`,
          category: 'contract',
          read: false,
          createdAt: nowIso,
          updatedAt: nowIso,
        };
      }

      store.auditLogs.unshift({
        id: makeId('AUD'),
        actorUid: ctx.uid,
        actorEmail: ctx.email || ctx.phone,
        actorRole: 'admin',
        action: cleanCredit > 0 ? 'admin_distribute_real_revenue' : 'admin_update_contract',
        targetCollection: 'contracts',
        targetId: contract.id,
        summary: `Contrato ${contract.id} -> ${status}; Ref: ${cleanLeaseRef || 'N/A'}; Receita creditada: ${cleanCredit} MT`,
        serverSignature: signOperationPayload([ctx.uid, 'admin_lease_revenue', contract.id, nowIso]),
        createdAt: nowIso,
      });

      saveStore(store);
      res.json({ ok: true });
    } catch (err) {
      sendAuthError(res, err);
    }
  });

  app.post('/api/admin/contracts/batch-distribute', async (req, res) => {
    try {
      const ctx = await requireAdmin(req);
      const { leaseReference, contractIds, mode, fixedAmount } = req.body as {
        leaseReference?: string;
        contractIds?: string[];
        mode?: 'projected_daily' | 'fixed_amount';
        fixedAmount?: number;
      };
      const cleanLeaseRef = (leaseReference || '').trim().slice(0, 120);
      if (cleanLeaseRef.length < 3) {
        res.status(400).json({
          error: 'Informe uma referência de contrato de aluguer comprovado (mín. 3 caracteres).',
        });
        return;
      }

      const targets = Object.values(store.contracts).filter((c) => {
        if (contractIds && contractIds.length > 0) {
          return contractIds.includes(c.id) && (c.status === 'active' || c.status === 'pending_activation');
        }
        return c.status === 'active';
      });

      if (targets.length === 0) {
        res.status(400).json({ error: 'Nenhum contrato ativo encontrado para distribuição.' });
        return;
      }

      const nowIso = new Date().toISOString();
      let totalCredited = 0;
      let count = 0;

      for (const contract of targets) {
        const user = store.users[contract.userId];
        if (!user) continue;
        const credit =
          mode === 'fixed_amount'
            ? roundMT(Math.max(0, Number(fixedAmount || 0)))
            : roundMT(Math.max(0, Number(contract.projectedDailyRevenue || 0)));
        if (credit <= 0) continue;

        contract.status = 'active';
        contract.leaseReference = cleanLeaseRef;
        contract.leaseVerificationStatus = 'verified_lease';
        contract.realizedRevenue = roundMT(contract.realizedRevenue + credit);
        contract.updatedAt = nowIso;

        user.availableBalance = roundMT(user.availableBalance + credit);
        user.totalEarned = roundMT(user.totalEarned + credit);
        user.updatedAt = nowIso;

        store.ledgerTransactions.unshift({
          id: makeId('TX'),
          userId: contract.userId,
          type: 'revenue_payout',
          amount: credit,
          direction: 'credit',
          reference: cleanLeaseRef,
          description: `Receita real de aluguer em lote — ${contract.productCode}`,
          relatedDocId: contract.id,
          createdAt: nowIso,
        });

        const notifId = makeId('NTF');
        store.notifications[notifId] = {
          id: notifId,
          userId: contract.userId,
          title: 'Receita real creditada',
          message: `Recebeu ${credit.toFixed(2)} MT referente ao equipamento ${contract.productCode} (${cleanLeaseRef}).`,
          category: 'contract',
          read: false,
          createdAt: nowIso,
          updatedAt: nowIso,
        };

        totalCredited = roundMT(totalCredited + credit);
        count += 1;
      }

      store.auditLogs.unshift({
        id: makeId('AUD'),
        actorUid: ctx.uid,
        actorEmail: ctx.email || ctx.phone,
        actorRole: 'admin',
        action: 'admin_batch_distribute_revenue',
        targetCollection: 'contracts',
        targetId: cleanLeaseRef,
        summary: `Distribuição em lote (${count} contratos, ${totalCredited.toFixed(2)} MT) · Ref: ${cleanLeaseRef}`,
        serverSignature: signOperationPayload([ctx.uid, 'batch_distribute', cleanLeaseRef, totalCredited.toFixed(2), nowIso]),
        createdAt: nowIso,
      });

      saveStore(store);
      res.json({ count, totalCredited });
    } catch (err) {
      sendAuthError(res, err);
    }
  });

  app.post('/api/admin/company-ledger', async (req, res) => {
    try {
      const ctx = await requireAdmin(req);
      const { kind, category, amount, description, leaseReference } = req.body as {
        kind: 'revenue' | 'expense';
        category: string;
        amount: number;
        description: string;
        leaseReference: string;
      };
      const entryId = makeId('CMP');
      const nowIso = new Date().toISOString();
      const cleanAmount = roundMT(Number(amount));
      if (!Number.isFinite(cleanAmount) || cleanAmount <= 0) {
        res.status(400).json({ error: 'Montante inválido.' });
        return;
      }
      store.companyLedger.unshift({
        id: entryId,
        kind: kind === 'expense' ? 'expense' : 'revenue',
        category: (category || '').trim().slice(0, 80),
        amount: cleanAmount,
        description: (description || '').trim().slice(0, 300),
        leaseReference: (leaseReference || '').trim().slice(0, 120),
        recordedBy: ctx.uid,
        createdAt: nowIso,
      });
      store.auditLogs.unshift({
        id: makeId('AUD'),
        actorUid: ctx.uid,
        actorEmail: ctx.email || ctx.phone,
        actorRole: 'admin',
        action: `admin_company_${kind}`,
        targetCollection: 'companyLedger',
        targetId: entryId,
        summary: `${kind === 'revenue' ? 'Receita' : 'Despesa'} corporativa: ${cleanAmount} MT (${category})`,
        serverSignature: 'admin-company-ledger',
        createdAt: nowIso,
      });
      saveStore(store);
      res.json({ ok: true });
    } catch (err) {
      sendAuthError(res, err);
    }
  });

  app.post('/api/admin/users/:uid/status', async (req, res) => {
    try {
      const ctx = await requireAdmin(req);
      const target = store.users[req.params.uid];
      if (!target) {
        res.status(404).json({ error: 'Utilizador não encontrado.' });
        return;
      }
      if (target.email === BOOTSTRAPPED_ADMIN_EMAIL) {
        res.status(400).json({ error: 'Não é permitido suspender o administrador principal.' });
        return;
      }
      const { nextStatus } = req.body as { nextStatus: 'active' | 'suspended' };
      const nowIso = new Date().toISOString();
      target.accountStatus = nextStatus === 'suspended' ? 'suspended' : 'active';
      target.updatedAt = nowIso;
      store.auditLogs.unshift({
        id: makeId('AUD'),
        actorUid: ctx.uid,
        actorEmail: ctx.email || ctx.phone,
        actorRole: 'admin',
        action: 'admin_toggle_user_status',
        targetCollection: 'users',
        targetId: target.uid,
        summary: `Conta ${target.phone || target.email} alterada para ${target.accountStatus}`,
        serverSignature: 'admin-user-status',
        createdAt: nowIso,
      });
      saveStore(store);
      res.json({ ok: true });
    } catch (err) {
      sendAuthError(res, err);
    }
  });

  app.post('/api/admin/users/:uid/adjust-balance', async (req, res) => {
    try {
      const ctx = await requireAdmin(req);
      const target = store.users[req.params.uid];
      if (!target) {
        res.status(404).json({ error: 'Utilizador não encontrado.' });
        return;
      }
      const { direction, amount, reason } = req.body as {
        direction?: 'credit' | 'debit';
        amount?: number;
        reason?: string;
      };
      const numericAmount = roundMT(Number(amount));
      const cleanReason = (reason || '').trim().slice(0, 240);
      if (!Number.isFinite(numericAmount) || numericAmount <= 0 || numericAmount > 10_000_000) {
        res.status(400).json({ error: 'Montante inválido para ajuste.' });
        return;
      }
      if (cleanReason.length < 3) {
        res.status(400).json({ error: 'Indique um motivo claro para o ajuste de saldo.' });
        return;
      }
      if (direction === 'debit' && numericAmount > target.availableBalance) {
        res.status(400).json({ error: 'O débito não pode exceder o saldo disponível do utilizador.' });
        return;
      }

      const nowIso = new Date().toISOString();
      const adjId = makeId('ADJ');
      if (direction === 'debit') {
        target.availableBalance = roundMT(target.availableBalance - numericAmount);
      } else {
        target.availableBalance = roundMT(target.availableBalance + numericAmount);
      }
      target.updatedAt = nowIso;

      store.ledgerTransactions.unshift({
        id: makeId('TX'),
        userId: target.uid,
        type: 'admin_adjustment',
        amount: numericAmount,
        direction: direction === 'debit' ? 'debit' : 'credit',
        reference: adjId,
        description: `Ajuste administrativo: ${cleanReason}`,
        relatedDocId: adjId,
        createdAt: nowIso,
      });

      const notifId = makeId('NTF');
      store.notifications[notifId] = {
        id: notifId,
        userId: target.uid,
        title: direction === 'debit' ? 'Ajuste de saldo (débito)' : 'Ajuste de saldo (crédito)',
        message: `${direction === 'debit' ? '-' : '+'}${numericAmount.toFixed(2)} MT. Motivo: ${cleanReason}`,
        category: 'finance',
        read: false,
        createdAt: nowIso,
        updatedAt: nowIso,
      };

      store.auditLogs.unshift({
        id: makeId('AUD'),
        actorUid: ctx.uid,
        actorEmail: ctx.email || ctx.phone,
        actorRole: 'admin',
        action: 'admin_adjust_user_balance',
        targetCollection: 'users',
        targetId: target.uid,
        summary: `${direction === 'debit' ? 'Débito' : 'Crédito'} de ${numericAmount.toFixed(2)} MT em ${target.phone || target.email}: ${cleanReason}`,
        serverSignature: signOperationPayload([ctx.uid, 'adjust_balance', target.uid, numericAmount.toFixed(2), nowIso]),
        createdAt: nowIso,
      });

      saveStore(store);
      res.json({ ok: true });
    } catch (err) {
      sendAuthError(res, err);
    }
  });

  app.post('/api/admin/users/:uid/role', async (req, res) => {
    try {
      const ctx = await requireAdmin(req);
      const target = store.users[req.params.uid];
      if (!target) {
        res.status(404).json({ error: 'Utilizador não encontrado.' });
        return;
      }
      const { nextRole } = req.body as { nextRole?: 'user' | 'admin' };
      if (target.email === BOOTSTRAPPED_ADMIN_EMAIL && nextRole !== 'admin') {
        res.status(400).json({ error: 'Não é possível remover o perfil do administrador principal.' });
        return;
      }
      const cleanRole = nextRole === 'admin' ? 'admin' : 'user';
      const nowIso = new Date().toISOString();
      target.role = cleanRole;
      target.updatedAt = nowIso;
      if (cleanRole === 'admin') {
        store.admins[target.uid] = {
          uid: target.uid,
          email: target.email || target.phone,
          createdAt: nowIso,
        };
      } else {
        delete store.admins[target.uid];
      }
      store.auditLogs.unshift({
        id: makeId('AUD'),
        actorUid: ctx.uid,
        actorEmail: ctx.email || ctx.phone,
        actorRole: 'admin',
        action: 'admin_update_role',
        targetCollection: 'users',
        targetId: target.uid,
        summary: `Perfil de ${target.phone || target.email} alterado para ${cleanRole.toUpperCase()}`,
        serverSignature: 'admin-rbac',
        createdAt: nowIso,
      });
      saveStore(store);
      res.json({ ok: true });
    } catch (err) {
      sendAuthError(res, err);
    }
  });

  app.post('/api/admin/users/:uid/grant-admin', async (req, res) => {
    try {
      const ctx = await requireAdmin(req);
      const target = store.users[req.params.uid];
      if (!target) {
        res.status(404).json({ error: 'Utilizador não encontrado.' });
        return;
      }
      const nowIso = new Date().toISOString();
      target.role = 'admin';
      target.updatedAt = nowIso;
      store.admins[target.uid] = {
        uid: target.uid,
        email: target.email || target.phone,
        createdAt: nowIso,
      };
      store.auditLogs.unshift({
        id: makeId('AUD'),
        actorUid: ctx.uid,
        actorEmail: ctx.email || ctx.phone,
        actorRole: 'admin',
        action: 'admin_grant_role',
        targetCollection: 'admins',
        targetId: target.uid,
        summary: `Acesso administrativo concedido a ${target.phone || target.email}`,
        serverSignature: 'admin-rbac',
        createdAt: nowIso,
      });
      saveStore(store);
      res.json({ ok: true });
    } catch (err) {
      sendAuthError(res, err);
    }
  });

  app.post('/api/admin/tickets/:id/reply', async (req, res) => {
    try {
      const ctx = await requireAdmin(req);
      const ticket = store.supportTickets[req.params.id];
      if (!ticket) {
        res.status(404).json({ error: 'Ticket não encontrado.' });
        return;
      }
      const { status, adminReply } = req.body as {
        status: StoredTicket['status'];
        adminReply: string;
      };
      const nowIso = new Date().toISOString();
      ticket.status = status;
      ticket.adminReply = (adminReply || '').trim().slice(0, 1000);
      ticket.updatedAt = nowIso;

      const notifId = makeId('NTF');
      store.notifications[notifId] = {
        id: notifId,
        userId: ticket.userId,
        title: 'Resposta ao pedido de suporte',
        message: `O seu pedido "${ticket.subject}" foi atualizado (${status}).`,
        category: 'system',
        read: false,
        createdAt: nowIso,
        updatedAt: nowIso,
      };

      store.auditLogs.unshift({
        id: makeId('AUD'),
        actorUid: ctx.uid,
        actorEmail: ctx.email || ctx.phone,
        actorRole: 'admin',
        action: 'admin_reply_ticket',
        targetCollection: 'supportTickets',
        targetId: ticket.id,
        summary: `Ticket ${ticket.id} respondido (${status})`,
        serverSignature: 'admin-ticket-reply',
        createdAt: nowIso,
      });

      saveStore(store);
      res.json({ ok: true });
    } catch (err) {
      sendAuthError(res, err);
    }
  });

  app.post('/api/admin/notifications', async (req, res) => {
    try {
      const ctx = await requireAdmin(req);
      const { userId, title, message, category } = req.body as {
        userId: string;
        title: string;
        message: string;
        category: StoredNotification['category'];
      };
      const cleanTitle = (title || '').trim().slice(0, 120);
      const cleanMessage = (message || '').trim().slice(0, 400);
      if (!cleanTitle || !cleanMessage) {
        res.status(400).json({ error: 'Título e mensagem são obrigatórios.' });
        return;
      }
      const nowIso = new Date().toISOString();
      if (userId === 'ALL') {
        const recipients = Object.values(store.users).filter((u) => u.accountStatus === 'active');
        for (const u of recipients) {
          const notifId = makeId('NTF');
          store.notifications[notifId] = {
            id: notifId,
            userId: u.uid,
            title: cleanTitle,
            message: cleanMessage,
            category: category || 'system',
            read: false,
            createdAt: nowIso,
            updatedAt: nowIso,
          };
        }
        store.auditLogs.unshift({
          id: makeId('AUD'),
          actorUid: ctx.uid,
          actorEmail: ctx.email || ctx.phone,
          actorRole: 'admin',
          action: 'admin_broadcast_notification',
          targetCollection: 'notifications',
          targetId: 'ALL',
          summary: `Comunicado global enviado para ${recipients.length} contas: ${cleanTitle}`,
          serverSignature: 'admin-notification-broadcast',
          createdAt: nowIso,
        });
      } else {
        const notifId = makeId('NTF');
        store.notifications[notifId] = {
          id: notifId,
          userId,
          title: cleanTitle,
          message: cleanMessage,
          category: category || 'system',
          read: false,
          createdAt: nowIso,
          updatedAt: nowIso,
        };
        store.auditLogs.unshift({
          id: makeId('AUD'),
          actorUid: ctx.uid,
          actorEmail: ctx.email || ctx.phone,
          actorRole: 'admin',
          action: 'admin_send_notification',
          targetCollection: 'notifications',
          targetId: notifId,
          summary: `Notificação enviada para ${userId}: ${cleanTitle}`,
          serverSignature: 'admin-notification',
          createdAt: nowIso,
        });
      }
      saveStore(store);
      res.json({ ok: true });
    } catch (err) {
      sendAuthError(res, err);
    }
  });

  // ---------------------------------------------------------------------------
  // Vite Middleware / Production Static Serving
  // ---------------------------------------------------------------------------

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`INDUSTRY VIP server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start INDUSTRY VIP server:', err);
  process.exit(1);
});
