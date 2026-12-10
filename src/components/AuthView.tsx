import { signInWithPopup } from 'firebase/auth';
import { AlertCircle, Eye, EyeOff, Factory, Lock } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { auth, googleProvider } from '../firebase/config';
import { loginWithPhone, registerWithPhone } from '../services/session';
import type { LanguageCode, UserAccount } from '../types/industry';
import { MachineImage } from './MachineImage';

interface AuthViewProps {
  lang: LanguageCode;
  onSuccess: (sessionData?: { user: UserAccount; isAdmin: boolean }) => void;
}

type AuthMode = 'login' | 'register';

function generateCaptchaCode(): string {
  return String(Math.floor(1000 + Math.random() * 9000));
}

function VerificationCodeBox({
  code,
  onRefresh,
}: {
  code: string;
  onRefresh: () => void;
}) {
  const styles = useMemo(
    () => [
      { rotate: '-14deg', translateY: '2px' },
      { rotate: '9deg', translateY: '-3px' },
      { rotate: '-10deg', translateY: '3px' },
      { rotate: '12deg', translateY: '-4px' },
    ],
    []
  );

  return (
    <button
      type="button"
      onClick={onRefresh}
      aria-label="Código de verificação"
      title="Clique para gerar novo código"
      className="relative w-full h-12 bg-white border border-[#BCE0EF] rounded-xl flex items-center justify-center gap-2.5 select-none hover:border-[#1D6D8A] overflow-hidden cursor-pointer shadow-xs"
    >
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-2 top-1/2 -translate-y-1/2 h-px bg-[#1D6D8A]/15 -rotate-3"
      />
      {code.split('').map((digit, idx) => (
        <span
          key={`${idx}-${digit}`}
          style={{
            transform: `translateY(${styles[idx % styles.length].translateY}) rotate(${styles[idx % styles.length].rotate})`,
          }}
          className="relative inline-block font-editorial italic font-bold text-[22px] leading-none text-[#0F2744] tracking-tight"
        >
          {digit}
        </span>
      ))}
    </button>
  );
}

export function AuthView({ lang, onSuccess }: AuthViewProps) {
  const isPt = lang === 'pt';
  const [mode, setMode] = useState<AuthMode>('login');

  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [referralCode, setReferralCode] = useState('');

  const [captchaTarget, setCaptchaTarget] = useState<string>(() => generateCaptchaCode());
  const [captchaInput, setCaptchaInput] = useState('');

  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const ref = params.get('ref');
    if (ref) {
      setReferralCode(ref.trim().toUpperCase().slice(0, 24));
      setMode('register');
    }
  }, []);

  useEffect(() => {
    setErrorMsg('');
  }, [mode]);

  function refreshCaptcha() {
    setCaptchaTarget(generateCaptchaCode());
    setCaptchaInput('');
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

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg('');

    const digits = normalizeMozDigits(phone);
    if (digits.length < 6 || digits.length > 15) {
      setErrorMsg(
        isPt ? 'Por favor insira um número de telefone válido.' : 'Please enter a valid phone number.'
      );
      return;
    }

    if (password.length < 6) {
      setErrorMsg(isPt ? 'A senha deve ter pelo menos 6 caracteres.' : 'Password min 6 chars.');
      return;
    }

    if (mode === 'register') {
      if (password !== confirmPassword) {
        setErrorMsg(isPt ? 'As senhas não coincidem.' : 'Passwords do not match.');
        return;
      }
      if (captchaInput.replace(/\s+/g, '') !== captchaTarget) {
        setErrorMsg(isPt ? 'Código de verificação incorreto.' : 'Incorrect verification code.');
        refreshCaptcha();
        return;
      }

      setBusy(true);
      try {
        const result = await registerWithPhone({
          phone: digits,
          password,
          confirmPassword,
          referralCode,
          preferredLanguage: lang,
        });
        onSuccess({ user: result.user, isAdmin: result.isAdmin });
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : isPt ? 'Erro ao criar conta.' : 'Registration failed.');
      } finally {
        setBusy(false);
      }
      return;
    }

    setBusy(true);
    try {
      const result = await loginWithPhone({
        phone: digits,
        password,
      });
      onSuccess({ user: result.user, isAdmin: result.isAdmin });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : isPt ? 'Erro na autenticação.' : 'Authentication failed.');
    } finally {
      setBusy(false);
    }
  }

  async function handleAdminGoogleLogin() {
    setBusy(true);
    setErrorMsg('');
    try {
      await signInWithPopup(auth, googleProvider);
      onSuccess();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro no acesso administrativo.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#EBF6FA] text-[#0F2744] flex flex-col">
      {/* Top Ocean Header with Industrial Photo Backdrop & Circular Logo */}
      <div className="relative bg-[#0E325C] pt-11 pb-22 px-4 overflow-hidden">
        <div className="absolute inset-0 opacity-30">
          <MachineImage imageKey="hero_plant" alt="INDUSTRY VIP" className="w-full h-full object-cover" />
        </div>
        <div className="relative max-w-md mx-auto flex flex-col items-center text-center space-y-2">
          <div className="w-16 h-16 rounded-full bg-white shadow-lg flex items-center justify-center border-2 border-[#BCE0EF]">
            <Factory className="w-8 h-8 text-[#0E325C]" />
          </div>
          <h1 className="font-editorial text-xl font-bold text-white tracking-wide drop-shadow-xs">
            INDUSTRY VIP
          </h1>
          <p className="font-editorial text-xs text-sky-100/90 tracking-wide">
            Invista • Ganhe • Cresça
          </p>
        </div>
      </div>

      {/* Overlapping Icy-Blue Auth Card */}
      <div className="flex-1 px-4 pb-10 -mt-11 relative z-10">
        <div className="max-w-md mx-auto bg-[#CBE8F5] border border-[#9ECDE1] rounded-2xl p-5 sm:p-6 shadow-lg space-y-3.5">
          {errorMsg && (
            <div className="p-3 rounded-xl border border-red-200 bg-red-50 flex items-start gap-2 text-xs text-red-800">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-3">
            {/* Phone Number (+258) */}
            <div className="flex items-center gap-2.5 bg-white border border-[#BCE0EF] focus-within:border-[#1D6D8A] focus-within:ring-2 focus-within:ring-[#1D6D8A]/15 rounded-xl px-3.5 h-12">
              <span className="text-sm font-semibold text-[#6D5BD0] shrink-0">+258</span>
              <input
                type="tel"
                inputMode="numeric"
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder={isPt ? 'Por favor insira o número de telefone' : 'Phone number'}
                className="flex-1 text-sm text-[#0F2744] placeholder:text-slate-400 focus:outline-none tabular-nums"
              />
            </div>

            {/* Password */}
            <div className="flex items-center gap-2.5 bg-white border border-[#BCE0EF] rounded-xl px-3.5 h-12">
              <Lock className="w-4 h-4 text-[#6D5BD0] shrink-0" />
              <input
                type={showPassword ? 'text' : 'password'}
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={isPt ? 'Por favor insira a senha' : 'Please enter password'}
                className="flex-1 text-sm text-[#0F2744] placeholder:text-slate-400 focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                className="text-[#6D5BD0]/75 hover:text-[#0F2744] p-1"
                aria-label="Mostrar senha"
              >
                {showPassword ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
              </button>
            </div>

            {/* Registration-only fields matching Screenshot 150109 */}
            {mode === 'register' && (
              <>
                <div className="flex items-center gap-2.5 bg-white border border-[#BCE0EF] rounded-xl px-3.5 h-12">
                  <Lock className="w-4 h-4 text-[#6D5BD0] shrink-0" />
                  <input
                    type={showConfirmPassword ? 'text' : 'password'}
                    required
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder={isPt ? 'Confirmar senha' : 'Confirm password'}
                    className="flex-1 text-sm text-[#0F2744] placeholder:text-slate-400 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirmPassword((v) => !v)}
                    className="text-[#6D5BD0]/75 hover:text-[#0F2744] p-1"
                    aria-label="Mostrar confirmação"
                  >
                    {showConfirmPassword ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
                  </button>
                </div>

                <div className="flex items-center gap-2.5 bg-white border border-[#BCE0EF] rounded-xl px-3.5 h-12">
                  <Lock className="w-4 h-4 text-[#6D5BD0] shrink-0" />
                  <input
                    type="text"
                    value={referralCode}
                    onChange={(e) => setReferralCode(e.target.value)}
                    placeholder={isPt ? 'Digite o código de convite' : 'Invite code'}
                    className="flex-1 text-sm text-[#0F2744] placeholder:text-slate-400 focus:outline-none"
                  />
                </div>

                {/* Verification Code Row matching Screenshot 150109 ("Código de verificação" + tilted digits) */}
                <div className="grid grid-cols-12 gap-2.5 items-center">
                  <div className="col-span-7 bg-white border border-[#BCE0EF] rounded-xl px-3.5 h-12 flex items-center">
                    <input
                      type="text"
                      inputMode="numeric"
                      maxLength={4}
                      required
                      value={captchaInput}
                      onChange={(e) => setCaptchaInput(e.target.value.replace(/\D/g, '').slice(0, 4))}
                      placeholder={isPt ? 'Código de verificação' : 'Verification code'}
                      className="w-full text-sm text-[#0F2744] placeholder:text-slate-400 focus:outline-none"
                    />
                  </div>
                  <div className="col-span-5">
                    <VerificationCodeBox code={captchaTarget} onRefresh={refreshCaptcha} />
                  </div>
                </div>
              </>
            )}

            {/* Rounded Action Buttons with crisp WCAG AA contrast */}
            <div className="pt-2 space-y-2.5">
              <button
                type="submit"
                disabled={busy}
                className="w-full min-h-[46px] py-2.5 rounded-full font-editorial text-sm sm:text-base font-semibold text-white bg-[#1D6D8A] hover:bg-[#16576F] shadow-sm disabled:opacity-60 cursor-pointer"
              >
                {busy
                  ? isPt
                    ? 'A processar...'
                    : 'Processing...'
                  : mode === 'login'
                  ? isPt
                    ? 'Ligar'
                    : 'Sign in'
                  : isPt
                  ? 'Registre-se agora'
                  : 'Register now'}
              </button>

              {mode === 'login' ? (
                <button
                  type="button"
                  onClick={() => {
                    setMode('register');
                    refreshCaptcha();
                  }}
                  className="w-full min-h-[46px] py-2.5 rounded-full font-editorial text-sm sm:text-base font-semibold text-white bg-[#2B7E9B] hover:bg-[#1D6D8A] shadow-xs cursor-pointer"
                >
                  {isPt ? 'Registre-se agora' : 'Register now'}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setMode('login')}
                  className="w-full min-h-[46px] py-2.5 rounded-full font-editorial text-sm sm:text-base font-semibold text-white bg-[#2B7E9B] hover:bg-[#1D6D8A] shadow-xs cursor-pointer"
                >
                  {isPt ? 'Faça login agora' : 'Sign in now'}
                </button>
              )}
            </div>
          </form>

          <div className="pt-1 border-t border-[#9ECDE1]/60 flex justify-center">
            <button
              type="button"
              disabled={busy}
              onClick={handleAdminGoogleLogin}
              className="px-4 py-1.5 text-xs font-semibold text-[#0F2744] bg-white/80 hover:bg-white border border-[#9ECDE1] rounded-full cursor-pointer"
            >
              {isPt ? 'Acesso Administrativo' : 'Admin Access'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
