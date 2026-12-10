import type { IndustrialProduct, LanguageCode } from '../types/industry';
import { MachineImage } from './MachineImage';

interface VipProductCardProps {
  product: IndustrialProduct;
  lang: LanguageCode;
  isSeeded: boolean;
  onSelect: (product: IndustrialProduct) => void;
}

function formatCleanAmount(value: number): string {
  return value.toFixed(2);
}

export function VipProductCard({
  product,
  lang,
  isSeeded,
  onSelect,
}: VipProductCardProps) {
  const isPt = lang === 'pt';
  const soldOut = product.isLimited && product.availableUnits <= 0;
  const disabled = soldOut || !product.active;

  const displayTitle = product.code.startsWith('VIP ') ? product.code.replace(' ', '') : product.code;

  return (
    <article className="bg-[#CFEAF4] border border-[#A5D3E6] hover:border-[#1D6D8A] rounded-xl p-3.5 sm:p-4 flex flex-col justify-between shadow-xs">
      <div>
        <div className="flex items-baseline justify-between gap-2 mb-2.5">
          <h3 className="font-editorial text-xl sm:text-2xl font-bold text-[#0F2744] leading-tight">
            {displayTitle}
          </h3>

          {product.isLimited && (
            <span
              className={`font-editorial text-xs font-semibold tabular-nums whitespace-nowrap shrink-0 ${
                soldOut ? 'text-[#B91C1C]' : 'text-[#0B4F82]'
              }`}
            >
              {soldOut
                ? isPt
                  ? '0 / 30 Esgotado'
                  : '0 / 30 Sold Out'
                : `${product.availableUnits} / ${product.totalUnits} ${isPt ? 'unid.' : 'units'}`}
            </span>
          )}
        </div>

        {product.isLimited && product.totalUnits > 0 && (
          <div className="mb-2.5 h-1.5 w-full bg-white/80 rounded-full overflow-hidden border border-[#BCE0EF]">
            <div
              className={`h-full rounded-full ${soldOut ? 'bg-[#B91C1C]' : 'bg-[#1D6D8A]'}`}
              style={{
                width: `${Math.min(100, Math.max(0, (product.availableUnits / product.totalUnits) * 100))}%`,
              }}
            />
          </div>
        )}

        <div className="flex items-center gap-3">
          <div className="w-24 h-24 sm:w-32 sm:h-28 rounded-lg bg-white border border-[#BCE0EF] overflow-hidden shrink-0">
            <MachineImage
              imageKey={product.imageKey}
              alt={`${product.code} - ${isPt ? product.name : product.nameEn}`}
              className="w-full h-full object-cover"
            />
          </div>

          <div className="flex-1 bg-white rounded-lg px-3 sm:px-3.5 py-1.5 divide-y divide-slate-100 border border-[#DFEFF6]">
            <div className="flex items-center justify-between gap-2 py-2">
              <span className="font-editorial text-xs sm:text-sm text-slate-500">
                {isPt ? 'Renda diária' : 'Daily revenue'}
              </span>
              <span className="font-editorial font-bold text-sm sm:text-base text-[#15803D] tabular-nums whitespace-nowrap">
                {formatCleanAmount(product.projectedDailyRevenue)}
              </span>
            </div>

            <div className="flex items-center justify-between gap-2 py-2">
              <span className="font-editorial text-xs sm:text-sm text-slate-500">
                {isPt ? 'Dias válidos' : 'Valid days'}
              </span>
              <span className="font-editorial font-bold text-sm sm:text-base text-[#15803D] tabular-nums whitespace-nowrap">
                {product.durationDays} {isPt ? 'Dias' : 'Days'}
              </span>
            </div>

            <div className="flex items-center justify-between gap-2 py-2">
              <span className="font-editorial text-xs sm:text-sm text-slate-500">
                {isPt ? 'Preço' : 'Price'}
              </span>
              <span className="font-editorial font-bold text-sm sm:text-base text-[#15803D] tabular-nums whitespace-nowrap">
                {formatCleanAmount(product.price)}
              </span>
            </div>
          </div>
        </div>
      </div>

      <button
        type="button"
        disabled={disabled}
        onClick={() => onSelect(product)}
        className={`w-full mt-3 min-h-[44px] py-2.5 px-4 rounded-lg font-editorial font-semibold text-sm sm:text-base ${
          disabled
            ? 'bg-slate-200 text-slate-500 cursor-not-allowed'
            : 'bg-[#1D6D8A] hover:bg-[#16576F] text-white shadow-xs cursor-pointer'
        }`}
      >
        {soldOut
          ? isPt
            ? 'Esgotado'
            : 'Sold out'
          : !product.active
          ? isPt
            ? 'Indisponível'
            : 'Unavailable'
          : !isSeeded
          ? isPt
            ? 'Compra (Pré-visualização)'
            : 'Buy (Preview)'
          : isPt
          ? 'Compra'
          : 'Buy'}
      </button>
    </article>
  );
}
