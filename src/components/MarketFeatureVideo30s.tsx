import {
  ArrowRight,
  BarChart3,
  CheckCircle2,
  Film,
  HandCoins,
  Mic,
  Pause,
  Play,
  QrCode,
  Receipt,
  RotateCcw,
  ScanBarcode,
  ShoppingBasket,
  Smartphone,
  Volume2,
  VolumeX,
} from 'lucide-react';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  MARKET_PRESENTATION_IMAGE,
  WHATSAPP_ACTIVATION_DISPLAY,
} from '../data/sectors';
import type { HomeFeatureMode } from '../types';
import { PWAInstallButton } from './PWAInstallButton';

interface MarketFeatureVideo30sProps {
  companyName?: string;
  currency?: string;
  onLaunchFeature: (mode: Exclude<HomeFeatureMode, 'launcher'>) => void;
}

interface VideoScene {
  index: number;
  startSec: number;
  endSec: number;
  kicker: string;
  title: string;
  subtitle: string;
  narration: string;
  featureId: Exclude<HomeFeatureMode, 'launcher'>;
  actionLabel: string;
  photoTransform: string;
}

const VIDEO_DURATION_MS = 30000;

const VIDEO_SCENES: VideoScene[] = [
  {
    index: 0,
    startSec: 0,
    endSec: 6,
    kicker: '01. Terrain · Marché public',
    title: 'Servez vos clients debout avec votre téléphone en main',
    subtitle:
      'Aucune file d’attente au comptoir : enregistrez la commande directement devant le client au marché ou en dépôt.',
    narration:
      'Avec ESPO COMATIQUE, tenez votre téléphone devant vos clients au marché public et servez plus vite sans file d’attente.',
    featureId: 'calcul_facture',
    actionLabel: 'Ouvrir Calcul Facture',
    photoTransform: 'scale(1.02) translate3d(0%, 0%, 0)',
  },
  {
    index: 1,
    startSec: 6,
    endSec: 12,
    kicker: '02. Calcul & Facture Vocale',
    title: 'Dictez les articles à la voix, la facture CDF / USD sort en 2 secondes',
    subtitle:
      'Calcul Auto (+, -, ×, :) et Calcul Facture avec unités carton, sac, paquet ou pièce et envoi WhatsApp.',
    narration:
      'Dictez votre commande à haute voix : l’application calcule automatiquement en francs congolais ou en dollars.',
    featureId: 'calcul_auto',
    actionLabel: 'Tester Calcul Auto',
    photoTransform: 'scale(1.07) translate3d(-1.5%, -1%, 0)',
  },
  {
    index: 2,
    startSec: 12,
    endSec: 18,
    kicker: '03. Scan Auto & QR Photo',
    title: 'Caméra code-barres, code QR et reconnaissance photo instantanée',
    subtitle:
      'Montrez simplement l’article devant la caméra pour afficher le prix, vérifier le stock et ajouter au panier.',
    narration:
      'Scannez un code-barres, un QR code ou reconnaissez un produit par photo directement devant votre client.',
    featureId: 'scan_auto',
    actionLabel: 'Lancer Scan Auto',
    photoTransform: 'scale(1.09) translate3d(1.5%, -1.5%, 0)',
  },
  {
    index: 3,
    startSec: 18,
    endSec: 24,
    kicker: '04. SERVIR Multi-Téléphones',
    title: 'Vendeur → Chargeur → Facturier ou Livreur synchronisés en direct',
    subtitle:
      'Chaque appareil reçoit l’ordre instantanément : Reçu au dépôt, Préparé au colis, puis Livré sans erreur.',
    narration:
      'Le mode Servir relie votre téléphone de vente au chargeur et au livreur en temps réel.',
    featureId: 'servir',
    actionLabel: 'Ouvrir SERVIR',
    photoTransform: 'scale(1.06) translate3d(-1%, 1%, 0)',
  },
  {
    index: 4,
    startSec: 24,
    endSec: 30,
    kicker: '05. Dettes, Caisse & Web App',
    title: 'Dettes, Caisse CDF/USD, Stock & Web App installable hors ligne',
    subtitle:
      'Suivez vos créances et dettes, contrôlez la caisse et installez l’app sur votre écran d’accueil.',
    narration:
      'Suivez vos dettes, votre caisse et vos stocks hors ligne en installant ESPO COMATIQUE sur votre écran d’accueil.',
    featureId: 'dettes',
    actionLabel: 'Voir Dettes & Caisse',
    photoTransform: 'scale(1.03) translate3d(0%, 0%, 0)',
  },
];

