import React from 'react';

interface EspoLogoProps {
  size?: 'sm' | 'md' | 'lg';
  lightText?: boolean;
}

export const EspoLogo: React.FC<EspoLogoProps> = ({
  size = 'md',
  lightText = false,
}) => {
  const iconBox =
    size === 'lg' ? 'h-14 w-14' : size === 'sm' ? 'h-8 w-8' : 'h-10 w-10';
  const titleClass =
    size === 'lg'
      ? 'text-2xl sm:text-3xl'
      : size === 'sm'
        ? 'text-base'
        : 'text-lg sm:text-xl';

  return (
    <div className="inline-flex items-center gap-3 select-none">
      <div
        className={`relative flex ${iconBox} items-center justify-center rounded-xl bg-slate-900 text-white shadow-sm overflow-hidden shrink-0`}
        aria-hidden="true"
      >
        <svg viewBox="0 0 48 48" className="h-full w-full">
          {/* Congolese accent diagonal ribbon */}
          <rect width="48" height="48" rx="12" fill="#0f172a" />
          <path d="M0 36 L36 0 L48 0 L48 12 L12 48 L0 48 Z" fill="#007FFF" fillOpacity="0.26" />
          <path d="M6 42 L42 6" stroke="#FACC15" strokeWidth="2.5" strokeLinecap="round" />
          <path d="M12 45 L45 12" stroke="#DC2626" strokeWidth="1.5" strokeLinecap="round" strokeOpacity="0.85" />
          {/* Geometric E + Voice Wave + Barcode motif */}
          <path
            d="M13 15 H28 M13 24 H25 M13 33 H28 M13 15 V33"
            stroke="#10B981"
            strokeWidth="3.2"
            strokeLinecap="round"
            strokeLinejoin="round"
            fill="none"
          />
          <path
            d="M32 19 V29 M36 16 V32"
            stroke="#FFFFFF"
            strokeWidth="2.6"
            strokeLinecap="round"
          />
        </svg>
      </div>

      <div className="leading-none">
        <span
          className={`block font-display font-extrabold tracking-tight ${titleClass} ${
            lightText ? 'text-white' : 'text-slate-900'
          }`}
        >
          ESPO <span className="text-emerald-600">COMATIQUE</span>
        </span>
        {size !== 'sm' && (
          <span
            className={`mt-0.5 block text-[10px] font-semibold uppercase tracking-widest ${
              lightText ? 'text-slate-300' : 'text-slate-500'
            }`}
          >
            Caisse Vocale · Scan · Congo
          </span>
        )}
      </div>
    </div>
  );
};
