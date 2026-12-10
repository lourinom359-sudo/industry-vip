import { changeSessionPassword, getStoredSessionToken } from '../services/session';
import {
  ArrowLeft,
  Bell,
  CheckCircle2,
  Factory,
  Headphones,
  Lock,
  ReceiptText,
  ShieldCheck,
  Wallet,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { TRANSLATIONS } from '../i18n/translations';
import {
  createSupportTicket,
  markNotificationRead,
  updateBoundPayoutAccount,
} from '../services/firestoreService';
import type {
  AppRoute,
  EquipmentContract,
  LanguageCode,
  PlatformSettings,
  SupportTicket,
  SupportTicketCategory,
  UserAccount,
  UserNotification,
} from '../types/industry';

export type AccountSubPanel = 'overview' | 'bind' | 'password' | 'contracts' | 'support';

interface AccountViewProps {
  user: UserAccount;
  isAdmin: boolean;
  isEmailVerified: boolean;
  contracts: EquipmentContract[];
  notifications: UserNotification[];
  tickets: SupportTicket[];
  lang: LanguageCode;
  settings?: PlatformSettings;
  initialPanel?: AccountSubPanel;
  onClearInitialPanel?: () => void;
  onChangeLang: (lang: LanguageCode) => void;
  onNavigate: (route: AppRoute) => void;
  onGoWalletTab: (tab: 'deposit' | 'withdraw' | 'history') => void;
  onRefreshData: () => void;
  onSignOut: () => void;
}

export function AccountView({
  user,
  isAdmin,
  isEmailVerified,
  notifications,
  tickets,
  lang,
  settings,
  initialPanel,
  onClearInitialPanel,
  onNavigate,
  onGoWalletTab,
  onRefreshData,
  onSignOut,
}: AccountViewProps) {
  const t = TRANSLATIONS[lang];
  const isPt = lang === 'pt';

  const [subPanel, setSubPanel] = useState<AccountSubPanel>(initialPanel || 'overview');

  // Bind Account state matching Screenshot 150448
  const [boundName, setBoundName] = useState(user.boundAccountName || '');
  const [boundNumber, setBoundNumber] = useState(user.boundAccountNumber || user.phone || '');
  const [boundType, setBoundType] = useState<'M-PESA' | 'Movitel' | 'Banco'>(
    user.boundAccountType === 'Movitel' || user.boundAccountType === 'Banco'
      ? user.boundAccountType
      : 'M-PESA'
  );
  const [bindBusy, setBindBusy] = useState(false);
  const [bindMsg, setBindMsg] = useState('');
  const [bindErr, setBindErr] = useState('');

  // Change password state
  const [newPass, setNewPass] = useState('');
  const [confirmNewPass, setConfirmNewPass] = useState('');
  const [passBusy, setPassBusy] = useState(false);
  const [passMsg, setPassMsg] = useState('');
  const [passErr, setPassErr] = useState('');

  // Support ticket
  const [subject, setSubject] = useState('');
  const [category, setCategory] = useState<SupportTicketCategory>('contracts');
  const [message, setMessage] = useState('');
  const [ticketBusy, setTicketBusy] = useState(false);
  const [ticketMsg, setTicketMsg] = useState('');

  useEffect(() => {
    if (initialPanel) {
      setSubPanel(initialPanel === 'contracts' ? 'overview' : initialPanel);
      onClearInitialPanel?.();
    }
  }, [initialPanel, onClearInitialPanel]);

  useEffect(() => {
    setBoundName(user.boundAccountName || '');
    setBoundNumber(user.boundAccountNumber || user.phone || '');
    setBoundType(
      user.boundAccountType === 'Movitel' || user.boundAccountType === 'Banco'
        ? user.boundAccountType
        : 'M-PESA'
    );
  }, [user.boundAccountName, user.boundAccountNumber, user.boundAccountType, user.phone]);

  async function handleSaveBindAccount(e: React.FormEvent) {
    e.preventDefault();
    setBindErr('');
    setBindMsg('');
    if (boundName.trim().length < 2 || boundNumber.trim().length < 4) {
      setBindErr(
        isPt
          ? 'Preencha o nome real e o número da conta corretamente.'
          : 'Enter valid full name and account number.'
      );
      return;
    }
    setBindBusy(true);
    try {
      await updateBoundPayoutAccount(user.uid, {
        boundAccountName: boundName,
        boundAccountNumber: boundNumber,
        boundAccountType: boundType,
      });
      setBindMsg(isPt ? 'Conta vinculada com sucesso.' : 'Payout account bound successfully.');
      onRefreshData();
    } catch (err) {
      setBindErr(err instanceof Error ? err.message : 'Erro ao vincular conta.');
    } finally {
      setBindBusy(false);
    }
  }

  async function handleChangePassword(e: React.FormEvent) {
    e.preventDefault();
    setPassErr('');
    setPassMsg('');
    if (newPass.length < 6) {
      setPassErr(isPt ? 'A nova palavra-passe deve ter pelo menos 6 caracteres.' : 'Password min 6 chars.');
      return;
    }
    if (newPass !== confirmNewPass) {
      setPassErr(isPt ? 'As palavras-passe não coincidem.' : 'Passwords do not match.');
      return;
    }
    if (!getStoredSessionToken()) {
      setPassErr(
        isPt
          ? 'Alteração de palavra-passe disponível apenas para contas criadas por telefone.'
          : 'Password change is available for phone accounts.'
      );
      return;
    }
    setPassBusy(true);
    try {
      await changeSessionPassword(newPass);
      setNewPass('');
      setConfirmNewPass('');
      setPassMsg(isPt ? 'Palavra-passe atualizada com sucesso.' : 'Password updated successfully.');
    } catch (err) {
      setPassErr(err instanceof Error ? err.message : 'Erro ao alterar senha.');
    } finally {
      setPassBusy(false);
    }
  }

  async function handleCreateTicket(e: React.FormEvent) {
    e.preventDefault();
    setTicketBusy(true);
    setTicketMsg('');
    try {
      await createSupportTicket({ subject, category, message });
      setSubject('');
      setMessage('');
      setTicketMsg(
        isPt ? 'Pedido de suporte enviado.' : 'Support ticket submitted.'
      );
      onRefreshData();
    } catch (err) {
      setTicketMsg(err instanceof Error ? err.message : 'Erro ao enviar pedido.');
    } finally {
      setTicketBusy(false);
    }
  }

  // =========================================================================
  // SUB-VIEW: VINCULAR CONTA (matching Screenshot 150448)
  // =========================================================================
  if (subPanel === 'bind') {
    return (
      <div className="min-h-screen bg-[#EBF6FA] text-[#0F2744] pb-24 md:pb-12">
        <div className="bg-gradient-to-r from-[#0E3A68] to-[#2B7A96] text-white px-4 py-4">
          <div className="max-w-xl mx-auto flex items-center gap-3">
            <button
              type="button"
              onClick={() => setSubPanel('overview')}
              className="w-9 h-9 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center"
              aria-label="Voltar"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <h1 className="font-editorial text-lg font-bold">
              {isPt ? 'Vincular conta' : 'Bind payout account'}
            </h1>
          </div>
        </div>

        <form onSubmit={handleSaveBindAccount} className="max-w-xl mx-auto px-4 py-6 space-y-5">
          <div className="space-y-1.5">
            <label className="block font-editorial text-sm font-bold text-[#0F2744]">
              {isPt ? 'Nome real' : 'Full real name'}
            </label>
            <div className="flex items-center gap-3 bg-white border border-[#BCE0EF] rounded-xl px-3.5 h-12">
              <span className="w-7 h-7 rounded-md bg-emerald-100 text-[#15803D] flex items-center justify-center shrink-0">
                <Wallet className="w-4 h-4" />
              </span>
              <input
                type="text"
                required
                value={boundName}
                onChange={(e) => setBoundName(e.target.value)}
                placeholder={isPt ? 'Nome real' : 'Full name'}
                className="flex-1 text-sm font-editorial text-[#15803D] font-medium focus:outline-none"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="block font-editorial text-sm font-bold text-[#0F2744]">
              {isPt ? 'Número de conta' : 'Account number'}
            </label>
            <div className="flex items-center gap-3 bg-white border border-[#BCE0EF] rounded-xl px-3.5 h-12">
              <span className="w-7 h-7 rounded-md bg-emerald-100 text-[#15803D] flex items-center justify-center shrink-0">
                <Wallet className="w-4 h-4" />
              </span>
              <input
                type="text"
                required
                value={boundNumber}
                onChange={(e) => setBoundNumber(e.target.value)}
                placeholder="84 / 86 / NIB"
                className="flex-1 text-sm font-editorial text-[#15803D] font-medium focus:outline-none tabular-nums"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="block font-editorial text-sm font-bold text-[#0F2744]">
              {isPt ? 'Tipo de conta' : 'Account type'}
            </label>
            <div className="flex items-center gap-3 bg-white border border-[#BCE0EF] rounded-xl px-3.5 h-12">
              <span className="w-7 h-7 rounded-md bg-emerald-100 text-[#15803D] flex items-center justify-center shrink-0">
                <Wallet className="w-4 h-4" />
              </span>
              <select
                value={boundType}
                onChange={(e) => setBoundType(e.target.value as 'M-PESA' | 'Movitel' | 'Banco')}
                className="flex-1 text-sm font-editorial text-[#15803D] font-medium bg-transparent focus:outline-none"
              >
                <option value="M-PESA">M-PESA</option>
                <option value="Movitel">Movitel</option>
                <option value="Banco">Transferência Bancária</option>
              </select>
            </div>
          </div>

          {bindErr && <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg p-3">{bindErr}</p>}
          {bindMsg && (
            <p className="text-xs text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg p-3 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4" />
              {bindMsg}
            </p>
          )}

          <button
            type="submit"
            disabled={bindBusy || !isEmailVerified}
            className="w-full min-h-[48px] py-3 rounded-full font-editorial text-base font-semibold text-white bg-[#1D6D8A] hover:bg-[#16576F] disabled:opacity-50 cursor-pointer"
          >
            {bindBusy ? (isPt ? 'A guardar...' : 'Saving...') : 'Confirme'}
          </button>
        </form>
      </div>
    );
  }

  // =========================================================================
  // SUB-VIEW: ALTERAR SENHA DE LOGIN
  // =========================================================================
  if (subPanel === 'password') {
    return (
      <div className="min-h-screen bg-[#EBF6FA] text-[#0F2744] pb-24 md:pb-12">
        <div className="bg-gradient-to-r from-[#0E3A68] to-[#2B7A96] text-white px-4 py-4">
          <div className="max-w-xl mx-auto flex items-center gap-3">
            <button
              type="button"
              onClick={() => setSubPanel('overview')}
              className="w-9 h-9 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center"
              aria-label="Voltar"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <h1 className="font-editorial text-lg font-bold">
              {isPt ? 'Alterar senha de login' : 'Change login password'}
            </h1>
          </div>
        </div>

        <form onSubmit={handleChangePassword} className="max-w-xl mx-auto px-4 py-6 space-y-4">
          <div className="bg-white border border-[#CBE5F2] rounded-2xl p-5 space-y-4">
            <div>
              <label className="block text-xs font-semibold text-[#0F2744] mb-1">
                {isPt ? 'Nova senha' : 'New password'}
              </label>
              <input
                type="password"
                required
                value={newPass}
                onChange={(e) => setNewPass(e.target.value)}
                placeholder="••••••••"
                className="w-full h-11 px-3 text-sm border border-[#BCE0EF] rounded-xl"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#0F2744] mb-1">
                {isPt ? 'Confirmar senha' : 'Confirm password'}
              </label>
              <input
                type="password"
                required
                value={confirmNewPass}
                onChange={(e) => setConfirmNewPass(e.target.value)}
                placeholder="••••••••"
                className="w-full h-11 px-3 text-sm border border-[#BCE0EF] rounded-xl"
              />
            </div>

            {passErr && <p className="text-xs text-red-700 bg-red-50 p-3 rounded-lg">{passErr}</p>}
            {passMsg && <p className="text-xs text-emerald-800 bg-emerald-50 p-3 rounded-lg">{passMsg}</p>}

            <button
              type="submit"
              disabled={passBusy}
              className="w-full min-h-[46px] py-2.5 text-sm font-semibold text-white bg-[#1D6D8A] hover:bg-[#16576F] rounded-full cursor-pointer"
            >
              {passBusy ? (isPt ? 'A atualizar...' : 'Updating...') : 'Confirme'}
            </button>
          </div>
        </form>
      </div>
    );
  }

  // =========================================================================
  // SUB-VIEW: ATENDIMENTO AO CLIENTE (Opened from floating support icon)
  // =========================================================================
  if (subPanel === 'support') {
    return (
      <div className="min-h-screen bg-[#EBF6FA] text-[#0F2744] pb-24 md:pb-12">
        <div className="bg-gradient-to-r from-[#0E3A68] to-[#2B7A96] text-white px-4 py-4">
          <div className="max-w-xl mx-auto flex items-center gap-3">
            <button
              type="button"
              onClick={() => setSubPanel('overview')}
              className="w-9 h-9 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center"
              aria-label="Voltar"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <h1 className="font-editorial text-lg font-bold">
              {isPt ? 'Atendimento ao cliente' : 'Customer Support'}
            </h1>
          </div>
        </div>

        <div className="max-w-xl mx-auto px-4 py-5 space-y-4">
          {settings?.supportContact && (
            <div className="bg-white border border-[#C6E1EE] rounded-2xl px-4 py-3 text-xs text-[#0F2744]">
              <span className="font-semibold">{isPt ? 'Canal de Atendimento: ' : 'Support Channel: '}</span>
              <span className="text-slate-600">{settings.supportContact}</span>
            </div>
          )}

          {notifications.length > 0 && (
            <div className="bg-white border border-[#C6E1EE] rounded-2xl overflow-hidden">
              <div className="px-4 py-3 border-b border-[#CBE5F2] flex items-center gap-2">
                <Bell className="w-4 h-4 text-[#2B7A96]" />
                <h2 className="font-editorial text-sm font-bold text-[#0F2744]">
                  {isPt ? 'Notificações' : 'Notifications'}
                </h2>
              </div>
              <div className="divide-y divide-slate-100 max-h-48 overflow-y-auto">
                {notifications.map((n) => (
                  <div
                    key={n.id}
                    className={`p-3.5 flex items-start justify-between gap-3 ${
                      n.read ? 'bg-white' : 'bg-[#F2F9FC]'
                    }`}
                  >
                    <div className="space-y-0.5">
                      <p className="text-xs font-semibold text-[#0F2744]">{n.title}</p>
                      <p className="text-xs text-slate-600">{n.message}</p>
                    </div>
                    {!n.read && (
                      <button
                        type="button"
                        onClick={() => void markNotificationRead(n.id).then(onRefreshData)}
                        className="text-[11px] font-semibold text-[#0B5ED7] whitespace-nowrap shrink-0 hover:underline"
                      >
                        {isPt ? 'Lida' : 'Mark read'}
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="bg-white border border-[#C6E1EE] rounded-2xl p-4 sm:p-5 space-y-3">
            <form onSubmit={handleCreateTicket} className="space-y-2.5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <input
                  type="text"
                  required
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder={isPt ? 'Assunto' : 'Subject'}
                  className="h-10 px-3 text-xs border border-[#BCE0EF] rounded-xl"
                />
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value as SupportTicketCategory)}
                  className="h-10 px-3 text-xs border border-[#BCE0EF] rounded-xl bg-white"
                >
                  <option value="deposits">{isPt ? 'Depósitos' : 'Deposits'}</option>
                  <option value="withdrawals">{isPt ? 'Levantamentos' : 'Withdrawals'}</option>
                  <option value="contracts">{isPt ? 'Contratos' : 'Contracts'}</option>
                  <option value="account">{isPt ? 'Conta' : 'Account'}</option>
                  <option value="technical">{isPt ? 'Técnico' : 'Technical'}</option>
                </select>
              </div>
              <textarea
                rows={3}
                required
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder={isPt ? 'Mensagem...' : 'Message...'}
                className="w-full p-3 text-xs border border-[#BCE0EF] rounded-xl"
              />
              {ticketMsg && <p className="text-xs text-[#15803D]">{ticketMsg}</p>}
              <button
                type="submit"
                disabled={ticketBusy || !isEmailVerified}
                className="w-full min-h-[42px] py-2 text-xs font-semibold text-white bg-[#2B7A96] hover:bg-[#1E5E76] rounded-full disabled:opacity-50"
              >
                {ticketBusy ? (isPt ? 'A enviar...' : 'Sending...') : 'Confirme'}
              </button>
            </form>

            {tickets.length > 0 && (
              <div className="pt-2 border-t border-slate-100 space-y-2">
                {tickets.map((tk) => (
                  <div key={tk.id} className="p-3 rounded-xl bg-[#F2F9FC] border border-[#D4EAF4] text-xs space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-[#0F2744]">{tk.subject}</span>
                      <span className="font-editorial text-[11px] text-[#0B5ED7] uppercase">{tk.status}</span>
                    </div>
                    <p className="text-slate-600">{tk.message}</p>
                    {tk.adminReply && (
                      <p className="text-[#15803D] pt-1 border-t border-[#D4EAF4]">
                        {tk.adminReply}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  // =========================================================================
  // MAIN ACCOUNT SCREEN ("Meu") matching Screenshots 150059 & 150415
  // =========================================================================
  return (
    <div className="min-h-screen bg-[#EBF6FA] text-[#0F2744] pb-24 md:pb-12">
      {/* Top Ocean-Blue Header Band */}
      <div className="bg-gradient-to-r from-[#0E3A68] via-[#1C5D99] to-[#468FC0] h-28 sm:h-32 px-4 pt-4">
        <div className="max-w-4xl mx-auto flex items-center justify-end text-white">
          {isAdmin && (
            <button
              type="button"
              onClick={() => onNavigate('admin')}
              className="px-3 py-1.5 text-xs font-semibold text-[#0F2744] bg-white rounded-lg hover:bg-sky-50 inline-flex items-center gap-1.5"
            >
              <ShieldCheck className="w-4 h-4 text-[#0B5ED7]" />
              {t.nav.admin}
            </button>
          )}
        </div>
      </div>

      <div className="max-w-4xl mx-auto px-3 sm:px-6 -mt-14 space-y-4">
        {/* Elevated White Profile & Balance Card matching Screenshots 150059 & 150415 */}
        <div className="bg-white border border-[#C6E1EE] rounded-2xl p-4 sm:p-6 shadow-sm space-y-4">
          <div className="flex items-center gap-3.5">
            <div className="w-12 h-12 rounded-full bg-[#EBF6FA] border border-[#AED8EA] flex items-center justify-center shrink-0">
              <Factory className="w-6 h-6 text-[#103D6E]" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="font-editorial text-base sm:text-lg font-bold text-[#0F2744] truncate tabular-nums">
                {user.phone && user.phone.startsWith('+258') && user.phone.length > 4
                  ? `+258 ${user.phone.slice(4)}`
                  : user.phone || user.referralCode}
              </p>
              <p className="font-editorial text-xs sm:text-sm text-slate-500 truncate">
                {isPt ? 'Meu código de convite' : 'My invite code'} :{' '}
                <strong className="font-editorial text-[#0F2744]">{user.referralCode}</strong>
              </p>
            </div>
          </div>

          <div className="flex items-center justify-between gap-4 pt-1">
            <div>
              <p className="font-editorial text-2xl sm:text-3xl font-bold text-[#0F2744] tabular-nums">
                MZN{user.availableBalance.toFixed(2)}
              </p>
              <p className="font-editorial text-xs text-slate-500 mt-0.5">
                {isPt ? 'Saldo da conta' : 'Account balance'}
              </p>
            </div>

            <div className="flex flex-col gap-2 w-32 sm:w-36 shrink-0">
              <button
                type="button"
                onClick={() => onGoWalletTab('withdraw')}
                className="min-h-[38px] px-3 py-1.5 text-xs sm:text-sm font-editorial font-semibold text-white bg-[#1D6D8A] hover:bg-[#16576F] rounded-lg cursor-pointer"
              >
                {isPt ? 'Retirada' : 'Withdraw'}
              </button>
              <button
                type="button"
                onClick={() => onGoWalletTab('deposit')}
                className="min-h-[38px] px-3 py-1.5 text-xs sm:text-sm font-editorial font-semibold text-white bg-[#2B7E9B] hover:bg-[#1D6D8A] rounded-lg cursor-pointer"
              >
                {isPt ? 'Recarregar' : 'Recharge'}
              </button>
            </div>
          </div>
        </div>

        {/* Direct Admin Console Banner for Admins */}
        {isAdmin && (
          <button
            type="button"
            onClick={() => onNavigate('admin')}
            className="w-full bg-[#103D6E] hover:bg-[#0B2A4D] text-white border border-[#0B2A4D] rounded-2xl px-4 py-3.5 flex items-center justify-between gap-3 shadow-xs cursor-pointer"
          >
            <div className="flex items-center gap-3">
              <ShieldCheck className="w-5 h-5 text-sky-200 shrink-0" />
              <div className="text-left">
                <p className="font-editorial text-sm font-bold">
                  {isPt ? 'Abrir Painel Administrativo' : 'Open Admin Console'}
                </p>
                <p className="text-[11px] text-sky-100/85">
                  {isPt
                    ? 'Depósitos, levantamentos, utilizadores, contratos e configurações'
                    : 'Deposits, withdrawals, users, contracts & settings'}
                </p>
              </div>
            </div>
            <span className="text-xs font-semibold px-3 py-1 rounded-lg bg-white/15">
              {isPt ? 'Aceder' : 'Open'}
            </span>
          </button>
        )}

        {/* 3-Column Light Icy-Blue Shortcut Bar */}
        <div className="bg-[#CFEAF4] border border-[#AED8EA] rounded-2xl p-3 sm:p-4 grid grid-cols-3 gap-2">
          <button
            type="button"
            onClick={() => onGoWalletTab('history')}
            className="flex flex-col items-center justify-center gap-2 py-2 px-1 rounded-xl hover:bg-white/50 cursor-pointer"
          >
            <div className="w-11 h-11 rounded-xl bg-teal-100 text-[#0F766E] flex items-center justify-center">
              <ReceiptText className="w-5 h-5" />
            </div>
            <span className="font-editorial text-xs sm:text-sm font-semibold text-[#0F2744] text-center leading-tight">
              {isPt ? 'Detalhes do saldo' : 'Balance details'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setSubPanel('bind')}
            className="flex flex-col items-center justify-center gap-2 py-2 px-1 rounded-xl hover:bg-white/50 cursor-pointer"
          >
            <div className="w-11 h-11 rounded-xl bg-emerald-100 text-[#15803D] flex items-center justify-center">
              <Wallet className="w-5 h-5" />
            </div>
            <span className="font-editorial text-xs sm:text-sm font-semibold text-[#0F2744] text-center leading-tight">
              {isPt ? 'Vincular conta' : 'Bind account'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setSubPanel('password')}
            className="flex flex-col items-center justify-center gap-2 py-2 px-1 rounded-xl hover:bg-white/50 cursor-pointer"
          >
            <div className="w-11 h-11 rounded-xl bg-indigo-100 text-[#3730A3] flex items-center justify-center">
              <Lock className="w-5 h-5" />
            </div>
            <span className="font-editorial text-xs sm:text-sm font-semibold text-[#0F2744] text-center leading-tight">
              {isPt ? 'Alterar senha de login' : 'Change password'}
            </span>
          </button>
        </div>

        {/* Wide Sign Out Button directly under shortcut bar */}
        <button
          type="button"
          onClick={onSignOut}
          className="w-full min-h-[48px] py-3 rounded-xl font-editorial text-base font-semibold text-white bg-[#1D6D8A] hover:bg-[#16576F] cursor-pointer"
        >
          {isPt ? 'Sair' : 'Sign out'}
        </button>
      </div>

      {/* Floating Customer Support Button */}
      <button
        type="button"
        onClick={() => setSubPanel('support')}
        aria-label={isPt ? 'Atendimento ao cliente' : 'Customer Support'}
        title={isPt ? 'Atendimento ao cliente' : 'Customer Support'}
        className="fixed bottom-20 md:bottom-6 right-4 z-30 w-12 h-12 rounded-full bg-white border-2 border-[#1D6D8A] shadow-md flex items-center justify-center text-[#103D6E] hover:bg-[#DCEFF7] cursor-pointer"
      >
        <Headphones className="w-5 h-5" />
        {notifications.filter((n) => !n.read).length > 0 && (
          <span className="absolute -top-1 -right-1 min-w-[20px] h-5 px-1 rounded-full bg-[#B91C1C] text-white font-editorial text-[10px] font-bold flex items-center justify-center tabular-nums">
            {notifications.filter((n) => !n.read).length}
          </span>
        )}
      </button>
    </div>
  );
}
