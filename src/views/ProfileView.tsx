import {
  BookOpen,
  Building2,
  CheckCircle2,
  KeyRound,
  LogOut,
  MessageCircle,
  RefreshCw,
  Settings,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Store,
  UserCircle2,
} from 'lucide-react';
import React from 'react';
import {
  WHATSAPP_ACTIVATION_DISPLAY,
  WHATSAPP_ACTIVATION_INTL,
} from '../data/sectors';
import type { CompanySettings, LicenseActivationState } from '../types';
import { buildWhatsAppLink } from '../utils/invoiceUtils';
import { isOwnerAdminEmail } from '../utils/licenseValidation';
import type { LegalGuideTab } from '../components/LegalAndGuideModal';
import { PWAInstallButton } from '../components/PWAInstallButton';

interface ProfileViewProps {
  userEmail: string;
  userName: string;
  userPhotoUrl?: string | null;
  settings: CompanySettings;
  license?: LicenseActivationState;
  productCount: number;
  salesCount: number;
  onOpenSettings: () => void;
  onReconfigureSector: () => void;
  onOpenLegalModal: (tab: LegalGuideTab) => void;
  onReplayIntro: () => void;
  onSwitchGoogleAccount: () => void;
  onSignOut: () => void;
}

export const ProfileView: React.FC<ProfileViewProps> = ({
  userEmail,
  userName,
  userPhotoUrl,
  settings,
  license,
  productCount,
  salesCount,
  onOpenSettings,
  onReconfigureSector,
  onOpenLegalModal,
  onReplayIntro,
  onSwitchGoogleAccount,
  onSignOut,
}) => {
  const isOwner = isOwnerAdminEmail(userEmail);

  const whatsappUrl = buildWhatsAppLink(
    WHATSAPP_ACTIVATION_INTL,
    [
      'Bonjour, je vous contacte depuis mon profil ESPO COMATIQUE.',
      `Compte Google : ${userEmail}`,
      `Boutique : ${settings.companyName}`,
    ].join('\n')
  );

  return (
    <div className="space-y-6">
      {/* Header Identity Card */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-7">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-4 min-w-0">
            {userPhotoUrl ? (
              <img
                src={userPhotoUrl}
                alt={userName || userEmail}
                referrerPolicy="no-referrer"
                className="h-14 w-14 rounded-2xl border border-slate-200 object-cover shrink-0"
              />
            ) : (
              <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-900 text-white shrink-0">
                <UserCircle2 className="h-8 w-8" />
              </div>
            )}
            <div className="min-w-0">
              <p className="text-xs font-semibold text-emerald-700">
                {isOwner ? 'Propriétaire principal' : 'Compte Google vérifié'}
              </p>
              <h1 className="font-display text-xl sm:text-2xl font-extrabold text-slate-900 truncate">
                {userName || settings.ownerName || 'Gestionnaire'}
              </h1>
              <p className="font-mono text-xs text-slate-500 truncate">
                {userEmail}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onSwitchGoogleAccount}
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap cursor-pointer min-h-[42px]"
            >
              <RefreshCw className="h-4 w-4 shrink-0" />
              <span>Changer de Google</span>
            </button>
            <button
              type="button"
              onClick={onSignOut}
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-xs font-bold text-red-700 hover:bg-red-600 hover:text-white transition-colors whitespace-nowrap cursor-pointer min-h-[42px]"
            >
              <LogOut className="h-4 w-4 shrink-0" />
              <span>Déconnexion</span>
            </button>
          </div>
        </div>
      </section>

      {/* Main Grid: Boutique + Web App Installation + Licence */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-stretch">
        {/* Install as Web App on Home Screen */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 flex flex-col justify-between gap-4">
          <div className="space-y-3">
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-700 text-white shrink-0">
                <Smartphone className="h-5 w-5" />
              </div>
              <div>
                <h2 className="font-display text-lg font-extrabold text-slate-900">
                  Installer sur l’écran d’accueil
                </h2>
                <p className="text-xs text-slate-500">
                  Web App installable · Android, iPhone &amp; Ordinateur
                </p>
              </div>
            </div>

            <p className="text-sm text-slate-600 leading-relaxed">
              Installez ESPO COMATIQUE comme une véritable application sur votre écran d’accueil pour l’ouvrir en plein écran et continuer à vendre, calculer et scanner même sans connexion internet.
            </p>
          </div>

          <div className="border-t border-slate-100 pt-4">
            <PWAInstallButton showFallbackGuide fullWidth />
          </div>
        </section>

        {/* Boutique & Sector Summary */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 flex flex-col justify-between gap-4">
          <div className="space-y-3">
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-slate-900 text-white shrink-0">
                <Store className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <h2 className="font-display text-lg font-extrabold text-slate-900 truncate">
                  {settings.companyName}
                </h2>
                <p className="text-xs text-slate-500 truncate">
                  {settings.sectorLabel} · {settings.activityLabel}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-3 border-t border-slate-100 pt-3">
              <div>
                <p className="text-xs text-slate-500">Devise</p>
                <p className="font-mono text-base font-bold text-slate-900">
                  {settings.currency}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Produits</p>
                <p className="font-mono text-base font-bold text-slate-900 tabular-nums">
                  {productCount}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Factures</p>
                <p className="font-mono text-base font-bold text-emerald-700 tabular-nums">
                  {salesCount}
                </p>
              </div>
            </div>

            {(settings.phone || settings.address) && (
              <p className="text-xs text-slate-500">
                {[settings.phone, settings.address].filter(Boolean).join(' · ')}
              </p>
            )}
          </div>

          <div className="flex flex-wrap gap-2 border-t border-slate-100 pt-4">
            <button
              type="button"
              onClick={onOpenSettings}
              className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-bold text-white hover:bg-slate-800 transition-colors whitespace-nowrap cursor-pointer min-h-[42px]"
            >
              <Settings className="h-4 w-4 shrink-0" />
              <span>Caisse, Stock &amp; Paramètres</span>
            </button>
            <button
              type="button"
              onClick={onReconfigureSector}
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap cursor-pointer min-h-[42px]"
            >
              <Building2 className="h-4 w-4 shrink-0" />
              <span>Changer secteur</span>
            </button>
          </div>
        </section>

        {/* Licence & Activation Status */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 flex flex-col justify-between gap-4">
          <div className="space-y-3">
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700 border border-emerald-200 shrink-0">
                <KeyRound className="h-5 w-5" />
              </div>
              <div>
                <h2 className="font-display text-lg font-extrabold text-slate-900">
                  Licence &amp; Sécurité
                </h2>
                <p className="text-xs text-slate-500">
                  Liée au compte Google pour tous vos téléphones
                </p>
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 space-y-1.5 text-xs text-slate-700">
              <div className="flex items-center gap-2 font-bold text-emerald-800">
                <CheckCircle2 className="h-4 w-4 text-emerald-700 shrink-0" />
                <span>
                  {isOwner
                    ? 'Accès Propriétaire Principal (sans clé requise)'
                    : 'Licence Pro Active'}
                </span>
              </div>
              {!isOwner && license?.keyMasked && (
                <p className="font-mono text-slate-600">
                  Clé liée : {license.keyMasked}
                </p>
              )}
              <p className="text-slate-500">
                Support officiel &amp; activation d’autres comptes : WhatsApp{' '}
                <strong>{WHATSAPP_ACTIVATION_DISPLAY}</strong>
              </p>
            </div>
          </div>

          <a
            href={whatsappUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-700 px-4 py-2.5 text-xs font-bold text-white hover:bg-emerald-800 transition-colors whitespace-nowrap min-h-[42px]"
          >
            <MessageCircle className="h-4 w-4 shrink-0" />
            <span>Contacter WhatsApp {WHATSAPP_ACTIVATION_DISPLAY}</span>
          </a>
        </section>

        {/* Guide, Legal & App Tools */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 flex flex-col justify-between gap-4">
          <div className="space-y-3">
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-slate-100 text-slate-800 shrink-0">
                <ShieldCheck className="h-5 w-5" />
              </div>
              <div>
                <h2 className="font-display text-lg font-extrabold text-slate-900">
                  Aide &amp; Informations légales
                </h2>
                <p className="text-xs text-slate-500">
                  Guide terrain, confidentialité et conditions d’utilisation
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => onOpenLegalModal('guide')}
                className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs font-semibold text-slate-800 hover:bg-slate-100 transition-colors whitespace-nowrap cursor-pointer min-h-[42px]"
              >
                <BookOpen className="h-4 w-4 text-emerald-700 shrink-0" />
                <span>Guide complet</span>
              </button>
              <button
                type="button"
                onClick={onReplayIntro}
                className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs font-semibold text-slate-800 hover:bg-slate-100 transition-colors whitespace-nowrap cursor-pointer min-h-[42px]"
              >
                <Sparkles className="h-4 w-4 text-emerald-700 shrink-0" />
                <span>Animation logo</span>
              </button>
              <button
                type="button"
                onClick={() => onOpenLegalModal('privacy')}
                className="inline-flex items-center justify-center rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap cursor-pointer min-h-[42px]"
              >
                Politique de confidentialité
              </button>
              <button
                type="button"
                onClick={() => onOpenLegalModal('terms')}
                className="inline-flex items-center justify-center rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap cursor-pointer min-h-[42px]"
              >
                Conditions d’utilisation
              </button>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
};
