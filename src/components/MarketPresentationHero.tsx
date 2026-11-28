import {
  Camera,
  CheckCircle2,
  HandCoins,
  MessageCircle,
  Mic,
  ShoppingBasket,
  Smartphone,
} from 'lucide-react';
import React from 'react';
import {
  MARKET_PRESENTATION_IMAGE,
  WHATSAPP_ACTIVATION_DISPLAY,
  WHATSAPP_ACTIVATION_INTL,
} from '../data/sectors';
import { buildWhatsAppLink } from '../utils/invoiceUtils';

interface MarketPresentationHeroProps {
  merchantEmail?: string;
  compact?: boolean;
  onActionClick?: () => void;
  actionLabel?: string;
}

export const MarketPresentationHero: React.FC<MarketPresentationHeroProps> = ({
  merchantEmail,
  compact = false,
  onActionClick,
  actionLabel,
}) => {
  const whatsappMessage = [
    'Bonjour, je souhaite activer une clé Pro pour ESPO COMATIQUE.',
    merchantEmail ? `Compte Google : ${merchantEmail}` : '',
    'Merci de me communiquer ma clé d’activation.',
  ]
    .filter(Boolean)
    .join('\n');

  const whatsappUrl = buildWhatsAppLink(WHATSAPP_ACTIVATION_INTL, whatsappMessage);

  return (
    <section
      aria-label="Présentation ESPO COMATIQUE sur le terrain"
      className="overflow-hidden rounded-2xl border border-slate-200 bg-white grid grid-cols-1 lg:grid-cols-12 items-stretch"
    >
      {/* Left: Modified User Photo serving customers with phone in public market */}
      <div className="lg:col-span-6 relative min-h-[260px] sm:min-h-[320px] bg-slate-900 overflow-hidden">
        <img
          src={MARKET_PRESENTATION_IMAGE}
          alt="Commerçant servant des clients au marché public avec son téléphone sur ESPO COMATIQUE"
          referrerPolicy="no-referrer"
          className="h-full w-full object-cover"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-950/30 to-transparent flex flex-col justify-end p-5 sm:p-7 text-white">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-emerald-300">
            <Smartphone className="h-4 w-4 shrink-0" />
            <span>Service rapide au marché public &amp; en boutique</span>
          </div>
          <p className="mt-1 font-display text-lg sm:text-xl font-bold leading-snug">
            Tenez simplement votre téléphone devant vos clients : dictez la commande, scannez et servez sans file d’attente.
          </p>
        </div>
      </div>

      {/* Right: Why ESPO COMATIQUE matters + WhatsApp 0851797375 Activation Guide */}
      <div
        className={`lg:col-span-6 flex flex-col justify-between gap-5 ${
          compact ? 'p-5 sm:p-6' : 'p-6 sm:p-8'
        }`}
      >
        <div className="space-y-3">
          <p className="text-xs font-bold uppercase tracking-wider text-emerald-700">
            Pourquoi adopter ESPO COMATIQUE dans votre commerce ?
          </p>
          <h2 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900 [text-wrap:balance]">
            Transformez votre téléphone ou PC en caisse vocale, gestion de stock et point de vente complet.
          </h2>
          <p className="text-sm text-slate-600 leading-relaxed">
            Que vous soyez au grand marché public, en dépôt, en pharmacie, en alimentation ou en quincaillerie, l’application sécurise chaque franc encaissé en <strong>CDF &amp; USD</strong> et accélère le service client :
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1 text-xs text-slate-700">
            <div className="flex items-start gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3">
              <Mic className="h-4 w-4 text-emerald-700 shrink-0 mt-0.5" />
              <div>
                <p className="font-bold text-slate-900">Facturation &amp; Calcul Vocal</p>
                <p className="text-slate-600">
                  Dictez vos produits (carton, sac, pièce, kilo) ou calculez vite (+, -, ×, :).
                </p>
              </div>
            </div>

            <div className="flex items-start gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3">
              <Camera className="h-4 w-4 text-emerald-700 shrink-0 mt-0.5" />
              <div>
                <p className="font-bold text-slate-900">Scan Photo, Code-barres &amp; QR</p>
                <p className="text-slate-600">
                  Placez l’article devant la caméra du téléphone ou du PC pour l’identifier.
                </p>
              </div>
            </div>

            <div className="flex items-start gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3">
              <ShoppingBasket className="h-4 w-4 text-emerald-700 shrink-0 mt-0.5" />
              <div>
                <p className="font-bold text-slate-900">Mode SERVIR Multi-Téléphones</p>
                <p className="text-slate-600">
                  Reliez vendeur, chargeur au stock et livreur en direct sans erreur de colis.
                </p>
              </div>
            </div>

            <div className="flex items-start gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3">
              <HandCoins className="h-4 w-4 text-emerald-700 shrink-0 mt-0.5" />
              <div>
                <p className="font-bold text-slate-900">Caisse CDF/USD &amp; Dettes</p>
                <p className="text-slate-600">
                  Ventes app &amp; hors-app, dettes à recevoir/à devoir, alertes stock et bilan clair.
                </p>
              </div>
            </div>
          </div>
        </div>

        <div className="border-t border-slate-200 pt-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-0.5">
            <p className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
              <CheckCircle2 className="h-4 w-4 text-emerald-700 shrink-0" />
              <span>Activation officielle par clé unique · WhatsApp {WHATSAPP_ACTIVATION_DISPLAY}</span>
            </p>
            <p className="text-[11px] text-slate-500">
              Contactez le {WHATSAPP_ACTIVATION_DISPLAY} pour activer votre logiciel PC ou application mobile.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <a
              href={whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-700 px-4 py-2.5 text-xs font-bold text-white hover:bg-emerald-800 transition-colors whitespace-nowrap"
            >
              <MessageCircle className="h-4 w-4" />
              <span>WhatsApp {WHATSAPP_ACTIVATION_DISPLAY}</span>
            </a>

            {onActionClick && actionLabel && (
              <button
                type="button"
                onClick={onActionClick}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-bold text-white hover:bg-slate-800 transition-colors whitespace-nowrap cursor-pointer"
              >
                <span>{actionLabel}</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </section>
  );
};
