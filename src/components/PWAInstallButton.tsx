import { CheckCircle2, Download, Share, Smartphone, WifiOff, X } from 'lucide-react';
import React, { useState } from 'react';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  compact?: boolean;
  showFallbackGuide?: boolean;
  fullWidth?: boolean;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  compact = false,
  showFallbackGuide = false,
  fullWidth = false,
}) => {
  const { isInstallable, isInstalled, isIOS, isAndroid, install } =
    usePWAInstall();
  const [showGuideModal, setShowGuideModal] = useState(false);

  if (isInstalled) {
    if (!showFallbackGuide) return null;
    return (
      <div className="inline-flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-semibold text-emerald-800 whitespace-nowrap">
        <CheckCircle2 className="h-4 w-4 text-emerald-700 shrink-0" />
        <span>Web App déjà installée sur cet appareil</span>
      </div>
    );
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        className={`inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-700 px-4 py-2.5 text-xs font-bold text-white transition-colors hover:bg-emerald-800 whitespace-nowrap shrink-0 cursor-pointer min-h-[40px] ${
          fullWidth ? 'w-full' : ''
        }`}
      >
        <Download className="h-4 w-4 shrink-0" />
        <span>
          {compact ? 'Installer' : "Installer à l'écran d'accueil"}
        </span>
      </button>
    );
  }

  if (!isIOS && !showFallbackGuide) {
    return null;
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setShowGuideModal(true)}
        className={`inline-flex items-center justify-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-bold text-emerald-800 transition-colors hover:bg-emerald-100 whitespace-nowrap shrink-0 cursor-pointer min-h-[40px] ${
          fullWidth ? 'w-full' : ''
        }`}
      >
        <Smartphone className="h-4 w-4 shrink-0" />
        <span>
          {isIOS
            ? 'Installer sur iOS'
            : compact
              ? 'Installer'
              : "Installer à l'écran d'accueil"}
        </span>
      </button>

      {showGuideModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Installer ESPO COMATIQUE sur l'écran d'accueil"
        >
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-700 text-white shrink-0">
                  <Smartphone className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="font-display text-base font-bold text-slate-900">
                    Installer ESPO COMATIQUE
                  </h3>
                  <p className="text-xs text-slate-500">
                    Web App installable sur l’écran d’accueil
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowGuideModal(false)}
                className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
                aria-label="Fermer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {isIOS ? (
              <ol className="mt-4 space-y-2.5 text-sm text-slate-700">
                <li className="flex items-start gap-2.5 rounded-xl bg-slate-50 p-3">
                  <Share className="h-4 w-4 text-emerald-700 shrink-0 mt-0.5" />
                  <span>
                    <strong>1.</strong> Dans Safari, touchez le bouton{' '}
                    <strong>Partager</strong> (carré avec flèche vers le haut).
                  </span>
                </li>
                <li className="rounded-xl bg-slate-50 p-3">
                  <strong>2.</strong> Faites défiler et appuyez sur{' '}
                  <strong>« Sur l’écran d’accueil »</strong>.
                </li>
                <li className="rounded-xl bg-slate-50 p-3">
                  <strong>3.</strong> Confirmez <strong>Ajouter</strong> : l’icône
                  ESPO COMATIQUE apparaît sur votre écran d’accueil et fonctionne
                  hors ligne.
                </li>
              </ol>
            ) : isAndroid ? (
              <ol className="mt-4 space-y-2.5 text-sm text-slate-700">
                <li className="rounded-xl bg-slate-50 p-3">
                  <strong>1.</strong> Ouvrez le menu <strong>⋮</strong> en haut à
                  droite de Google Chrome (ou Edge / Samsung Internet).
                </li>
                <li className="rounded-xl bg-slate-50 p-3">
                  <strong>2.</strong> Appuyez sur{' '}
                  <strong>« Installer l’application »</strong> ou{' '}
                  <strong>« Ajouter à l’écran d’accueil »</strong>.
                </li>
                <li className="rounded-xl bg-slate-50 p-3">
                  <strong>3.</strong> Confirmez l’installation : l’application se
                  lance en plein écran sans barre navigateur, même hors ligne.
                </li>
              </ol>
            ) : (
              <ol className="mt-4 space-y-2.5 text-sm text-slate-700">
                <li className="rounded-xl bg-slate-50 p-3">
                  <strong>1.</strong> Sur Chrome ou Edge (PC ou mobile), cliquez
                  sur l’icône <strong>Installer l’application</strong> dans la
                  barre d’adresse en haut à droite (ou menu <strong>⋮</strong> →{' '}
                  <strong>Caster, enregistrer et partager</strong> →{' '}
                  <strong>Installer la page en tant qu’application</strong>).
                </li>
                <li className="rounded-xl bg-slate-50 p-3">
                  <strong>2.</strong> Si vous testez dans un aperçu intégré,
                  ouvrez d’abord le lien dans un nouvel onglet du navigateur pour
                  déclencher l’installation directe sur l’écran d’accueil.
                </li>
              </ol>
            )}

            <button
              type="button"
              onClick={() => setShowGuideModal(false)}
              className="mt-5 w-full rounded-xl bg-slate-900 py-2.5 text-sm font-bold text-white hover:bg-slate-800 cursor-pointer"
            >
              Compris
            </button>
          </div>
        </div>
      )}
    </>
  );
};

export const OfflineBanner: React.FC = () => {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div
      role="status"
      className="fixed bottom-20 left-4 z-50 flex items-center gap-2.5 rounded-lg border border-amber-300 bg-amber-50 px-3.5 py-2 text-xs font-medium text-amber-900 shadow-sm no-print"
    >
      <WifiOff className="h-4 w-4 text-amber-700 shrink-0" />
      <span>Mode hors ligne — Données enregistrées localement sur l’appareil</span>
    </div>
  );
};
