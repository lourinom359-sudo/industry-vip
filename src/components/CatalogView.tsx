import { AlertCircle, CheckCircle2, Factory, Headphones, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { formatMT } from '../data/catalog';
import { TRANSLATIONS } from '../i18n/translations';
import { purchaseVipProduct } from '../services/firestoreService';
import type {
  EquipmentContract,
  IndustrialProduct,
  LanguageCode,
  UserAccount,
} from '../types/industry';
import { MachineImage } from './MachineImage';
import { VipProductCard } from './VipProductCard';

interface CatalogViewProps {
  products: IndustrialProduct[];
  contracts: EquipmentContract[];
  isSeeded: boolean;
  user: UserAccount | null;
  isEmailVerified: boolean;
  lang: LanguageCode;
  initialProductId?: string | null;
  initialViewMode?: 'catalog' | 'mine';
  onClearInitialProduct?: () => void;
  onClearInitialViewMode?: () => void;
  onRequireAuth: () => void;
  onGoWallet: () => void;
  onGoSupport: () => void;
  onPurchaseSuccess: (contractId: string) => void;
}

export function CatalogView({
  products,
  contracts,
  isSeeded,
  user,
  isEmailVerified,
  lang,
  initialProductId,
  initialViewMode,
  onClearInitialProduct,
  onClearInitialViewMode,
  onRequireAuth,
  onGoWallet,
  onGoSupport,
  onPurchaseSuccess,
}: CatalogViewProps) {
  const t = TRANSLATIONS[lang];
  const isPt = lang === 'pt';

  const [viewMode, setViewMode] = useState<'catalog' | 'mine'>(initialViewMode || 'catalog');
  const [selectedProduct, setSelectedProduct] = useState<IndustrialProduct | null>(null);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  useEffect(() => {
    if (initialViewMode) {
      setViewMode(initialViewMode);
      onClearInitialViewMode?.();
    }
  }, [initialViewMode, onClearInitialViewMode]);

  useEffect(() => {
    if (!initialProductId) return;
    const found = products.find((p) => p.id === initialProductId);
    if (found && user && !(found.isLimited && found.availableUnits <= 0)) {
      setViewMode('catalog');
      setSelectedProduct(found);
    }
    onClearInitialProduct?.();
  }, [initialProductId, products, user, onClearInitialProduct]);

  async function handleConfirmPurchase() {
    if (!selectedProduct) return;
    if (!user) {
      onRequireAuth();
      return;
    }
    if (!isSeeded) {
      setErrorMsg(
        isPt
          ? 'Catálogo em modo de pré-visualização. O administrador deve inicializar os produtos na base de dados.'
          : 'Catalog is in preview mode. An administrator must seed the products first.'
      );
      return;
    }
    setBusy(true);
    setErrorMsg('');
    try {
      const contractId = await purchaseVipProduct(selectedProduct.id);
      setSelectedProduct(null);
      setViewMode('mine');
      setSuccessMsg(
        isPt
          ? `Compra confirmada (${contractId}). Consulte o seu produto ativo abaixo.`
          : `Contract ${contractId} registered successfully.`
      );
      onPurchaseSuccess(contractId);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : isPt ? 'Falha ao contratar equipamento.' : 'Purchase failed.'
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#EBF6FA] text-[#0F2744]">
      <div className="max-w-5xl mx-auto px-3 sm:px-6 py-5 pb-24 md:pb-12 space-y-5">
        {/* Top Balance / Catalog Bar matching Screenshot 150311 */}
        <div className="bg-gradient-to-r from-[#0E3A68] to-[#2B7A96] text-white rounded-2xl p-4 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="w-11 h-11 rounded-full bg-white flex items-center justify-center shrink-0">
              <Factory className="w-5 h-5 text-[#103D6E]" />
            </div>
            <div className="space-y-0.5">
              <h1 className="font-editorial text-xl sm:text-2xl font-bold">
                {viewMode === 'mine'
                  ? isPt
                    ? 'Meus produtos'
                    : 'My Products'
                  : 'VIP'}
              </h1>
            </div>
          </div>

          {user && (
            <div className="bg-white/15 border border-white/20 rounded-xl px-4 py-2.5 shrink-0">
              <p className="text-[11px] text-sky-100">{t.wallet.availableBalance}</p>
              <p className="font-editorial text-lg font-bold text-white tabular-nums">
                {formatMT(user.availableBalance)}
              </p>
            </div>
          )}
        </div>

        {/* Toggle between Catálogo VIP & Meus produtos */}
        <div className="inline-flex p-1 bg-white border border-[#CBE5F2] rounded-xl">
          <button
            type="button"
            onClick={() => setViewMode('catalog')}
            className={`px-4 py-2 text-xs font-semibold rounded-lg cursor-pointer ${
              viewMode === 'catalog'
                ? 'bg-[#1D6D8A] text-white'
                : 'text-[#0F2744] hover:bg-[#EBF6FA]'
            }`}
          >
            {isPt ? 'Catálogo VIP' : 'VIP Catalog'}
          </button>
          <button
            type="button"
            onClick={() => setViewMode('mine')}
            className={`px-4 py-2 text-xs font-semibold rounded-lg cursor-pointer ${
              viewMode === 'mine'
                ? 'bg-[#1D6D8A] text-white'
                : 'text-[#0F2744] hover:bg-[#EBF6FA]'
            }`}
          >
            {isPt ? `Meus produtos (${contracts.length})` : `My products (${contracts.length})`}
          </button>
        </div>

        {!isSeeded && viewMode === 'catalog' && (
          <div className="p-3.5 rounded-xl border border-amber-300 bg-amber-50 text-xs text-amber-900">
            {isPt
              ? 'Catálogo em modo provisório de consulta. Um administrador deve inicializar os registos na base de dados antes de concluir contratações.'
              : 'Catalog is in provisional preview mode. An administrator must initialize the database records before purchases can be completed.'}
          </div>
        )}

        {successMsg && (
          <div className="p-4 rounded-xl border border-emerald-300 bg-emerald-50 flex items-center justify-between gap-4 text-xs sm:text-sm text-emerald-900">
            <div className="flex items-center gap-2.5">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{successMsg}</span>
            </div>
            <button type="button" onClick={() => setSuccessMsg('')} className="text-xs underline">
              {isPt ? 'Fechar' : 'Dismiss'}
            </button>
          </div>
        )}

        {viewMode === 'catalog' ? (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
            {products.map((product) => (
              <VipProductCard
                key={product.id}
                product={product}
                lang={lang}
                isSeeded={isSeeded}
                onSelect={(prod) => {
                  setErrorMsg('');
                  if (!user) {
                    onRequireAuth();
                    return;
                  }
                  setSelectedProduct(prod);
                }}
              />
            ))}
          </div>
        ) : contracts.length === 0 ? (
          <div className="bg-white border border-[#CBE5F2] rounded-2xl p-8 text-center space-y-3">
            <p className="text-sm text-slate-600">
              {isPt
                ? 'Ainda não adquiriu nenhum equipamento industrial.'
                : 'You have not purchased any industrial equipment yet.'}
            </p>
            <button
              type="button"
              onClick={() => setViewMode('catalog')}
              className="px-4 py-2 text-xs font-semibold text-white bg-[#2B7A96] rounded-xl hover:bg-[#1E5E76]"
            >
              {isPt ? 'Explorar catálogo VIP' : 'Browse VIP catalog'}
            </button>
          </div>
        ) : (
          /* Meus Produtos Card List matching Screenshot 150311 */
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
            {contracts.map((c) => {
              const matchedProd = products.find((p) => p.id === c.productId);
              const imageKey = matchedProd?.imageKey || 'cnc_milling';
              return (
                <article
                  key={c.id}
                  className="bg-[#CFEAF4] border border-[#AED8EA] rounded-2xl p-4 space-y-2.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-editorial text-sm font-bold text-[#0F2744]">
                      {c.productCode.startsWith('VIP ') ? c.productCode.replace(' ', '') : c.productCode}
                    </span>
                    <span className="font-editorial text-[11px] font-semibold text-[#1E4E75]">
                      {c.status === 'active'
                        ? isPt
                          ? 'Ativo'
                          : 'Active'
                        : c.status === 'completed'
                        ? isPt
                          ? 'Concluído'
                          : 'Completed'
                        : isPt
                        ? 'Aguarda contrato real'
                        : 'Pending verification'}
                    </span>
                  </div>

                  <div className="flex items-center gap-3">
                    <div className="w-24 h-24 rounded-xl bg-white border border-[#BCE0EF] overflow-hidden shrink-0">
                      <MachineImage
                        imageKey={imageKey}
                        alt={c.productName}
                        className="w-full h-full object-cover"
                      />
                    </div>

                    <div className="flex-1 bg-white rounded-xl px-3.5 py-2 divide-y divide-slate-100 border border-[#DFEFF6] text-xs sm:text-sm">
                      <div className="flex items-center justify-between py-1.5">
                        <span className="font-editorial text-slate-500">
                          {isPt ? 'Renda diária' : 'Daily revenue'}
                        </span>
                        <span className="font-editorial font-bold text-[#15803D] tabular-nums">
                          {c.projectedDailyRevenue.toFixed(2)}
                        </span>
                      </div>
                      <div className="flex items-center justify-between py-1.5">
                        <span className="font-editorial text-slate-500">
                          {isPt ? 'Dias válidos' : 'Valid days'}
                        </span>
                        <span className="font-editorial font-bold text-[#15803D] tabular-nums">
                          {c.durationDays} {isPt ? 'Dias' : 'Days'}
                        </span>
                      </div>
                      <div className="flex items-center justify-between py-1.5">
                        <span className="font-editorial text-slate-500">
                          {isPt ? 'Renda total corrente' : 'Realized revenue'}
                        </span>
                        <span className="font-editorial font-bold text-[#15803D] tabular-nums">
                          {c.realizedRevenue.toFixed(2)}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="text-center pt-1 border-t border-[#AED8EA] text-xs text-[#0F2744]">
                    <p className="font-editorial">
                      {isPt ? 'Prazo contratual e referência de locação' : 'Contract end & lease reference'}
                    </p>
                    <p className="font-editorial font-bold mt-0.5 tabular-nums">
                      {typeof c.endDate === 'string'
                        ? new Date(c.endDate).toLocaleDateString('pt-PT')
                        : c.endDate?.toDate
                        ? c.endDate.toDate().toLocaleDateString('pt-PT')
                        : '—'}{' '}
                      · {c.leaseReference || (isPt ? 'Aguarda verificação' : 'Awaiting proof')}
                    </p>
                  </div>
                </article>
              );
            })}
          </div>
        )}

      </div>

      {/* Purchase Confirmation Modal */}
      {selectedProduct && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="max-w-md w-full bg-white border border-[#AED8EA] rounded-2xl p-5 sm:p-6 space-y-4">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-xs font-semibold text-[#2B7A96]">{selectedProduct.code}</p>
                <h3 className="font-editorial text-lg font-bold text-[#0F2744]">
                  {isPt ? 'Confirmar Compra' : 'Confirm Lease Purchase'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedProduct(null)}
                className="p-1 text-slate-400 hover:text-slate-700"
                aria-label="Fechar"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="border border-[#CBE5F2] rounded-xl p-4 bg-[#F2F9FC] space-y-2 text-xs">
              <div className="flex justify-between gap-2">
                <span className="text-slate-500">{isPt ? 'Equipamento' : 'Equipment'}</span>
                <span className="font-semibold text-[#0F2744] text-right">
                  {isPt ? selectedProduct.name : selectedProduct.nameEn}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">{isPt ? 'Preço' : 'Price'}</span>
                <span className="font-editorial font-bold text-[#15803D] tabular-nums">
                  {formatMT(selectedProduct.price)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">{isPt ? 'Renda diária projetada' : 'Projected daily'}</span>
                <span className="font-editorial font-semibold text-[#15803D] tabular-nums">
                  {formatMT(selectedProduct.projectedDailyRevenue)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">{isPt ? 'Dias válidos' : 'Valid days'}</span>
                <span className="font-editorial font-semibold text-[#0F2744] tabular-nums">
                  {selectedProduct.durationDays} {isPt ? 'Dias' : 'Days'}
                </span>
              </div>
              <div className="flex justify-between pt-1.5 border-t border-[#D4EAF4]">
                <span className="text-slate-500">{isPt ? 'Saldo da conta' : 'Account balance'}</span>
                <span className="font-editorial font-bold text-[#0F2744] tabular-nums">
                  {formatMT(user?.availableBalance || 0)}
                </span>
              </div>
              {selectedProduct.isLimited && (
                <div className="flex justify-between">
                  <span className="text-slate-500">{isPt ? 'Unidades disponíveis' : 'Units left'}</span>
                  <span className="font-editorial font-semibold text-[#0B5ED7] tabular-nums">
                    {selectedProduct.availableUnits} / {selectedProduct.totalUnits}
                  </span>
                </div>
              )}
            </div>

            {!isEmailVerified && (
              <div className="p-3 rounded-lg border border-amber-200 bg-amber-50 text-xs text-amber-900">
                {isPt
                  ? 'É necessário confirmar o seu e-mail antes de efetuar compras.'
                  : 'Please verify your email address before purchasing.'}
              </div>
            )}

            {user && user.availableBalance < selectedProduct.price && (
              <div className="p-3 rounded-lg border border-red-200 bg-red-50 text-xs text-red-800 space-y-2">
                <p>
                  {isPt
                    ? 'Saldo disponível insuficiente. Clique em Recarregar para efetuar um depósito validado.'
                    : 'Insufficient available balance. Please complete a verified deposit first.'}
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedProduct(null);
                    onGoWallet();
                  }}
                  className="font-semibold underline text-[#0F2744]"
                >
                  {isPt ? 'Ir para Recarregar' : 'Go to Recharge'}
                </button>
              </div>
            )}

            {errorMsg && (
              <div className="p-3 rounded-lg border border-red-200 bg-red-50 flex items-start gap-2 text-xs text-red-800">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{errorMsg}</span>
              </div>
            )}

            <p className="text-[11px] text-slate-500 leading-relaxed">{t.disclaimer.body}</p>

            <div className="flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setSelectedProduct(null)}
                className="min-h-[42px] px-4 py-2 text-xs font-semibold text-slate-700 border border-slate-300 rounded-lg hover:bg-slate-50"
              >
                {isPt ? 'Cancelar' : 'Cancel'}
              </button>
              <button
                type="button"
                disabled={
                  busy ||
                  !isSeeded ||
                  !isEmailVerified ||
                  !user ||
                  user.availableBalance < selectedProduct.price ||
                  (selectedProduct.isLimited && selectedProduct.availableUnits <= 0)
                }
                onClick={handleConfirmPurchase}
                className="min-h-[42px] px-5 py-2 text-xs font-semibold text-white bg-[#1D6D8A] rounded-lg hover:bg-[#16576F] disabled:opacity-50 cursor-pointer"
              >
                {busy
                  ? isPt
                    ? 'A validar...'
                    : 'Validating...'
                  : isPt
                  ? 'Confirmar Compra'
                  : 'Confirm Purchase'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Floating Customer Support Button matching Screenshot 150311 */}
      <button
        type="button"
        onClick={onGoSupport}
        aria-label={isPt ? 'Atendimento ao cliente' : 'Customer Support'}
        title={isPt ? 'Atendimento ao cliente' : 'Customer Support'}
        className="fixed bottom-20 md:bottom-6 right-4 z-30 w-12 h-12 rounded-full bg-white border-2 border-[#2B7A96] shadow-md flex items-center justify-center text-[#103D6E] hover:bg-[#DCEFF7] transition-colors cursor-pointer"
      >
        <Headphones className="w-5 h-5" />
      </button>
    </div>
  );
}
