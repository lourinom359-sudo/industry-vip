import { useState } from 'react';
import { PRODUCT_IMAGES } from '../data/catalog';

interface MachineImageProps {
  imageKey: string;
  alt?: string;
  className?: string;
}

export function MachineImage({ imageKey, alt, className = '' }: MachineImageProps) {
  const [failed, setFailed] = useState(false);
  const asset = PRODUCT_IMAGES[imageKey];

  if (!asset || failed || imageKey === 'cad_assembly') {
    return (
      <div
        className={`relative overflow-hidden bg-gradient-to-br from-slate-900 via-[#102347] to-sky-900 flex items-center justify-center p-4 ${className}`}
        role="img"
        aria-label={alt || 'Esquema técnico de linha de produção industrial'}
      >
        <svg
          viewBox="0 0 320 200"
          className="w-full h-full max-w-[260px] text-sky-300/80"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
        >
          <rect x="24" y="138" width="272" height="18" rx="2" stroke="currentColor" strokeWidth="1.5" />
          <line x1="48" y1="147" x2="272" y2="147" stroke="currentColor" strokeWidth="1.5" strokeDasharray="6 6" />
          <rect x="52" y="76" width="64" height="62" rx="3" stroke="currentColor" strokeWidth="1.5" />
          <rect x="132" y="54" width="76" height="84" rx="3" stroke="#FFFFFF" strokeWidth="1.5" />
          <rect x="224" y="88" width="48" height="50" rx="3" stroke="currentColor" strokeWidth="1.5" />
          <path d="M170 54V30H228V68" stroke="#38BDF8" strokeWidth="2" />
          <circle cx="170" cy="30" r="4" fill="#38BDF8" />
          <circle cx="228" cy="68" r="4" fill="#16A34A" />
          <rect x="148" y="72" width="44" height="28" rx="2" stroke="currentColor" strokeWidth="1.2" />
        </svg>
      </div>
    );
  }

  return (
    <img
      src={asset.src}
      alt={alt || asset.alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`object-cover ${className}`}
    />
  );
}
