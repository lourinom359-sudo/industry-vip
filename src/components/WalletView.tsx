import {
  AlertCircle,
  ArrowLeft,
  Check,
  CheckCircle2,
  Copy,
  ShieldAlert,
  X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { formatMT } from '../data/catalog';
import { TRANSLATIONS } from '../i18n/translations';
import { fetchPaymentProviders } from '../services/api';
import { requestWithdrawal, submitDepositIntent } from '../services/firestoreService';
import type {
  DepositRecord,
  LanguageCode,
  LedgerTransaction,
  PaymentMethod,
  PaymentProviderAdapterInfo,
  PayoutMethod,
  PlatformSettings,
  UserAccount,
  WithdrawalRequest,
} from '../types/industry';

export type WalletTab = 'deposit' | 'withdraw' | 'history';

interface WalletViewProps {
  user: UserAccount;
  isEmailVerified: boolean;
  deposits: DepositRecord[];
  withdrawals: WithdrawalRequest[];
  ledger: LedgerTransaction[];
  lang: LanguageCode;
  settings?: PlatformSettings;
  initialTab?: WalletTab;
  onClearInitialTab?: () => void;
  onGoBindAccount: () => void;
  onBack: () => void;
  onRefreshData: () => void;
}

type DepositStep = 'amount' | 'method' | 'order' | 'records';
type WithdrawSubView = 'form' | 'records';

function formatTimestamp(ts?: unknown): string {
  if (!ts) return '—';
  let d: Date | null = null;
  if (typeof ts === 'string') {
    const parsed = Date.parse(ts);
    if (!Number.isNaN(parsed)) d = new Date(parsed);
  } else if (typeof ts === 'object' && ts !== null && 'toDate' in ts) {
    const fn = (ts as { toDate?: () => Date }).toDate;
    if (typeof fn === 'function') d = fn();
  }
  if (!d) return '—';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

export function WalletView({
  user,
  isEmailVerified,
  deposits,
  withdrawals,
  ledger,
  lang,
  settings,
  initialTab,
  onClearInitialTab,
  onGoBindAccount,
  onBack,
  onRefreshData,
}: WalletViewProps) {
  const t = TRANSLATIONS[lang];
  const isPt = lang === 'pt';
  const minDeposit = Math.max(10, Number(settings?.minDeposit || 250));
  const minWithdrawal = Math.max(10, Number(settings?.minWithdrawal || 100));
  const withdrawalFeePercent = Math.max(0, Number(settings?.withdrawalFeePercent || 0));
  const withdrawalHours = settings?.withdrawalHours || 'Segunda a Sexta, 09:00 às 21:00';

  const [tab, setTab] = useState<WalletTab>(initialTab || 'deposit');
  const [providers, setProviders] = useState<PaymentProviderAdapterInfo[]>([]);

  // 3-step Deposit state
  const [depStep, setDepStep] = useState<DepositStep>('amount');
  const [depAmount, setDepAmount] = useState('');
  const [depMethod, setDepMethod] = useState<PaymentMethod>('mpesa');
  const [depPhone, setDepPhone] = useState(user.phone || '');
  const [showPhoneModal, setShowPhoneModal] = useState(false);
  const [showSmsIdModal, setShowSmsIdModal] = useState(false);
  const [depRef, setDepRef] = useState('');
  const [depProof, setDepProof] = useState('');
  const [countdownSec, setCountdownSec] = useState(600);
  const [copiedField, setCopiedField] = useState<string>('');

  // Withdrawal state
  const [wView, setWView] = useState<WithdrawSubView>('form');
  const [wAmount, setWAmount] = useState('');
  const [wMethod, setWMethod] = useState<PayoutMethod>(
    user.boundAccountType === 'Movitel'
      ? 'emola'
      : user.boundAccountType === 'Banco'
      ? 'bank_transfer'
      : 'mpesa'
  );
  const [wAccount, setWAccount] = useState(user.boundAccountNumber || user.phone || '');

  const [historyFilter, setHistoryFilter] = useState<'all' | 'credit' | 'debit'>('all');
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  useEffect(() => {
    if (initialTab) {
      setTab(initialTab);
      setDepStep('amount');
      setWView('form');
      setErrorMsg('');
      setSuccessMsg('');
      onClearInitialTab?.();
    }
  }, [initialTab, onClearInitialTab]);

  useEffect(() => {
    void fetchPaymentProviders().then(setProviders);
  }, []);

  useEffect(() => {
    if (user.boundAccountNumber) {
      setWAccount(user.boundAccountNumber);
      if (user.boundAccountType === 'Movitel') setWMethod('emola');
      else if (user.boundAccountType === 'Banco') setWMethod('bank_transfer');
      else if (user.boundAccountType === 'M-PESA') setWMethod('mpesa');
    }
  }, [user.boundAccountNumber, user.boundAccountType]);

  // Order timer when on Step 3 ('order')
  useEffect(() => {
    if (depStep !== 'order') return;
    setCountdownSec(600);
    const id = window.setInterval(() => {
      setCountdownSec((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(id);
  }, [depStep]);

  const formatCountdown = (sec: number) => {
    const mins = Math.floor(sec / 60);
    const secs = sec % 60;
    return `00:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  };

  function handleCopy(field: string, value: string) {
    void navigator.clipboard.writeText(value);
    setCopiedField(field);
    setTimeout(() => setCopiedField(''), 1800);
  }

  function handleProceedToMethod(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');
    const num = Number(depAmount);
    if (!Number.isFinite(num) || num < minDeposit) {
      setErrorMsg(
        isPt
          ? `O valor mínimo de cada depósito é de ${minDeposit} MZN.`
          : `Minimum deposit amount is ${minDeposit} MZN.`
      );
      return;
    }
    setDepStep('method');
  }

  function handleConfirmPhoneModal(e: React.FormEvent) {
    e.preventDefault();
    if (depPhone.trim().length < 6) {
      setErrorMsg(
        isPt ? 'Por favor, insira um número de telefone válido.' : 'Please enter a valid phone number.'
      );
      return;
    }
    setErrorMsg('');
    setShowPhoneModal(false);
    setDepStep('order');
  }

  async function handleSubmitDepositId(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');
    const num = Number(depAmount);
    if (!Number.isFinite(num) || num <= 0) {
      setErrorMsg(isPt ? 'Montante inválido.' : 'Invalid amount.');
      return;
    }
    if (depRef.trim().length < 4) {
      setErrorMsg(
        isPt
          ? 'Introduza o código ID da transação SMS (mínimo 4 caracteres).'
          : 'Enter the SMS transaction ID (minimum 4 chars).'
      );
      return;
    }

    setBusy(true);
    try {
      const id = await submitDepositIntent({
        amount: num,
        paymentMethod: depMethod,
        transactionReference: depRef.trim(),
        proofReference: `${depPhone ? `Tel: ${depPhone} | ` : ''}${depProof}`.trim(),
      });
      setShowSmsIdModal(false);
      setDepAmount('');
      setDepRef('');
      setDepProof('');
      setDepStep('records');
      setSuccessMsg(
        isPt
          ? `Pedido de depósito ${id} registado. O saldo será creditado apenas após validação verificada do provedor ou administração.`
          : `Deposit request ${id} submitted. Balance updates strictly upon verified provider or admin confirmation.`
      );
      onRefreshData();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : isPt ? 'Erro ao submeter depósito.' : 'Deposit failed.'
      );
    } finally {
      setBusy(false);
    }
  }

  async function handleSubmitWithdrawal(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');
    const num = Number(wAmount);
    if (!Number.isFinite(num) || num < minWithdrawal) {
      setErrorMsg(
        isPt
          ? `O valor mínimo para cada levantamento é de ${minWithdrawal} MZN.`
          : `Minimum withdrawal amount is ${minWithdrawal} MZN.`
      );
      return;
    }
    if (num > user.availableBalance) {
      setErrorMsg(
        isPt
          ? 'Não é permitido levantar acima do saldo efetivamente disponível.'
          : 'Withdrawals cannot exceed your available balance.'
      );
      return;
    }
    if (wAccount.trim().length < 4) {
      setErrorMsg(
        isPt
          ? 'Indique ou vincule a conta de recebimento antes de confirmar.'
          : 'Enter or bind your receiving account first.'
      );
      return;
    }

    setBusy(true);
    try {
      const id = await requestWithdrawal({
        amount: num,
        payoutMethod: wMethod,
        destinationAccount: wAccount.trim(),
      });
      setWAmount('');
      setWView('records');
      setSuccessMsg(
        isPt
          ? `Pedido de levantamento ${id} registado com estado Pendente.`
          : `Withdrawal request ${id} submitted with Pending status.`
      );
      onRefreshData();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : isPt ? 'Erro ao solicitar levantamento.' : 'Withdrawal failed.'
      );
    } finally {
      setBusy(false);
    }
  }

  const activeProviderMeta = providers.find((p) => p.id === depMethod);
  const providerDisplayName =
    depMethod === 'mpesa'
      ? 'M-PESA'
      : depMethod === 'emola'
      ? 'Movitel'
      : depMethod === 'bank_transfer'
      ? isPt
        ? 'Transferência Bancária'
        : 'Bank Transfer'
      : 'Gateway Autorizado';

  const merchantAccountText =
    activeProviderMeta?.merchantAccount ||
    (depMethod === 'mpesa'
      ? settings?.mpesaAccount
      : depMethod === 'emola'
      ? settings?.emolaAccount
      : depMethod === 'bank_transfer'
      ? settings?.bankIban
      : undefined) ||
    (isPt ? 'Aguarda credenciais oficiais do provedor' : 'Awaiting official provider account');

  const merchantAccountNameText =
    activeProviderMeta?.merchantAccountName ||
    (depMethod === 'mpesa'
      ? settings?.mpesaAccountName
      : depMethod === 'emola'
      ? settings?.emolaAccountName
      : 'INDUSTRY VIP');

  const filteredLedger = ledger.filter((tx) => {
    if (historyFilter === 'all') return true;
    return tx.direction === historyFilter;
  });

  return (
    <div className="min-h-screen bg-[#EBF6FA] text-[#0F2744] pb-24 md:pb-12">
      {/* Top Ocean-Blue Account Balance Banner matching Screenshots 150504 & 150855 */}
      <div className="bg-gradient-to-r from-[#0E3A68] via-[#1C5D99] to-[#468FC0] text-white">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 pt-4 pb-6 space-y-4">
          <div className="flex items-center justify-between gap-4">
            <button
              type="button"
              onClick={() => {
                if (tab === 'deposit' && depStep !== 'amount') {
                  setDepStep('amount');
                } else if (tab === 'withdraw' && wView !== 'form') {
                  setWView('form');
                } else {
                  onBack();
                }
              }}
              aria-label={isPt ? 'Voltar' : 'Back'}
              className="w-9 h-9 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center transition-colors"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>

            <div className="flex items-center gap-1 p-1 bg-white/15 rounded-lg text-xs">
              {(
                [
                  { id: 'deposit', label: isPt ? 'Recarregar' : 'Recharge' },
                  { id: 'withdraw', label: isPt ? 'Retirada' : 'Withdraw' },
                  { id: 'history', label: isPt ? 'Detalhes' : 'Statement' },
                ] as const
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setTab(item.id);
                    setDepStep('amount');
                    setWView('form');
                    setErrorMsg('');
                    setSuccessMsg('');
                  }}
                  className={`px-3 py-1.5 rounded-md font-semibold transition-colors ${
                    tab === item.id ? 'bg-white text-[#0F2744]' : 'text-white/90 hover:bg-white/10'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="font-editorial text-xs sm:text-sm text-sky-100">
                {isPt ? 'Saldo da conta' : 'Account balance'}
              </p>
              <p className="font-editorial text-3xl sm:text-4xl font-bold tracking-tight tabular-nums mt-0.5">
                {user.availableBalance.toFixed(2)}
              </p>
            </div>

            <div className="flex flex-wrap gap-4 text-[11px] text-sky-100">
              <div>
                <span className="opacity-80">{t.wallet.pendingWithdrawal}: </span>
                <span className="font-editorial font-semibold text-white tabular-nums">
                  {formatMT(user.pendingWithdrawalBalance)}
                </span>
              </div>
              <div>
                <span className="opacity-80">{t.wallet.totalEarned}: </span>
                <span className="font-editorial font-semibold text-emerald-200 tabular-nums">
                  {formatMT(user.totalEarned)}
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="max-w-3xl mx-auto px-3 sm:px-6 pt-4 space-y-4">
        {!isEmailVerified && (
          <div className="p-3.5 rounded-xl border border-amber-300 bg-amber-50 flex items-start gap-2.5 text-xs text-amber-900">
            <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
            <span>
              {isPt
                ? 'Confirme o seu e-mail na secção Minha Conta antes de submeter depósitos ou levantamentos.'
                : 'Verify your email in My Account before submitting deposits or withdrawals.'}
            </span>
          </div>
        )}

        {errorMsg && (
          <div className="p-3.5 rounded-xl border border-red-200 bg-red-50 flex items-start gap-2.5 text-xs text-red-800">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{errorMsg}</span>
          </div>
        )}

        {successMsg && (
          <div className="p-3.5 rounded-xl border border-emerald-200 bg-emerald-50 flex items-start gap-2.5 text-xs text-emerald-900">
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{successMsg}</span>
          </div>
        )}

        {/* ================================================================
            TAB 1: RECARREGAR (3-Step Flow + Registro de recarga)
           ================================================================ */}
        {tab === 'deposit' && (
          <>
            {depStep === 'amount' && (
              <div className="space-y-4">
                <form
                  onSubmit={handleProceedToMethod}
                  className="bg-[#CFEAF4] border border-[#AED8EA] rounded-2xl p-4 sm:p-5 space-y-4"
                >
                  <div className="flex items-center justify-between gap-3">
                    <h2 className="font-editorial text-base sm:text-lg font-bold text-[#0F2744]">
                      {isPt ? 'Valor personalizado' : 'Custom amount'}
                    </h2>
                    <button
                      type="button"
                      onClick={() => setDepStep('records')}
                      className="px-3 py-1.5 text-xs font-semibold text-white bg-[#1D6D8A] hover:bg-[#16576F] rounded-lg cursor-pointer"
                    >
                      {isPt ? 'Registro de recarga' : 'Recharge history'}
                    </button>
                  </div>

                  <input
                    type="number"
                    step="0.01"
                    min={minDeposit}
                    required
                    value={depAmount}
                    onChange={(e) => setDepAmount(e.target.value)}
                    placeholder={
                      isPt
                        ? 'Por favor insira o valor da recarga'
                        : 'Please enter recharge amount'
                    }
                    className="w-full h-12 px-4 text-sm sm:text-base bg-white border border-[#BCE0EF] rounded-xl text-[#0F2744] focus:outline-none focus:border-[#1D6D8A] tabular-nums"
                  />

                  <div className="flex flex-wrap gap-2">
                    {[minDeposit, 500, 1000, 5000, 12000]
                      .filter((v, idx, arr) => arr.indexOf(v) === idx)
                      .map((preset) => (
                        <button
                          key={preset}
                          type="button"
                          onClick={() => setDepAmount(String(preset))}
                          className="px-3 py-1 text-xs font-editorial font-semibold bg-white border border-[#BCE0EF] rounded-lg text-[#0F2744] hover:border-[#1D6D8A] tabular-nums cursor-pointer"
                        >
                          {preset} MT
                        </button>
                      ))}
                  </div>

                  <button
                    type="submit"
                    disabled={!isEmailVerified}
                    className="w-full min-h-[46px] py-2.5 text-sm sm:text-base font-editorial font-semibold text-white bg-[#1D6D8A] hover:bg-[#16576F] rounded-xl disabled:opacity-50 cursor-pointer"
                  >
                    {isPt ? 'Recarregar' : 'Recharge'}
                  </button>
                </form>

                {/* Sobre Recarga rules */}
                <div className="space-y-2.5">
                  <div className="bg-white border border-[#CBE5F2] rounded-xl py-2.5 px-4 text-center">
                    <h3 className="font-editorial text-base font-bold text-[#0F2744]">
                      {isPt ? 'Sobre Recarga' : 'About Recharge'}
                    </h3>
                  </div>

                  <div className="bg-white border border-[#CBE5F2] rounded-xl p-4 sm:p-5 space-y-2 font-editorial text-xs sm:text-sm leading-relaxed text-[#B91C1C]">
                    <p>
                      {isPt
                        ? `1. O valor mínimo de cada depósito é de ${minDeposit} MZN.`
                        : `1. Minimum deposit amount is ${minDeposit} MZN.`}
                    </p>
                    <p>
                      {isPt
                        ? '2. Clique em Recarregar para obter sempre os dados mais recentes do provedor autorizado. Não envie dinheiro para números antigos ou fornecidos por terceiros.'
                        : '2. Click Recharge to retrieve current authorized provider details. Never send funds to unverified numbers.'}
                    </p>
                    <p>
                      {isPt
                        ? '3. Os depósitos são confirmados apenas após notificação verificada do provedor ou validação administrativa segura. Se houver atraso, contacte o atendimento ao cliente.'
                        : '3. Deposits credit strictly upon verified provider webhook or administrative validation.'}
                    </p>
                  </div>
                </div>
              </div>
            )}

            {/* Step 2: Selecione um cartão matching Screenshot 150918 */}
            {depStep === 'method' && (
              <div className="space-y-4">
                <h2 className="font-editorial text-xl font-bold text-[#0F2744] text-center">
                  {isPt ? 'Selecione um cartão' : 'Select payment method'}
                </h2>

                <div className="bg-white border border-[#CBE5F2] rounded-2xl divide-y divide-slate-100 overflow-hidden">
                  {[
                    {
                      id: 'mpesa' as PaymentMethod,
                      title: 'M-PESA',
                      badgeText: 'M-P',
                      badgeClass: 'bg-[#E11D48] text-white',
                    },
                    {
                      id: 'emola' as PaymentMethod,
                      title: 'Movitel',
                      badgeText: 'M',
                      badgeClass: 'bg-[#EA580C] text-white',
                    },
                    {
                      id: 'bank_transfer' as PaymentMethod,
                      title: isPt ? 'Transferência Bancária / IBAN' : 'Bank Transfer / IBAN',
                      badgeText: 'IBAN',
                      badgeClass: 'bg-[#103D6E] text-white',
                    },
                    {
                      id: 'card_gateway' as PaymentMethod,
                      title: isPt ? 'Gateway Bancário' : 'Card Gateway',
                      badgeText: 'PAY',
                      badgeClass: 'bg-slate-700 text-white',
                    },
                  ].map((item) => {
                    const selected = depMethod === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => setDepMethod(item.id)}
                        className="w-full px-4 py-4 flex items-center justify-between gap-3 hover:bg-[#F2F9FC] transition-colors text-left"
                      >
                        <div className="flex items-center gap-3">
                          <span
                            className={`w-11 h-9 rounded-md font-editorial text-xs font-bold flex items-center justify-center ${item.badgeClass}`}
                          >
                            {item.badgeText}
                          </span>
                          <span className="font-semibold text-sm sm:text-base text-[#0F2744]">
                            {item.title}
                          </span>
                        </div>
                        <span
                          className={`w-6 h-6 rounded-full border-2 flex items-center justify-center ${
                            selected
                              ? 'border-[#16A34A] bg-[#16A34A] text-white'
                              : 'border-slate-300 bg-white'
                          }`}
                        >
                          {selected && <Check className="w-3.5 h-3.5" />}
                        </span>
                      </button>
                    );
                  })}
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setErrorMsg('');
                    setShowPhoneModal(true);
                  }}
                  className="w-full min-h-[46px] py-2.5 text-sm sm:text-base font-semibold text-white bg-[#16A34A] hover:bg-[#15803D] rounded-xl transition-colors"
                >
                  confirme
                </button>
              </div>
            )}

            {/* Step 3: Detalhes do pedido matching Screenshot 150928 */}
            {depStep === 'order' && (
              <div className="bg-white border border-[#CBE5F2] rounded-2xl p-4 sm:p-6 space-y-5">
                <div className="flex items-center justify-between gap-4">
                  <div className="px-4 py-2.5 rounded-xl bg-[#103D6E] text-white font-bold text-sm tracking-wide">
                    {providerDisplayName}
                  </div>
                  <span className="font-editorial text-base font-bold text-[#0F2744] tabular-nums">
                    {formatCountdown(countdownSec)}
                  </span>
                </div>

                <h2 className="font-editorial text-lg font-bold text-[#0F2744]">
                  {isPt ? 'detalhes do pedido' : 'Order details'}
                </h2>

                <div className="divide-y divide-slate-200 text-xs sm:text-sm">
                  <div className="py-3 flex items-center justify-between gap-3">
                    <span className="text-[#0F2744] font-medium">
                      {isPt ? 'nome do banco:' : 'Provider name:'}{' '}
                      <strong className="font-semibold">{providerDisplayName}</strong>
                    </span>
                    <button
                      type="button"
                      onClick={() => handleCopy('provider', providerDisplayName)}
                      className="p-2 rounded-lg border border-slate-200 hover:bg-slate-50 text-[#2B7A96]"
                      aria-label="Copiar provedor"
                    >
                      {copiedField === 'provider' ? (
                        <Check className="w-4 h-4 text-[#16A34A]" />
                      ) : (
                        <Copy className="w-4 h-4" />
                      )}
                    </button>
                  </div>

                  <div className="py-3 flex items-center justify-between gap-3">
                    <div className="text-[#0F2744] font-medium break-all">
                      <span>{isPt ? 'contas financeiras:' : 'Financial account:'} </span>
                      <strong className="font-editorial tabular-nums">{merchantAccountText}</strong>
                      {merchantAccountNameText && (
                        <p className="text-[11px] text-slate-500 mt-0.5">{merchantAccountNameText}</p>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => handleCopy('account', merchantAccountText)}
                      className="p-2 rounded-lg border border-slate-200 hover:bg-slate-50 text-[#1D6D8A] shrink-0 cursor-pointer"
                      aria-label="Copiar conta financeira"
                    >
                      {copiedField === 'account' ? (
                        <Check className="w-4 h-4 text-[#16A34A]" />
                      ) : (
                        <Copy className="w-4 h-4" />
                      )}
                    </button>
                  </div>

                  <div className="py-3 flex items-center justify-between gap-3">
                    <span className="text-[#0F2744] font-medium">
                      {isPt ? 'resultar:' : 'Amount:'}{' '}
                      <strong className="font-editorial tabular-nums">MZN {Number(depAmount).toFixed(2)}</strong>
                    </span>
                    <button
                      type="button"
                      onClick={() => handleCopy('amount', Number(depAmount).toFixed(2))}
                      className="p-2 rounded-lg border border-slate-200 hover:bg-slate-50 text-[#2B7A96]"
                      aria-label="Copiar valor"
                    >
                      {copiedField === 'amount' ? (
                        <Check className="w-4 h-4 text-[#16A34A]" />
                      ) : (
                        <Copy className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setErrorMsg('');
                    setShowSmsIdModal(true);
                  }}
                  className="w-full min-h-[48px] py-3 px-4 text-sm sm:text-base font-semibold text-white bg-[#16A34A] hover:bg-[#15803D] rounded-xl transition-colors"
                >
                  {isPt
                    ? 'Clique para inserir o código de identificação SMS'
                    : 'Click to enter SMS transaction ID'}
                </button>

                <div className="bg-[#F2F9FC] border border-[#CBE5F2] rounded-xl p-4 space-y-1.5 text-xs sm:text-sm">
                  <p className="font-bold text-[#B91C1C]">
                    {isPt
                      ? `Processo de transferência ${providerDisplayName}`
                      : `${providerDisplayName} transfer guide`}
                  </p>
                  {depMethod === 'emola' ? (
                    <ol className="space-y-1 text-[#0F2744] font-medium">
                      <li>1. *155#</li>
                      <li>2. Escolha 1 (Transferir)</li>
                      <li>3. Selecione o número oficial do provedor acima</li>
                      <li>4. Insira o valor exato (MZN {Number(depAmount).toFixed(2)})</li>
                      <li>5. Confirme com o seu PIN e copie o ID do SMS recebido</li>
                    </ol>
                  ) : depMethod === 'mpesa' ? (
                    <ol className="space-y-1 text-[#0F2744] font-medium">
                      <li>1. *150#</li>
                      <li>2. Selecione Transferência / Pagamento</li>
                      <li>3. Insira a conta oficial do provedor acima</li>
                      <li>4. Introduza o valor exato (MZN {Number(depAmount).toFixed(2)})</li>
                      <li>5. Confirme e insira o código ID do SMS no botão verde acima</li>
                    </ol>
                  ) : (
                    <ol className="space-y-1 text-[#0F2744] font-medium">
                      <li>1. Efetue a transferência para os dados oficiais acima</li>
                      <li>2. Guarde a referência do comprovativo</li>
                      <li>3. Clique no botão verde acima para submeter a referência à auditoria</li>
                    </ol>
                  )}
                </div>
              </div>
            )}

            {/* Deposit History ("Registro de recarga") */}
            {depStep === 'records' && (
              <div className="bg-white border border-[#CBE5F2] rounded-2xl overflow-hidden">
                <div className="px-4 py-3.5 border-b border-[#CBE5F2] flex items-center justify-between">
                  <h2 className="font-editorial text-sm sm:text-base font-bold text-[#0F2744]">
                    {isPt ? 'Registro de recarga' : 'Recharge Records'}
                  </h2>
                  <button
                    type="button"
                    onClick={() => setDepStep('amount')}
                    className="text-xs font-semibold text-[#2B7A96] hover:underline"
                  >
                    {isPt ? 'Nova recarga' : 'New recharge'}
                  </button>
                </div>

                {deposits.length === 0 ? (
                  <p className="p-8 text-center text-sm text-slate-500">
                    {isPt ? 'Sem depósitos registados.' : 'No deposits recorded yet.'}
                  </p>
                ) : (
                  <div className="divide-y divide-slate-100">
                    {deposits.map((dep) => (
                      <div key={dep.id} className="p-4 flex items-center justify-between gap-3 text-xs">
                        <div className="space-y-1">
                          <p className="font-editorial font-bold text-[#0F2744]">
                            {dep.transactionReference} · {dep.paymentMethod.toUpperCase()}
                          </p>
                          <p className="font-editorial text-slate-500 tabular-nums">{formatTimestamp(dep.createdAt)}</p>
                          {dep.reviewNote && (
                            <p className="text-[11px] text-slate-600">{dep.reviewNote}</p>
                          )}
                        </div>
                        <div className="text-right space-y-1">
                          <p className="font-editorial font-bold text-sm text-[#0F2744] tabular-nums">
                            {formatMT(dep.amount)}
                          </p>
                          <span
                            className={`font-semibold ${
                              dep.status === 'confirmed'
                                ? 'text-[#15803D]'
                                : dep.status === 'rejected'
                                ? 'text-red-600'
                                : 'text-amber-700'
                            }`}
                          >
                            {dep.status === 'confirmed'
                              ? isPt
                                ? 'Confirmado'
                                : 'Confirmed'
                              : dep.status === 'rejected'
                              ? isPt
                                ? 'Rejeitado'
                                : 'Rejected'
                              : isPt
                              ? 'Aguarda validação'
                              : 'Pending verification'}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </>
        )}

        {/* ================================================================
            TAB 2: RETIRADA matching Screenshot 150855
           ================================================================ */}
        {tab === 'withdraw' && (
          <>
            {wView === 'form' ? (
              <div className="space-y-4">
                <form
                  onSubmit={handleSubmitWithdrawal}
                  className="bg-[#CFEAF4] border border-[#AED8EA] rounded-2xl p-4 sm:p-5 space-y-4"
                >
                  <div className="flex items-center justify-between gap-3">
                    <h2 className="font-editorial text-base sm:text-lg font-bold text-[#0F2744]">
                      {isPt ? 'Conta de retirada' : 'Withdrawal account'}
                    </h2>
                    <button
                      type="button"
                      onClick={() => setWView('records')}
                      className="px-3 py-1.5 text-xs font-semibold text-white bg-[#1D6D8A] hover:bg-[#16576F] rounded-lg cursor-pointer"
                    >
                      {isPt ? 'Histórico de retiradas' : 'Withdrawal history'}
                    </button>
                  </div>

                  {/* Bound account status */}
                  <div className="bg-white/85 border border-[#BCE0EF] rounded-xl p-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                    {user.boundAccountNumber ? (
                      <div>
                        <p className="font-semibold text-[#0F2744]">
                          {user.boundAccountType} · {user.boundAccountNumber}
                        </p>
                        <p className="text-slate-500">{user.boundAccountName}</p>
                      </div>
                    ) : (
                      <span className="text-slate-600">
                        {isPt
                          ? 'Nenhuma conta vinculada permanentemente.'
                          : 'No payout account bound yet.'}
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={onGoBindAccount}
                      className="font-semibold text-[#0B5ED7] hover:underline"
                    >
                      {user.boundAccountNumber
                        ? isPt
                          ? 'Alterar em Vincular conta'
                          : 'Update bound account'
                        : isPt
                        ? 'Vincular conta'
                        : 'Bind account'}
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <select
                      value={wMethod}
                      onChange={(e) => setWMethod(e.target.value as PayoutMethod)}
                      className="h-11 px-3 text-sm bg-white border border-[#BCE0EF] rounded-xl text-[#0F2744]"
                    >
                      <option value="mpesa">M-PESA</option>
                      <option value="emola">Movitel (e-Mola)</option>
                      <option value="bank_transfer">
                        {isPt ? 'Transferência Bancária' : 'Bank Transfer'}
                      </option>
                    </select>

                    <input
                      type="text"
                      required
                      value={wAccount}
                      onChange={(e) => setWAccount(e.target.value)}
                      placeholder="+258 84 ... / NIB"
                      className="h-11 px-3 text-sm bg-white border border-[#BCE0EF] rounded-xl text-[#0F2744] tabular-nums"
                    />
                  </div>

                  <div className="flex items-center gap-3">
                    <span className="font-editorial text-xl font-bold text-[#0F2744] shrink-0">
                      MZN
                    </span>
                    <input
                      type="number"
                      step="0.01"
                      min={minWithdrawal}
                      required
                      value={wAmount}
                      onChange={(e) => setWAmount(e.target.value)}
                      placeholder={`${minWithdrawal}.00`}
                      className="flex-1 h-12 px-4 text-base bg-white border border-[#BCE0EF] rounded-xl text-[#0F2744] focus:outline-none focus:border-[#1D6D8A] tabular-nums"
                    />
                  </div>

                  {withdrawalFeePercent > 0 && Number(wAmount) >= minWithdrawal && (
                    <p className="text-xs font-editorial text-[#0F2744] tabular-nums">
                      {isPt ? 'Taxa' : 'Fee'} ({withdrawalFeePercent}%):{' '}
                      {((Number(wAmount) * withdrawalFeePercent) / 100).toFixed(2)} MT ·{' '}
                      {isPt ? 'Valor líquido a receber:' : 'Net payout:'}{' '}
                      <strong>
                        {(Number(wAmount) * (1 - withdrawalFeePercent / 100)).toFixed(2)} MT
                      </strong>
                    </p>
                  )}

                  <button
                    type="submit"
                    disabled={busy || !isEmailVerified}
                    className="w-full min-h-[46px] py-2.5 text-sm sm:text-base font-editorial font-semibold text-white bg-[#1D6D8A] hover:bg-[#16576F] rounded-xl disabled:opacity-50 cursor-pointer"
                  >
                    {busy ? (isPt ? 'A processar...' : 'Submitting...') : 'Confirme'}
                  </button>
                </form>

                {/* Regras de retirada */}
                <div className="space-y-2.5">
                  <div className="bg-white border border-[#CBE5F2] rounded-xl py-2.5 px-4 text-center">
                    <h3 className="font-editorial text-base font-bold text-[#0F2744]">
                      {isPt ? 'Regras de retirada' : 'Withdrawal rules'}
                    </h3>
                  </div>

                  <div className="bg-white border border-[#CBE5F2] rounded-xl p-4 sm:p-5 space-y-2 font-editorial text-xs sm:text-sm leading-relaxed text-[#B91C1C]">
                    <p>
                      {isPt
                        ? `1. O valor mínimo para cada levantamento é de ${minWithdrawal} MZN e não pode exceder o saldo disponível.`
                        : `1. Minimum withdrawal is ${minWithdrawal} MZN and cannot exceed available balance.`}
                    </p>
                    <p>
                      {isPt
                        ? `2. Horário de processamento: ${withdrawalHours}.`
                        : `2. Processing hours: ${withdrawalHours}.`}
                    </p>
                    {withdrawalFeePercent > 0 && (
                      <p>
                        {isPt
                          ? `3. Taxa operacional de transferência: ${withdrawalFeePercent}%.`
                          : `3. Transfer processing fee: ${withdrawalFeePercent}%.`}
                      </p>
                    )}
                    <p>
                      {isPt
                        ? `${withdrawalFeePercent > 0 ? '4' : '3'}. Os pedidos aprovados passam por validação de segurança antes do pagamento final.`
                        : 'Approved requests undergo security validation prior to settlement.'}
                    </p>
                    <p>
                      {isPt
                        ? `${withdrawalFeePercent > 0 ? '5' : '4'}. Confirme previamente o titular e número em "Vincular conta".`
                        : 'Always confirm your account details under "Bind account" first.'}
                    </p>
                  </div>
                </div>
              </div>
            ) : (
              <div className="bg-white border border-[#CBE5F2] rounded-2xl overflow-hidden">
                <div className="px-4 py-3.5 border-b border-[#CBE5F2] flex items-center justify-between">
                  <h2 className="font-editorial text-sm sm:text-base font-bold text-[#0F2744]">
                    {isPt ? 'Histórico de retiradas' : 'Withdrawal Records'}
                  </h2>
                  <button
                    type="button"
                    onClick={() => setWView('form')}
                    className="text-xs font-semibold text-[#2B7A96] hover:underline"
                  >
                    {isPt ? 'Novo levantamento' : 'New withdrawal'}
                  </button>
                </div>

                {withdrawals.length === 0 ? (
                  <p className="p-8 text-center text-sm text-slate-500">
                    {isPt ? 'Sem levantamentos registados.' : 'No withdrawal requests yet.'}
                  </p>
                ) : (
                  <div className="divide-y divide-slate-100">
                    {withdrawals.map((w) => (
                      <div key={w.id} className="p-4 flex items-center justify-between gap-3 text-xs">
                        <div className="space-y-1">
                          <p className="font-editorial font-bold text-[#0F2744]">
                            {w.operationReference} · {w.payoutMethod.toUpperCase()}
                          </p>
                          <p className="font-editorial text-slate-600 tabular-nums">{w.destinationAccount}</p>
                          <p className="font-editorial text-slate-500 tabular-nums">{formatTimestamp(w.createdAt)}</p>
                        </div>
                        <div className="text-right space-y-1">
                          <p className="font-editorial font-bold text-sm text-[#0F2744] tabular-nums">
                            {formatMT(w.amount)}
                          </p>
                          <span
                            className={`font-semibold ${
                              w.status === 'paid'
                                ? 'text-[#15803D]'
                                : w.status === 'approved'
                                ? 'text-[#0B5ED7]'
                                : w.status === 'rejected'
                                ? 'text-red-600'
                                : 'text-amber-700'
                            }`}
                          >
                            {w.status === 'paid'
                              ? isPt
                                ? 'Pago'
                                : 'Paid'
                              : w.status === 'approved'
                              ? isPt
                                ? 'Aprovado'
                                : 'Approved'
                              : w.status === 'rejected'
                              ? isPt
                                ? 'Rejeitado'
                                : 'Rejected'
                              : isPt
                              ? 'Pendente'
                              : 'Pending'}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </>
        )}

        {/* ================================================================
            TAB 3: DETALHES DO SALDO matching Screenshot 150420
           ================================================================ */}
        {tab === 'history' && (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3 px-1">
              <h2 className="font-editorial text-base sm:text-lg font-bold text-[#0F2744]">
                {isPt ? 'Detalhes do saldo' : 'Balance Statement'}
              </h2>
              <div className="flex items-center gap-1 p-1 bg-white border border-[#CBE5F2] rounded-lg text-xs">
                {(
                  [
                    { id: 'all', label: isPt ? 'Todas' : 'All' },
                    { id: 'credit', label: isPt ? 'Entradas' : 'Credits' },
                    { id: 'debit', label: isPt ? 'Saídas' : 'Debits' },
                  ] as const
                ).map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setHistoryFilter(f.id)}
                    className={`px-3 py-1 rounded-md font-semibold ${
                      historyFilter === f.id
                        ? 'bg-[#2B7A96] text-white'
                        : 'text-slate-600 hover:text-[#0F2744]'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>

            {filteredLedger.length === 0 ? (
              <div className="bg-white border border-[#CBE5F2] rounded-2xl p-8 text-center text-sm text-slate-500">
                {isPt ? 'Sem movimentos financeiros registados.' : 'No financial transactions recorded.'}
              </div>
            ) : (
              <div className="space-y-2.5">
                {filteredLedger.map((tx) => {
                  const sign = tx.direction === 'credit' ? '+' : tx.direction === 'debit' ? '-' : '';
                  const amountColor =
                    tx.direction === 'credit'
                      ? 'text-[#DC2626]'
                      : tx.direction === 'debit'
                      ? 'text-[#15803D]'
                      : 'text-slate-600';
                  return (
                    <div
                      key={tx.id}
                      className="bg-[#D5ECF5] border border-[#B5DCEF] rounded-xl px-4 py-3 space-y-1.5"
                    >
                      <div className="flex items-center justify-between gap-3">
                        <p className="font-editorial text-xs sm:text-sm font-semibold text-[#0F2744]">
                          Tempo : {formatTimestamp(tx.createdAt)}
                        </p>
                        <p className={`font-editorial font-bold text-sm sm:text-base tabular-nums ${amountColor}`}>
                          {sign}
                          {tx.amount.toFixed(2)}
                        </p>
                      </div>
                      <div className="flex items-center justify-between gap-3">
                        <p className="text-xs sm:text-sm font-medium text-[#1E4E75]">
                          {tx.description}
                        </p>
                        <p className="font-editorial text-xs font-semibold text-[#0F2744] tabular-nums">
                          {tx.reference}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Modal 1: Por favor, insira o telefone (matching Screenshot 150910) */}
      {showPhoneModal && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleConfirmPhoneModal}
            className="max-w-sm w-full bg-white border border-[#AED8EA] rounded-2xl p-6 space-y-5"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-editorial text-lg font-bold text-[#0F2744] text-center flex-1">
                {isPt ? 'Por favor, insira o telefone' : 'Please enter your phone'}
              </h3>
              <button
                type="button"
                onClick={() => setShowPhoneModal(false)}
                className="p-1 text-slate-400 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex items-center gap-3 border-b border-slate-200 pb-2">
              <label className="text-sm font-semibold text-slate-600 shrink-0">
                {isPt ? 'Telefone:' : 'Phone:'}
              </label>
              <input
                type="tel"
                required
                value={depPhone}
                onChange={(e) => setDepPhone(e.target.value)}
                placeholder="+258 84 000 0000"
                className="flex-1 text-sm text-[#0F2744] focus:outline-none tabular-nums"
              />
            </div>

            {errorMsg && (
              <div className="p-2.5 rounded-lg border border-red-200 bg-red-50 flex items-start gap-2 text-xs text-red-800">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{errorMsg}</span>
              </div>
            )}

            <button
              type="submit"
              className="w-full py-2 text-center font-semibold text-sm text-[#E11D48] hover:text-[#BE123C]"
            >
              confirme
            </button>
          </form>
        </div>
      )}

      {/* Modal 2: ID da transação (matching Screenshot 150946) */}
      {showSmsIdModal && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleSubmitDepositId}
            className="max-w-sm w-full bg-white border border-[#AED8EA] rounded-2xl p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-editorial text-lg font-bold text-[#0F2744] text-center flex-1">
                {isPt ? 'ID da transação' : 'Transaction ID'}
              </h3>
              <button
                type="button"
                onClick={() => {
                  setErrorMsg('');
                  setShowSmsIdModal(false);
                }}
                className="p-1 text-slate-400 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex items-center gap-3 border-b border-slate-200 pb-2">
              <label className="text-sm font-semibold text-slate-600 shrink-0">ID</label>
              <input
                type="text"
                required
                value={depRef}
                onChange={(e) => setDepRef(e.target.value)}
                placeholder={isPt ? 'Código ID do SMS' : 'SMS Transaction ID'}
                className="flex-1 text-sm text-[#0F2744] focus:outline-none"
              />
            </div>

            <input
              type="text"
              value={depProof}
              onChange={(e) => setDepProof(e.target.value)}
              placeholder={isPt ? 'Observação do comprovativo (opcional)' : 'Proof note (optional)'}
              className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:border-[#2B7A96]"
            />

            {errorMsg && (
              <div className="p-2.5 rounded-lg border border-red-200 bg-red-50 flex items-start gap-2 text-xs text-red-800">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{errorMsg}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={busy}
              className="w-full py-2 text-center font-semibold text-sm text-[#E11D48] hover:text-[#BE123C] disabled:opacity-50"
            >
              {busy ? (isPt ? 'A enviar...' : 'Submitting...') : 'confirme'}
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
