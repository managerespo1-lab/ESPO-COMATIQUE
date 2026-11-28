import { signInWithPopup } from 'firebase/auth';
import {
  ArrowRight,
  BookOpen,
  Calculator,
  Camera,
  FileText,
  KeyRound,
  MessageCircle,
  Play,
  QrCode,
  ShieldCheck,
  Smartphone,
  Store,
  WifiOff,
} from 'lucide-react';
import React, { useState } from 'react';
import { EspoLogo } from '../components/EspoLogo';
import { LegalAndGuideModal, LegalGuideTab } from '../components/LegalAndGuideModal';
import { MarketPresentationHero } from '../components/MarketPresentationHero';
import { PWAInstallButton } from '../components/PWAInstallButton';
import {
  BUSINESS_SECTORS,
  COMMERCIAL_BANNER_IMAGE,
  WHATSAPP_ACTIVATION_DISPLAY,
} from '../data/sectors';
import { auth, googleProvider } from '../firebase';

interface AuthGateViewProps {
  onReplayIntro?: () => void;
  onOpenCollaboratorPairing?: () => void;
}

export const AuthGateView: React.FC<AuthGateViewProps> = ({
  onReplayIntro,
  onOpenCollaboratorPairing,
}) => {
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [legalModalTab, setLegalModalTab] = useState<LegalGuideTab | null>(null);

  const handleGoogleLogin = async () => {
    setErrorMsg(null);
    setLoading(true);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const code = (err as { code?: string })?.code || '';
      if (code === 'auth/popup-closed-by-user') {
        setErrorMsg('Connexion annulée. Cliquez à nouveau pour vous connecter avec Google.');
      } else if (code === 'auth/popup-blocked') {
        setErrorMsg(
          'La fenêtre Google a été bloquée par le navigateur. Autorisez les popups puis réessayez.'
        );
      } else {
        setErrorMsg(
          'Impossible de finaliser la connexion Google pour le moment. Vérifiez votre connexion internet.'
        );
      }
    } finally {
      setLoading(false);
    }
  };

  const featuredSectors = BUSINESS_SECTORS.slice(0, 5);

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      {/* Enterprise Top Ribbon */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-md shadow-xs">
        <div className="h-1 w-full flex" aria-hidden="true">
          <div className="flex-1 bg-sky-500" />
          <div className="w-1/6 bg-amber-400" />
          <div className="flex-1 bg-red-600" />
        </div>
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-6 px-4 sm:px-8">
          <EspoLogo size="sm" />
          <div className="hidden md:flex items-center gap-2 text-xs font-medium text-slate-500">
            <span>Facturation vocale</span>
            <span aria-hidden="true">·</span>
            <span>Scan photo &amp; code</span>
            <span aria-hidden="true">·</span>
            <span>Activation WhatsApp {WHATSAPP_ACTIVATION_DISPLAY}</span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <PWAInstallButton compact showFallbackGuide />
            <button
              type="button"
              onClick={() => setLegalModalTab('guide')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <BookOpen className="h-3.5 w-3.5 text-emerald-700" />
              <span className="hidden sm:inline">Guide complet</span>
            </button>
            {onReplayIntro && (
              <button
                type="button"
                onClick={onReplayIntro}
                className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Play className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Animation logo</span>
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 mx-auto w-full max-w-7xl px-4 sm:px-8 py-6 lg:py-8 flex flex-col justify-center gap-8">
        {/* TOP PRESENTATION WITH MODIFIED MARKET PHOTO */}
        <MarketPresentationHero
          onActionClick={() => void handleGoogleLogin()}
          actionLabel={loading ? 'Connexion...' : 'Connexion Google'}
        />

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
          {/* Left: Login Action & Key Requirement Info */}
          <div className="lg:col-span-6 flex flex-col justify-center space-y-6 rounded-2xl border border-slate-200 bg-white p-6 sm:p-9">
            <div className="space-y-3">
              <p className="text-xs font-semibold uppercase tracking-wider text-emerald-700">
                Étape 1 : Connexion Google · 1 Clé = 1 Compte Google
              </p>
              <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900 [text-wrap:balance]">
                Continuez d’abord avec votre compte Google.
              </h1>
              <p className="text-sm sm:text-base text-slate-600 leading-relaxed">
                Connectez votre compte Google pour ouvrir votre espace. Si votre compte n’est pas encore activé, vous saisirez ensuite votre clé haute sécurité de <strong>20 caractères</strong> (obtenue sur WhatsApp au <strong>{WHATSAPP_ACTIVATION_DISPLAY}</strong>), valable pour ce compte Google et tous ses téléphones connectés.
              </p>
            </div>

            <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3.5 flex items-start gap-2.5 text-xs text-emerald-950">
              <KeyRound className="h-4 w-4 text-emerald-700 shrink-0 mt-0.5" />
              <div>
                <p className="font-bold">
                  Activation WhatsApp : {WHATSAPP_ACTIVATION_DISPLAY}
                </p>
                <p className="text-emerald-900/80 mt-0.5">
                  <MessageCircle className="inline h-3.5 w-3.5 mr-1 align-text-bottom text-emerald-700" />
                  Une seule clé solide (20 caractères) sert un seul compte Google et tous ses téléphones collaborateurs (Mobile Money bientôt disponible via API).
                </p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs text-slate-700">
              <div className="flex items-center gap-2.5 rounded-xl border border-slate-200 bg-slate-50 p-3">
                <Calculator className="h-4 w-4 text-emerald-700 shrink-0" />
                <span className="font-semibold">Calcul & Facture Vocale</span>
              </div>
              <div className="flex items-center gap-2.5 rounded-xl border border-slate-200 bg-slate-50 p-3">
                <Camera className="h-4 w-4 text-emerald-700 shrink-0" />
                <span className="font-semibold">Scan Code & Photo</span>
              </div>
              <div className="flex items-center gap-2.5 rounded-xl border border-slate-200 bg-slate-50 p-3">
                <QrCode className="h-4 w-4 text-emerald-700 shrink-0" />
                <span className="font-semibold">Scannage QR & Photo</span>
              </div>
              <div className="flex items-center gap-2.5 rounded-xl border border-slate-200 bg-slate-50 p-3">
                <WifiOff className="h-4 w-4 text-emerald-700 shrink-0" />
                <span className="font-semibold">Mode Hors Ligne</span>
              </div>
            </div>

            {errorMsg && (
              <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-800">
                {errorMsg}
              </div>
            )}

            <div className="space-y-3 pt-1">
              <button
                type="button"
                disabled={loading}
                onClick={() => void handleGoogleLogin()}
                className="w-full inline-flex items-center justify-center gap-3 rounded-xl bg-slate-900 px-6 py-4 text-base font-bold text-white transition-colors hover:bg-emerald-800 disabled:opacity-60 cursor-pointer"
              >
                <svg className="h-5 w-5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="#EA4335"
                    d="M12 10.2v3.9h5.5c-.2 1.3-1.5 3.9-5.5 3.9-3.3 0-6-2.7-6-6s2.7-6 6-6c1.9 0 3.1.8 3.8 1.5l2.6-2.5C16.7 3.4 14.6 2.5 12 2.5 6.8 2.5 2.5 6.8 2.5 12s4.3 9.5 9.5 9.5c5.5 0 9.1-3.8 9.1-9.2 0-.6-.1-1.1-.2-1.6H12z"
                  />
                  <path
                    fill="#34A853"
                    d="M3.7 7.4l3.2 2.3C7.7 7.7 9.7 6.3 12 6.3c1.9 0 3.1.8 3.8 1.5l2.6-2.5C16.7 3.4 14.6 2.5 12 2.5 8.3 2.5 5.1 4.6 3.7 7.4z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M12 21.5c2.5 0 4.6-.8 6.2-2.2l-2.9-2.4c-.8.6-1.9 1-3.3 1-3.8 0-5.1-2.6-5.4-3.8l-3.2 2.5c1.5 2.9 4.7 4.9 8.6 4.9z"
                  />
                  <path
                    fill="#4285F4"
                    d="M21.1 12.3c0-.6-.1-1.1-.2-1.6H12v3.9h5.5c-.3 1.4-1.2 2.6-2.2 3.3l2.9 2.4c1.7-1.6 2.9-4 2.9-8z"
                  />
                </svg>
                <span>
                  {loading ? 'Connexion Google en cours...' : 'Se connecter avec Google'}
                </span>
                <ArrowRight className="h-4 w-4 shrink-0" />
              </button>

              <p className="flex items-center justify-center gap-1.5 text-xs text-slate-500">
                <ShieldCheck className="h-4 w-4 text-emerald-700" />
                <span>Connexion Google requise pour le gestionnaire principal</span>
              </p>

              {onOpenCollaboratorPairing && (
                <button
                  type="button"
                  onClick={onOpenCollaboratorPairing}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-5 py-3 text-xs font-bold text-slate-800 hover:border-emerald-500 hover:bg-emerald-50/60 transition-colors cursor-pointer"
                >
                  <Smartphone className="h-4 w-4 text-emerald-700 shrink-0" />
                  <span>Téléphone collaborateur ? Scanner QR &amp; Saisir code</span>
                </button>
              )}
            </div>
          </div>

          {/* Right: Congolese Commercial Point of Sale Showcase */}
          <div className="lg:col-span-6 grid grid-cols-1 gap-4">
            <div className="overflow-hidden rounded-2xl border border-slate-200 bg-slate-900 relative min-h-[280px]">
              <img
                src={COMMERCIAL_BANNER_IMAGE}
                alt="Commerce et point de vente moderne en Afrique"
                referrerPolicy="no-referrer"
                className="h-full w-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-950/35 to-transparent flex flex-col justify-end p-5 sm:p-7 text-white">
                <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-emerald-300 mb-1">
                  <Store className="h-4 w-4 shrink-0" />
                  <span>Comptoir Intelligent · Multi-secteurs</span>
                </div>
                <p className="font-display text-lg sm:text-xl font-bold leading-snug">
                  Facturation vocale basée sur vos produits enregistrés, scan code-barres & photo, suivi des stocks et caisse quotidienne.
                </p>
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-5 flex flex-col justify-center gap-2">
              <p className="text-xs font-semibold uppercase tracking-wider text-emerald-700">
                Multi-secteurs & Personnalisable
              </p>
              <p className="text-sm font-semibold text-slate-900">
                Alimentation, épices, pharmacie, quincaillerie, automobile ou saisie manuelle avec votre propre photo d’entreprise.
              </p>
            </div>
          </div>
        </div>

        {/* Congolese Sector Commercial Gallery Strip */}
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-700">
              Illustrations commerciales (modifiable par votre propre photo)
            </h2>
            <span className="text-xs text-slate-500">
              Choix par défaut ou saisie manuelle
            </span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3.5">
            {featuredSectors.map((sector) => (
              <div
                key={sector.id}
                className="overflow-hidden rounded-xl border border-slate-200 bg-white"
              >
                <div className="aspect-[4/3] w-full bg-slate-100 overflow-hidden">
                  <img
                    src={sector.imageUrl}
                    alt={sector.label}
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover"
                  />
                </div>
                <div className="p-3">
                  <p className="text-xs font-bold text-slate-900 truncate">
                    {sector.label}
                  </p>
                  <p className="mt-0.5 text-[11px] text-slate-500 line-clamp-2">
                    {sector.activities[0]}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </section>
      </main>

      {/* Legal & Guide Footer */}
      <footer className="border-t border-slate-200 bg-white py-4 px-4 sm:px-8">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 text-xs text-slate-500">
          <span>ESPO COMATIQUE · Gestion commerciale en ligne & hors ligne</span>
          <div className="flex flex-wrap items-center gap-4 font-semibold text-slate-700">
            <button
              type="button"
              onClick={() => setLegalModalTab('privacy')}
              className="hover:text-emerald-700 cursor-pointer"
            >
              Politique de confidentialité
            </button>
            <button
              type="button"
              onClick={() => setLegalModalTab('terms')}
              className="hover:text-emerald-700 cursor-pointer"
            >
              Conditions d’utilisation
            </button>
            <button
              type="button"
              onClick={() => setLegalModalTab('guide')}
              className="inline-flex items-center gap-1 hover:text-emerald-700 cursor-pointer"
            >
              <FileText className="h-3.5 w-3.5" />
              <span>Guide complet</span>
            </button>
          </div>
        </div>
      </footer>

      <LegalAndGuideModal
        isOpen={legalModalTab !== null}
        initialTab={legalModalTab || 'guide'}
        onClose={() => setLegalModalTab(null)}
      />
    </div>
  );
};
