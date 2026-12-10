import {
  ArrowDownToLine,
  Headphones,
  UserPlus,
  Wallet,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import type { AppRoute, IndustrialProduct, LanguageCode, PlatformSettings } from '../types/industry';
import { MachineImage } from './MachineImage';
import { VipProductCard } from './VipProductCard';

interface LandingPageProps {
  products: IndustrialProduct[];
  isSeeded: boolean;
  lang: LanguageCode;
  isAuthenticated: boolean;
  settings?: PlatformSettings;
  unreadNotifications?: number;
  onNavigate: (route: AppRoute) => void;
  onGoWalletTab: (tab: 'deposit' | 'withdraw' | 'history') => void;
  onGoSupport: () => void;
  onSelectProduct: (product: IndustrialProduct) => void;
}

export function LandingPage({
  products,
  isSeeded,
  lang,
  isAuthenticated,
  settings,
  unreadNotifications = 0,
  onNavigate,
  onGoWalletTab,
  onGoSupport,
  onSelectProduct,
}: LandingPageProps) {
  const isPt = lang === 'pt';
  const [showWelcomeModal, setShowWelcomeModal] = useState(false);

  useEffect(() => {
    if (!isAuthenticated) return;
    try {
      const seen = sessionStorage.getItem('industry_vip_welcome_seen');
      if (!seen) {
        setShowWelcomeModal(true);
      }
    } catch {
      setShowWelcomeModal(true);
    }
  }, [isAuthenticated]);

  function dismissWelcomeModal() {
    setShowWelcomeModal(false);
    try {
      sessionStorage.setItem('industry_vip_welcome_seen', '1');
    } catch {
      // ignore
    }
  }

  return (
    <div className="bg-[#EBF6FA] text-[#0F2744] pb-24 md:pb-10">
      {/* 1. Welcome Banner matching Screenshots 150041 & 150602 (Clean, zero extra text blocks) */}
      <section className="max-w-5xl mx-auto px-3 sm:px-6 pt-3 sm:pt-5">
        <div className="relative rounded-2xl overflow-hidden border border-[#9ECDE1] bg-[#0B2A4D] shadow-sm">
          <div className="h-36 sm:h-52 w-full">
            <MachineImage
              imageKey="hero_plant"
              alt="INDUSTRY VIP"
              className="w-full h-full object-cover opacity-70"
            />
          </div>
          <div className="absolute inset-0 bg-gradient-to-b from-[#0A274A]/85 via-[#0A274A]/25 to-[#0A274A]/80 flex flex-col justify-between p-4 sm:p-6">
            <div className="text-center space-y-1">
              <p className="font-editorial text-lg sm:text-2xl font-bold text-white tracking-tight drop-shadow-xs">
                {isPt ? 'Bem-vindo ao INDUSTRY VIP!' : 'Welcome to INDUSTRY VIP!'}
              </p>
              <p className="font-editorial text-xs sm:text-sm text-sky-100/90 tracking-wide">
                Invista • Ganhe • Cresça
              </p>
            </div>
          </div>
        </div>

        {/* 2. 3-Tile Action Hub */}
        <div className="mt-3.5 grid grid-cols-12 gap-3">
          <button
            type="button"
            onClick={() => onNavigate('team')}
            className="col-span-5 bg-gradient-to-b from-[#E1F1F8] to-[#C6E5F3] border border-[#A5D3E6] rounded-xl p-4 flex flex-col items-center justify-center gap-2.5 min-h-[124px] hover:border-[#1D6D8A] hover:-translate-y-0.5 shadow-xs cursor-pointer"
          >
            <div className="w-11 h-11 rounded-full bg-[#12375B] text-white flex items-center justify-center shadow-xs">
              <UserPlus className="w-5 h-5" />
            </div>
            <span className="font-editorial text-sm sm:text-base font-semibold text-[#102E4F] text-center leading-tight">
              {isPt ? 'Convide amigos' : 'Invite friends'}
            </span>
          </button>

          <div className="col-span-7 flex flex-col gap-3">
            <button
              type="button"
              onClick={() => onGoWalletTab('deposit')}
              className="flex-1 bg-gradient-to-r from-[#E1F1F8] to-[#C6E5F3] border border-[#A5D3E6] rounded-xl px-4 py-3 flex items-center justify-between gap-3 min-h-[56px] hover:border-[#1D6D8A] hover:-translate-y-0.5 shadow-xs cursor-pointer"
            >
              <span className="font-editorial text-sm sm:text-base font-semibold text-[#102E4F]">
                {isPt ? 'Recarregar' : 'Recharge'}
              </span>
              <div className="w-9 h-9 rounded-lg bg-[#12375B] text-amber-300 flex items-center justify-center shrink-0">
                <Wallet className="w-5 h-5" />
              </div>
            </button>

            <button
              type="button"
              onClick={() => onGoWalletTab('withdraw')}
              className="flex-1 bg-gradient-to-r from-[#E1F1F8] to-[#C6E5F3] border border-[#A5D3E6] rounded-xl px-4 py-3 flex items-center justify-between gap-3 min-h-[56px] hover:border-[#1D6D8A] hover:-translate-y-0.5 shadow-xs cursor-pointer"
            >
              <span className="font-editorial text-sm sm:text-base font-semibold text-[#102E4F]">
                {isPt ? 'Retirada' : 'Withdraw'}
              </span>
              <div className="w-9 h-9 rounded-lg bg-[#12375B] text-emerald-300 flex items-center justify-center shrink-0">
                <ArrowDownToLine className="w-5 h-5" />
              </div>
            </button>
          </div>
        </div>
      </section>

      {/* 3. VIP Equipment Catalog Stack (Exact screenshot card pattern, zero extra text walls) */}
      <section className="max-w-5xl mx-auto px-3 sm:px-6 mt-4">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
          {products.map((product) => (
            <VipProductCard
              key={product.id}
              product={product}
              lang={lang}
              isSeeded={isSeeded}
              onSelect={onSelectProduct}
            />
          ))}
        </div>
      </section>

      {/* Floating Customer Support Button */}
      <button
        type="button"
        onClick={onGoSupport}
        aria-label={isPt ? 'Atendimento ao cliente' : 'Customer Support'}
        title={isPt ? 'Atendimento ao cliente' : 'Customer Support'}
        className="fixed bottom-20 md:bottom-6 right-4 z-30 w-12 h-12 rounded-full bg-white border-2 border-[#1D6D8A] shadow-md flex items-center justify-center text-[#103D6E] hover:bg-[#DCEFF7] cursor-pointer"
      >
        <Headphones className="w-5 h-5" />
        {unreadNotifications > 0 && (
          <span className="absolute -top-1 -right-1 min-w-[20px] h-5 px-1 rounded-full bg-[#B91C1C] text-white font-editorial text-[10px] font-bold flex items-center justify-center tabular-nums">
            {unreadNotifications}
          </span>
        )}
      </button>

      {/* Welcome Notice Modal */}
      {showWelcomeModal && (
        <div className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="max-w-sm w-full bg-[#CEEAF4] border-2 border-[#94CBE0] rounded-2xl p-4 sm:p-5 shadow-xl space-y-4">
            <h2 className="font-editorial text-lg font-bold text-[#0F2744] text-center">
              INDUSTRY VIP
            </h2>

            <div className="bg-white border border-[#BCE0EF] rounded-xl p-4 space-y-1.5 font-editorial text-xs sm:text-sm leading-relaxed text-[#B91C1C] font-medium whitespace-pre-line">
              {settings?.welcomeNotice
                ? settings.welcomeNotice
                : isPt
                ? '1. VIP Especial limitado a 30 unidades.\n2. Depósito mínimo de 250 MZN via M-PESA ou Movitel.\n3. Levantamento mínimo de 100 MZN até ao saldo disponível.\n4. Horário de saque: segunda a sexta das 9h às 21h.'
                : '1. VIP Especial capped at 30 units.\n2. Minimum deposit: 250 MZN via M-PESA or Movitel.\n3. Minimum withdrawal: 100 MZN within available balance.\n4. Withdrawal hours: Monday to Friday, 9am to 9pm.'}
            </div>

            <div className="space-y-2.5">
              <button
                type="button"
                onClick={dismissWelcomeModal}
                className="w-full min-h-[44px] py-2 rounded-full font-editorial text-sm font-semibold text-white bg-[#1D6D8A] hover:bg-[#16576F] cursor-pointer"
              >
                OK
              </button>
              <button
                type="button"
                onClick={() => {
                  dismissWelcomeModal();
                  onGoSupport();
                }}
                className="w-full min-h-[44px] py-2 rounded-full font-editorial text-sm font-semibold text-white bg-[#2B7E9B] hover:bg-[#1D6D8A] inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <Headphones className="w-4 h-4" />
                {isPt ? 'Atendimento ao cliente' : 'Customer Support'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
