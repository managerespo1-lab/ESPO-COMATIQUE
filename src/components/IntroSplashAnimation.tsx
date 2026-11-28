import { ArrowRight } from 'lucide-react';
import { motion } from 'motion/react';
import React, { useEffect } from 'react';

interface IntroSplashAnimationProps {
  isAuthenticated?: boolean;
  onContinue: () => void;
}

export const IntroSplashAnimation: React.FC<IntroSplashAnimationProps> = ({
  isAuthenticated = false,
  onContinue,
}) => {
  useEffect(() => {
    const timer = window.setTimeout(() => {
      onContinue();
    }, 3600);
    return () => window.clearTimeout(timer);
  }, [onContinue]);

  return (
    <div className="min-h-screen bg-slate-950 text-white flex flex-col justify-between overflow-hidden relative px-6 py-8">
      {/* Congolese accent stripe at top */}
      <div className="absolute inset-x-0 top-0 h-1.5 flex z-20" aria-hidden="true">
        <div className="flex-1 bg-sky-500" />
        <div className="w-1/5 bg-amber-400" />
        <div className="flex-1 bg-red-600" />
      </div>

      {/* Subtle ambient depth */}
      <div
        className="pointer-events-none absolute inset-0 opacity-35"
        style={{
          background:
            'radial-gradient(circle at 50% 42%, rgba(16, 185, 129, 0.28), transparent 52%), radial-gradient(circle at 20% 20%, rgba(14, 165, 233, 0.22), transparent 45%)',
        }}
      />

      {/* Top Skip Action */}
      <div className="relative z-10 mx-auto w-full max-w-5xl flex justify-end pt-2">
        <button
          type="button"
          onClick={onContinue}
          className="inline-flex items-center gap-1.5 rounded-lg border border-white/20 bg-white/10 px-4 py-2 text-xs font-semibold text-white hover:bg-white/20 transition-colors cursor-pointer"
        >
          <span>Passer</span>
          <ArrowRight className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Center Pro Animated Brand Logo Reveal */}
      <div className="relative z-10 mx-auto my-auto flex max-w-3xl flex-col items-center text-center">
        {/* Large Rotating Animated Emblem */}
        <motion.div
          initial={{ scale: 0.45, opacity: 0, rotate: -180 }}
          animate={{ scale: 1, opacity: 1, rotate: 0 }}
          transition={{ duration: 0.9, ease: [0.16, 1, 0.3, 1] }}
          className="relative flex h-52 w-52 sm:h-64 sm:w-64 items-center justify-center"
        >
          {/* Outer 360° Rotating Orbital Ring */}
          <motion.div
            animate={{ rotate: 360 }}
            transition={{ duration: 8, repeat: Infinity, ease: 'linear' }}
            className="absolute inset-0 rounded-full border-2 border-dashed border-emerald-400/60"
            style={{
              boxShadow: '0 0 40px rgba(16, 185, 129, 0.25)',
            }}
            aria-hidden="true"
          >
            <span className="absolute -top-1.5 left-1/2 h-3 w-3 -translate-x-1/2 rounded-full bg-sky-400" />
            <span className="absolute -bottom-1.5 left-1/2 h-3 w-3 -translate-x-1/2 rounded-full bg-amber-400" />
            <span className="absolute top-1/2 -right-1.5 h-3 w-3 -translate-y-1/2 rounded-full bg-red-500" />
          </motion.div>

          {/* Counter-Rotating Inner Geometric Ring */}
          <motion.div
            animate={{ rotate: -360 }}
            transition={{ duration: 12, repeat: Infinity, ease: 'linear' }}
            className="absolute inset-4 rounded-3xl border border-sky-400/40"
            aria-hidden="true"
          />

          {/* Large Central Logo Box */}
          <motion.div
            animate={{ rotate: [0, 3, -3, 0], scale: [1, 1.03, 1] }}
            transition={{ duration: 4, repeat: Infinity, ease: 'easeInOut' }}
            className="relative flex h-36 w-36 sm:h-44 sm:w-44 items-center justify-center rounded-3xl bg-slate-900 border-2 border-white/20 shadow-2xl overflow-hidden"
          >
            <svg viewBox="0 0 96 96" className="h-full w-full" aria-hidden="true">
              <rect width="96" height="96" rx="22" fill="#0f172a" />
              <motion.path
                d="M0 72 L72 0 L96 0 L96 24 L24 96 L0 96 Z"
                fill="#007FFF"
                fillOpacity="0.28"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ duration: 0.6, delay: 0.2 }}
              />
              <motion.path
                d="M12 84 L84 12"
                stroke="#FACC15"
                strokeWidth="4.8"
                strokeLinecap="round"
                initial={{ pathLength: 0 }}
                animate={{ pathLength: 1 }}
                transition={{ duration: 0.8, delay: 0.25, ease: 'easeOut' }}
              />
              <motion.path
                d="M24 90 L90 24"
                stroke="#DC2626"
                strokeWidth="3"
                strokeLinecap="round"
                strokeOpacity="0.92"
                initial={{ pathLength: 0 }}
                animate={{ pathLength: 1 }}
                transition={{ duration: 0.8, delay: 0.35, ease: 'easeOut' }}
              />
              <motion.path
                d="M26 30 H56 M26 48 H50 M26 66 H56 M26 30 V66"
                stroke="#10B981"
                strokeWidth="6.8"
                strokeLinecap="round"
                strokeLinejoin="round"
                fill="none"
                initial={{ pathLength: 0 }}
                animate={{ pathLength: 1 }}
                transition={{ duration: 0.9, delay: 0.3, ease: 'easeOut' }}
              />
              <motion.path
                d="M64 38 V58 M73 32 V64"
                stroke="#FFFFFF"
                strokeWidth="5.2"
                strokeLinecap="round"
                initial={{ pathLength: 0 }}
                animate={{ pathLength: 1 }}
                transition={{ duration: 0.6, delay: 0.55, ease: 'easeOut' }}
              />
            </svg>
          </motion.div>
        </motion.div>

        {/* Larger Brand Title */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, delay: 0.35 }}
          className="mt-7 space-y-3"
        >
          <h1 className="font-display text-5xl sm:text-6xl lg:text-7xl font-extrabold tracking-tight text-white">
            ESPO <span className="text-emerald-400">COMATIQUE</span>
          </h1>
          <p className="text-xs sm:text-sm font-bold uppercase tracking-[0.22em] text-emerald-300">
            Calcul Vocal · Facturation · Scan · Gestion Commerciale
          </p>
        </motion.div>

        {/* Smooth Progress Loader */}
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.4, delay: 0.65 }}
          className="mt-8 w-full max-w-xs space-y-4"
        >
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/15">
            <motion.div
              initial={{ scaleX: 0 }}
              animate={{ scaleX: 1 }}
              transition={{ duration: 3.3, ease: 'easeInOut' }}
              style={{ transformOrigin: 'left' }}
              className="h-full w-full bg-gradient-to-r from-sky-400 via-amber-300 to-emerald-400"
            />
          </div>

          <button
            type="button"
            onClick={onContinue}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 px-6 py-3 text-sm font-bold text-white shadow-lg transition-colors hover:bg-emerald-500 cursor-pointer"
          >
            <span>
              {isAuthenticated
                ? 'Accéder à votre espace'
                : 'Accéder à la connexion'}
            </span>
            <ArrowRight className="h-4 w-4" />
          </button>
        </motion.div>
      </div>

      {/* Clean Bottom Strip */}
      <div className="relative z-10 mx-auto w-full max-w-5xl text-center text-xs text-slate-400">
        ESPO COMATIQUE · Solution commerciale en ligne & hors ligne
      </div>
    </div>
  );
};