function formatSeconds(sec: number): string {
  const clamped = Math.max(0, Math.min(30, Math.floor(sec)));
  return `00:${String(clamped).padStart(2, '0')}`;
}

export const MarketFeatureVideo30s: React.FC<MarketFeatureVideo30sProps> = ({
  companyName,
  currency = 'CDF',
  onLaunchFeature,
}) => {
  const prefersReducedMotion = useMemo(
    () =>
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches,
    []
  );

  const [isPlaying, setIsPlaying] = useState(!prefersReducedMotion);
  const [elapsedMs, setElapsedMs] = useState(0);
  const [voiceEnabled, setVoiceEnabled] = useState(false);

  const rafRef = useRef<number | null>(null);
  const lastFrameTimeRef = useRef<number | null>(null);
  const lastNarratedSceneRef = useRef<number>(-1);
  const scrubberRef = useRef<HTMLDivElement | null>(null);

  const elapsedSec = elapsedMs / 1000;
  const currentSceneIndex = Math.min(4, Math.floor(elapsedSec / 6));
  const currentScene = VIDEO_SCENES[currentSceneIndex];
  const progressPct = Math.min(100, (elapsedMs / VIDEO_DURATION_MS) * 100);

  // Stop speech cleanly on unmount
  useEffect(() => {
    return () => {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        try {
          window.speechSynthesis.cancel();
        } catch {
          // Ignore synthesis cleanup errors
        }
      }
    };
  }, []);

  // Optional opt-in French voiceover per 6s chapter
  useEffect(() => {
    if (!voiceEnabled || !isPlaying) {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        try {
          window.speechSynthesis.cancel();
        } catch {
          // Ignore
        }
      }
      if (!voiceEnabled) {
        lastNarratedSceneRef.current = -1;
      }
      return;
    }

    if (lastNarratedSceneRef.current === currentSceneIndex) return;
    lastNarratedSceneRef.current = currentSceneIndex;

    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
        const utter = new SpeechSynthesisUtterance(currentScene.narration);
        utter.lang = 'fr-FR';
        utter.rate = 1.05;
        window.speechSynthesis.speak(utter);
      } catch {
        // Silent fallback when speech synthesis unavailable
      }
    }
  }, [voiceEnabled, isPlaying, currentSceneIndex, currentScene.narration]);

  // 30-second smooth animation loop
  useEffect(() => {
    if (!isPlaying) {
      lastFrameTimeRef.current = null;
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      return;
    }

    const tick = (now: number) => {
      if (lastFrameTimeRef.current === null) {
        lastFrameTimeRef.current = now;
      }
      const delta = Math.min(120, now - lastFrameTimeRef.current);
      lastFrameTimeRef.current = now;

      setElapsedMs((prev) => {
        const next = prev + delta;
        return next >= VIDEO_DURATION_MS ? next - VIDEO_DURATION_MS : next;
      });

      rafRef.current = requestAnimationFrame(tick);
    };

    rafRef.current = requestAnimationFrame(tick);
    return () => {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      lastFrameTimeRef.current = null;
    };
  }, [isPlaying]);

  const handleReplay = () => {
    lastNarratedSceneRef.current = -1;
    setElapsedMs(0);
    setIsPlaying(true);
  };

  const handleJumpToScene = (sceneIdx: number) => {
    lastNarratedSceneRef.current = -1;
    setElapsedMs(sceneIdx * 6000);
  };

  const handleScrub = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!scrubberRef.current) return;
    const rect = scrubberRef.current.getBoundingClientRect();
    if (rect.width <= 0) return;
    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    lastNarratedSceneRef.current = -1;
    setElapsedMs(Math.round(ratio * VIDEO_DURATION_MS));
  };

  const sceneLocalProgress = Math.min(
    1,
    Math.max(0, (elapsedSec - currentScene.startSec) / 6)
  );

  return (
    <section
      aria-label="Vidéo de démonstration 30 secondes des fonctionnalités ESPO COMATIQUE"
      className="overflow-hidden rounded-2xl border border-slate-200 bg-slate-950 text-white"
    >
      {/* Top Video Frame Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 bg-slate-900/90 px-4 py-2.5 sm:px-5">
        <div className="flex items-center gap-2 min-w-0">
          <Film className="h-4 w-4 text-emerald-400 shrink-0" />
          <span className="text-xs font-bold tracking-tight text-white truncate">
            Vidéo démonstration 30s
          </span>
          <span className="text-slate-500 hidden sm:inline" aria-hidden="true">
            ·
          </span>
          <span className="hidden sm:inline text-xs text-slate-300 truncate">
            {companyName || 'ESPO COMATIQUE'} ({currency})
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <span className="font-mono text-xs font-semibold text-emerald-300 tabular-nums whitespace-nowrap">
            {formatSeconds(elapsedSec)} / 00:30
          </span>
          <button
            type="button"
            onClick={() => setVoiceEnabled((v) => !v)}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1.5 text-[11px] font-semibold text-slate-200 hover:bg-slate-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            title={voiceEnabled ? 'Couper la voix guide' : 'Activer la voix guide'}
          >
            {voiceEnabled ? (
              <Volume2 className="h-3.5 w-3.5 text-emerald-400" />
            ) : (
              <VolumeX className="h-3.5 w-3.5 text-slate-400" />
            )}
            <span>{voiceEnabled ? 'Voix' : 'Muet'}</span>
          </button>
        </div>
      </div>

      {/* Main 30s Video Stage */}
      <div className="grid grid-cols-1 lg:grid-cols-12 items-stretch">
        {/* Left/Top Stage: User's Public Market Photo + Live Animated Function Overlay */}
        <div className="lg:col-span-7 relative min-h-[250px] sm:min-h-[310px] overflow-hidden bg-slate-900">
          <img
            src={MARKET_PRESENTATION_IMAGE}
            alt="Commerçant tenant son téléphone au marché public avec ESPO COMATIQUE"
            referrerPolicy="no-referrer"
            style={{
              transform: currentScene.photoTransform,
              transition: 'transform 1.2s cubic-bezier(0.16, 1, 0.3, 1)',
            }}
            className="h-full w-full object-cover object-center"
          />

          {/* Contrast Scrim */}
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-t from-slate-950/95 via-slate-950/45 to-slate-950/20"
          />

          {/* Animated Feature Demonstration Widget floating inside the 30s Video Frame */}
          <div className="absolute inset-0 flex flex-col justify-between p-4 sm:p-5">
            {/* Top Animated Simulation Box (per 6-second scene) */}
            <div className="flex justify-end">
              {currentSceneIndex === 0 && (
                <div className="w-full max-w-[270px] rounded-xl border border-white/15 bg-slate-950/85 p-3 backdrop-blur-md">
                  <div className="flex items-center justify-between text-[11px] text-emerald-300 font-semibold">
                    <span className="flex items-center gap-1.5">
                      <Smartphone className="h-3.5 w-3.5" />
                      Service direct marché
                    </span>
                    <span className="font-mono tabular-nums">En main</span>
                  </div>
                  <p className="mt-1.5 text-xs font-bold text-white">
                    Client servi devant l’étalage en moins de 15 sec
                  </p>
                  <div className="mt-2 flex items-center justify-between text-[11px] text-slate-300 font-mono tabular-nums">
                    <span>Caisse {currency}</span>
                    <span className="text-emerald-400 font-bold">Prêt</span>
                  </div>
                </div>
              )}

              {currentSceneIndex === 1 && (
                <div className="w-full max-w-[290px] rounded-xl border border-emerald-400/30 bg-slate-950/85 p-3 backdrop-blur-md">
                  <div className="flex items-center justify-between text-[11px] text-emerald-300 font-semibold">
                    <span className="flex items-center gap-1.5">
                      <Mic className="h-3.5 w-3.5" />
                      Dictée vocale active
                    </span>
                    <span className="font-mono tabular-nums">Calcul Auto</span>
                  </div>
                  <p className="mt-1.5 text-xs text-slate-100">
                    « 3 cartons sucrés, 2 sacs riz »
                  </p>
                  <div className="mt-2 flex items-end gap-1 h-4" aria-hidden="true">
                    {[0.45, 0.9, 0.6, 1, 0.7, 0.85, 0.5, 0.95].map((h, i) => (
                      <span
                        key={i}
                        className="flex-1 rounded-full bg-emerald-400 transition-transform duration-150"
                        style={{
                          height: '100%',
                          transform: `scaleY(${
                            0.35 + 0.65 * Math.abs(Math.sin(sceneLocalProgress * 12 + i)) * h
                          })`,
                        }}
                      />
                    ))}
                  </div>
                  <div className="mt-2 flex items-center justify-between border-t border-slate-800 pt-1.5 text-xs font-mono tabular-nums">
                    <span className="text-slate-400">Facture auto</span>
                    <span className="font-bold text-emerald-300">
                      {currency === 'USD' ? '48.00 USD' : '135 000 CDF'}
                    </span>
                  </div>
                </div>
              )}

              {currentSceneIndex === 2 && (
                <div className="w-full max-w-[290px] rounded-xl border border-emerald-400/30 bg-slate-950/85 p-3 backdrop-blur-md">
                  <div className="flex items-center justify-between text-[11px] text-emerald-300 font-semibold">
                    <span className="flex items-center gap-1.5">
                      <ScanBarcode className="h-3.5 w-3.5" />
                      Scan Auto · Photo &amp; QR
                    </span>
                    <QrCode className="h-3.5 w-3.5 text-white" />
                  </div>
                  <div className="mt-2 relative overflow-hidden rounded-lg border border-emerald-500/40 bg-slate-900/90 px-3 py-2">
                    <div
                      aria-hidden="true"
                      className="absolute inset-x-0 h-0.5 bg-emerald-400"
                      style={{
                        transform: `translateY(${Math.round(sceneLocalProgress * 34)}px)`,
                      }}
                    />
                    <p className="text-xs font-bold text-white">
                      Article identifié · Stock : 28 cartons
                    </p>
                    <p className="mt-0.5 font-mono text-[11px] text-emerald-300 tabular-nums">
                      Ajouté à la facture en 1 clic
                    </p>
                  </div>
                </div>
              )}

              {currentSceneIndex === 3 && (
                <div className="w-full max-w-[300px] rounded-xl border border-emerald-400/30 bg-slate-950/85 p-3 backdrop-blur-md">
                  <div className="flex items-center justify-between text-[11px] text-emerald-300 font-semibold">
                    <span className="flex items-center gap-1.5">
                      <ShoppingBasket className="h-3.5 w-3.5" />
                      SERVIR Multi-Téléphones
                    </span>
                    <span className="font-mono tabular-nums">En direct</span>
                  </div>
                  <div className="mt-2 grid grid-cols-3 gap-1.5 text-[11px] text-center">
                    <div
                      className={`rounded-lg px-2 py-1.5 border ${
                        sceneLocalProgress >= 0
                          ? 'border-emerald-500 bg-emerald-950/80 text-white'
                          : 'border-slate-700 text-slate-400'
                      }`}
                    >
                      1. Vendeur
                    </div>
                    <div
                      className={`rounded-lg px-2 py-1.5 border ${
                        sceneLocalProgress >= 0.33
                          ? 'border-emerald-500 bg-emerald-950/80 text-white'
                          : 'border-slate-700 text-slate-400'
                      }`}
                    >
                      2. Chargeur
                    </div>
                    <div
                      className={`rounded-lg px-2 py-1.5 border ${
                        sceneLocalProgress >= 0.66
                          ? 'border-emerald-400 bg-emerald-700 text-white font-bold'
                          : 'border-slate-700 text-slate-400'
                      }`}
                    >
                      3. Livré
                    </div>
                  </div>
                </div>
              )}

              {currentSceneIndex === 4 && (
                <div className="w-full max-w-[300px] rounded-xl border border-emerald-400/30 bg-slate-950/85 p-3 backdrop-blur-md">
                  <div className="flex items-center justify-between text-[11px] text-emerald-300 font-semibold">
                    <span className="flex items-center gap-1.5">
                      <HandCoins className="h-3.5 w-3.5" />
                      Dettes, Stock &amp; Web App
                    </span>
                    <BarChart3 className="h-3.5 w-3.5 text-white" />
                  </div>
                  <div className="mt-2 grid grid-cols-2 gap-2 text-[11px]">
                    <div className="rounded-lg bg-slate-900 p-2 border border-slate-800">
                      <span className="text-slate-400 block">Dettes &amp; Caisse</span>
                      <span className="font-mono font-bold text-emerald-300 tabular-nums">
                        CDF · USD
                      </span>
                    </div>
                    <div className="rounded-lg bg-slate-900 p-2 border border-slate-800">
                      <span className="text-slate-400 block">Écran d’accueil</span>
                      <span className="font-bold text-white flex items-center gap-1">
                        <CheckCircle2 className="h-3 w-3 text-emerald-400" />
                        Hors ligne
                      </span>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Bottom Caption inside Video Frame */}
            <div className="pt-8">
              <p className="text-xs font-bold text-emerald-300">
                {currentScene.kicker}
              </p>
              <h2 className="mt-1 font-display text-lg sm:text-2xl font-extrabold leading-snug text-white [text-wrap:balance]">
                {currentScene.title}
              </h2>
            </div>
          </div>
        </div>

        {/* Right/Bottom Stage: Video Timeline, Controls, Scene Summary & Quick Launch */}
        <div className="lg:col-span-5 flex flex-col justify-between gap-4 bg-slate-950 p-4 sm:p-6 border-t lg:border-t-0 lg:border-l border-slate-800">
          <div className="space-y-3">
            <p className="text-sm text-slate-300 leading-relaxed">
              {currentScene.subtitle}
            </p>

            {/* 5 Interactive Chapter Segments (6s each = 30s) */}
            <div className="grid grid-cols-5 gap-1.5" role="tablist" aria-label="Chapitres de la vidéo 30 secondes">
              {VIDEO_SCENES.map((scene) => {
                const isActive = scene.index === currentSceneIndex;
                return (
                  <button
                    key={scene.index}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    onClick={() => handleJumpToScene(scene.index)}
                    className={`rounded-lg px-2 py-2 text-center text-[11px] font-mono font-semibold transition-colors whitespace-nowrap cursor-pointer min-h-[40px] ${
                      isActive
                        ? 'bg-emerald-700 text-white'
                        : 'bg-slate-900 text-slate-400 hover:bg-slate-800 hover:text-white border border-slate-800'
                    }`}
                    title={scene.kicker}
                  >
                    {scene.startSec}s–{scene.endSec}s
                  </button>
                );
              })}
            </div>

            {/* Scrubbable 30-Second Progress Bar */}
            <div>
              <div
                ref={scrubberRef}
                onClick={handleScrub}
                role="slider"
                aria-label="Position dans la vidéo de 30 secondes"
                aria-valuemin={0}
                aria-valuemax={30}
                aria-valuenow={Math.round(elapsedSec)}
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'ArrowRight') {
                    setElapsedMs((prev) => Math.min(VIDEO_DURATION_MS, prev + 2000));
                  } else if (e.key === 'ArrowLeft') {
                    setElapsedMs((prev) => Math.max(0, prev - 2000));
                  }
                }}
                className="relative h-2.5 w-full cursor-pointer overflow-hidden rounded-full bg-slate-800"
              >
                <div
                  className="h-full bg-emerald-500"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
              <div className="mt-1.5 flex items-center justify-between text-[11px] text-slate-400">
                <span>Cliquez sur la barre pour avancer</span>
                <span className="font-mono tabular-nums">
                  {formatSeconds(elapsedSec)} / 00:30
                </span>
              </div>
            </div>
          </div>

          {/* Player Transport + Contextual Feature Launch + Home Screen Install */}
          <div className="space-y-3 border-t border-slate-800 pt-3">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setIsPlaying((p) => !p)}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-white px-3.5 py-2 text-xs font-bold text-slate-950 hover:bg-slate-200 transition-colors whitespace-nowrap shrink-0 cursor-pointer min-h-[42px]"
              >
                {isPlaying ? (
                  <>
                    <Pause className="h-4 w-4" />
                    <span>Pause</span>
                  </>
                ) : (
                  <>
                    <Play className="h-4 w-4" />
                    <span>Lecture</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={handleReplay}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer min-h-[42px]"
                title="Rejouer depuis 00:00"
              >
                <RotateCcw className="h-4 w-4" />
                <span>00:00</span>
              </button>

              <button
                type="button"
                onClick={() => onLaunchFeature(currentScene.featureId)}
                className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-700 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-600 transition-colors whitespace-nowrap cursor-pointer min-h-[42px]"
              >
                <Receipt className="h-4 w-4 shrink-0" />
                <span>{currentScene.actionLabel}</span>
                <ArrowRight className="h-3.5 w-3.5 shrink-0" />
              </button>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
              <span>Activation WhatsApp : {WHATSAPP_ACTIVATION_DISPLAY}</span>
              <PWAInstallButton compact showFallbackGuide />
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
