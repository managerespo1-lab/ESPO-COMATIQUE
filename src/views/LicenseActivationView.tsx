import { doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore';
import {
  ArrowLeft,
  CheckCircle2,
  KeyRound,
  LogOut,
  MessageCircle,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  Wallet,
  X,
} from 'lucide-react';
import React, { useCallback, useState } from 'react';
import { EspoLogo } from '../components/EspoLogo';
import { MarketPresentationHero } from '../components/MarketPresentationHero';
import {
  WHATSAPP_ACTIVATION_DISPLAY,
  WHATSAPP_ACTIVATION_INTL,
} from '../data/sectors';
import { db as firestoreDb } from '../firebase';
import type { LicenseActivationState } from '../types';
import { buildWhatsAppLink } from '../utils/invoiceUtils';
import {
  DISALLOWED_KEY_CHARS_RE,
  maskEmailAddress,
  sha256HexClient,
  stripDangerousCharacters,
  validateLicenseKeyInput,
} from '../utils/licenseValidation';

interface LicenseActivationViewProps {
  userUid: string;
  userEmail: string;
  userName: string;
  getIdToken: () => Promise<string>;
  onActivated: (license: LicenseActivationState) => void;
  onSwitchGoogleAccount: () => Promise<void>;
  onSignOut: () => void;
}

export const LicenseActivationView: React.FC<LicenseActivationViewProps> = ({
  userUid,
  userEmail,
  userName,
  getIdToken,
  onActivated,
  onSwitchGoogleAccount,
  onSignOut,
}) => {
  const [licenseKey, setLicenseKey] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [boundOwnerHint, setBoundOwnerHint] = useState<string | null>(null);
  const [mobileMoneyNotice, setMobileMoneyNotice] = useState<string | null>(
    null
  );
  const [checkingMm, setCheckingMm] = useState(false);

  const whatsappActivationMessage = [
    '*DEMANDE DE CLÉ D’ACTIVATION — ESPO COMATIQUE*',
    `Nom : ${userName || 'Commerçant'}`,
    `Compte Google : ${userEmail || 'Non précisé'}`,
    'Support : Logiciel Web / Application Mobile',
    'Bonjour ! J’ai lu l’importance de ESPO COMATIQUE et je souhaite obtenir une clé d’activation officielle.',
  ].join('\n');

  const whatsappHref = buildWhatsAppLink(
    WHATSAPP_ACTIVATION_INTL,
    whatsappActivationMessage
  );

  const submitKeyActivation = useCallback(
    async (rawValue: string) => {
      const validation = validateLicenseKeyInput(rawValue);
      if (!validation.valid) {
        setBoundOwnerHint(null);
        setErrorMsg(
          validation.reason ||
            'Saisie refusée : clé invalide, faux remplissage ou script détecté.'
        );
        return;
      }

      const cleanKey = validation.sanitized;
      setErrorMsg(null);
      setBoundOwnerHint(null);
      setSubmitting(true);

      try {
        // 1. Check permanent 1-key-to-1-Google-account binding in Firestore first
        const keyHash = await sha256HexClient(cleanKey);
        if (navigator.onLine) {
          try {
            const licSnap = await getDoc(doc(firestoreDb, 'licenses', keyHash));
            if (licSnap.exists()) {
              const licData = licSnap.data() as {
                ownerUid?: string;
                ownerEmailMasked?: string;
              };
              if (licData.ownerUid && licData.ownerUid !== userUid) {
                const hint = licData.ownerEmailMasked || 'un autre compte';
                setBoundOwnerHint(hint);
                setErrorMsg(
                  `Cette clé est déjà liée exclusivement au compte Google ${hint}. Une seule clé ne peut servir qu’un seul compte Google (avec tous ses téléphones connectés).`
                );
                return;
              }
            }
          } catch {
            // Fall through to authoritative server verification
          }
        }

        // 2. Authoritative server key registry + 1-to-1 binding verification
        const idToken = await getIdToken();
        const res = await fetch('/api/license/activate', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${idToken}`,
          },
          body: JSON.stringify({ key: cleanKey }),
        });

        const data = (await res.json()) as {
          activated?: boolean;
          keyHash?: string;
          keyMasked?: string;
          activatedAt?: string;
          provider?: 'whatsapp_manual' | 'mobile_money_api';
          signedReceipt?: string;
          boundEmail?: string;
          boundEmailMasked?: string;
          code?: string;
          error?: string;
        };

        if (!res.ok || !data.activated) {
          if (data.code === 'KEY_BOUND_TO_OTHER_GOOGLE') {
            setBoundOwnerHint(data.boundEmailMasked || null);
          }
          setErrorMsg(
            data.error ||
              `Clé refusée. Contactez le ${WHATSAPP_ACTIVATION_DISPLAY} sur WhatsApp pour obtenir une clé officielle.`
          );
          return;
        }

        // 3. Persist immutable 1-to-1 key-to-Google binding in Firestore
        const finalHash = data.keyHash || keyHash;
        const activatedAt = data.activatedAt || new Date().toISOString();
        const provider = data.provider || 'whatsapp_manual';

        if (navigator.onLine) {
          try {
            const licRef = doc(firestoreDb, 'licenses', finalHash);
            const existing = await getDoc(licRef);
            if (!existing.exists()) {
              await setDoc(licRef, {
                keyHash: finalHash,
                ownerUid: userUid,
                ownerEmailMasked: maskEmailAddress(userEmail),
                keyMasked: data.keyMasked || '••••••••••••',
                provider,
                activatedAt,
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
              });
            }
          } catch {
            // Server binding & signed receipt remain authoritative
          }
        }

        onActivated({
          activated: true,
          keyHash: finalHash,
          keyMasked: data.keyMasked,
          boundEmail: data.boundEmail || userEmail,
          activatedAt,
          provider,
          signedReceipt: data.signedReceipt,
        });
      } catch {
        setErrorMsg(
          'Connexion internet requise pour vérifier et activer votre clé sur le serveur.'
        );
      } finally {
        setSubmitting(false);
      }
    },
    [getIdToken, onActivated, userEmail, userUid]
  );

  const handleActivate = async (e: React.FormEvent) => {
    e.preventDefault();
    await submitKeyActivation(licenseKey);
  };

  const handleKeyInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value;
    if (DISALLOWED_KEY_CHARS_RE.test(raw)) {
      setErrorMsg(
        'Caractères JavaScript, HTML ou symboles interdits refusés dans le champ clé.'
      );
      setLicenseKey(stripDangerousCharacters(raw));
      return;
    }
    setErrorMsg(null);
    setBoundOwnerHint(null);
    setLicenseKey(raw);
  };

  const handleCheckMobileMoney = async () => {
    setCheckingMm(true);
    setMobileMoneyNotice(null);
    try {
      const idToken = await getIdToken();
      const res = await fetch('/api/license/mobile-money/initiate', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({ channel: 'mobile_money' }),
      });
      const data = (await res.json()) as { error?: string };
      setMobileMoneyNotice(
        data.error ||
          `Paiement automatique Mobile Money bientôt disponible. En attendant, obtenez votre clé sur WhatsApp au ${WHATSAPP_ACTIVATION_DISPLAY}.`
      );
    } catch {
      setMobileMoneyNotice(
        `Paiement automatique Mobile Money en préparation. Contactez le ${WHATSAPP_ACTIVATION_DISPLAY} sur WhatsApp.`
      );
    } finally {
      setCheckingMm(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-md">
        <div className="h-1 w-full flex" aria-hidden="true">
          <div className="flex-1 bg-sky-500" />
          <div className="w-1/6 bg-amber-400" />
          <div className="flex-1 bg-red-600" />
        </div>
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
          <EspoLogo size="sm" />
          <div className="hidden sm:flex items-center gap-2 text-xs text-slate-600">
            <span>Compte Google connecté :</span>
            <span className="font-mono font-semibold text-slate-900 truncate max-w-[220px]">
              {userEmail}
            </span>
          </div>
          <button
            type="button"
            onClick={onSignOut}
            className="inline-flex items-center gap-1.5 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2 text-xs font-bold text-red-700 hover:bg-red-600 hover:text-white transition-colors cursor-pointer shrink-0"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <LogOut className="h-3.5 w-3.5" />
            <span>Retour / Déconnexion</span>
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </header>

      <main className="flex-1 mx-auto w-full max-w-6xl px-4 sm:px-6 py-6 sm:py-8 space-y-6">
        {/* TOP PRESENTATION WITH MODIFIED PUBLIC MARKET PHOTO */}
        <MarketPresentationHero merchantEmail={userEmail} compact />

        {/* LICENSE KEY GATE */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left: Enter Key Form */}
          <form
            onSubmit={handleActivate}
            className="lg:col-span-7 rounded-2xl border border-slate-200 bg-white p-6 sm:p-8 space-y-5"
          >
            <div className="flex items-start justify-between gap-3 border-b border-slate-200 pb-4">
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-emerald-700">
                  1 Clé = 1 Seul Compte Google + Tous Ses Téléphones Connectés
                </p>
                <h1 className="mt-1 font-display text-2xl font-extrabold text-slate-900">
                  Entrez votre Clé d’Activation Pro
                </h1>
                <p className="mt-1 text-xs text-slate-500">
                  La clé que vous activez ici reste liée définitivement à votre compte Google (<strong>{userEmail}</strong>) et couvre automatiquement tous les téléphones collaborateurs reliés à votre boutique.
                </p>
              </div>
              <ShieldCheck className="h-7 w-7 text-emerald-700 shrink-0" />
            </div>

            {errorMsg && (
              <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-semibold text-red-900 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <span>{errorMsg}</span>
                  <button
                    type="button"
                    onClick={() => {
                      setErrorMsg(null);
                      setBoundOwnerHint(null);
                    }}
                    className="shrink-0 p-0.5 text-red-700 cursor-pointer"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
                {boundOwnerHint && (
                  <button
                    type="button"
                    onClick={() => void onSwitchGoogleAccount()}
                    className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-bold text-white hover:bg-emerald-800 transition-colors cursor-pointer"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    <span>
                      Se connecter avec le compte Google ({boundOwnerHint})
                    </span>
                  </button>
                )}
              </div>
            )}

            <div className="space-y-2">
              <label
                htmlFor="license-key-input"
                className="block text-xs font-bold text-slate-800"
              >
                Clé d’activation officielle (20 caractères : chiffres, lettres et symboles) *
              </label>
              <div className="relative">
                <KeyRound className="pointer-events-none absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400" />
                <input
                  id="license-key-input"
                  type="text"
                  required
                  autoFocus
                  autoComplete="off"
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  maxLength={48}
                  value={licenseKey}
                  onChange={handleKeyInputChange}
                  placeholder="Entrez les 20 caractères de votre clé"
                  className="w-full rounded-xl border border-slate-300 bg-slate-50 py-3.5 pl-11 pr-4 font-mono text-base sm:text-lg font-bold tracking-wider text-slate-900 focus:border-emerald-600 focus:bg-white focus:outline-none"
                />
              </div>
              <p className="text-[11px] text-slate-500">
                Respectez exactement les 20 caractères (majuscules, minuscules, chiffres et symboles). Tout faux remplissage ou code JavaScript est automatiquement refusé.
              </p>
            </div>

            <div className="flex flex-col sm:flex-row gap-3 pt-1">
              <button
                type="submit"
                disabled={submitting || !licenseKey.trim()}
                className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-700 px-6 py-3.5 text-sm font-bold text-white hover:bg-emerald-800 disabled:opacity-40 transition-colors cursor-pointer"
              >
                <CheckCircle2 className="h-4 w-4" />
                <span>
                  {submitting
                    ? 'Vérification de la clé...'
                    : 'Activer et accéder aux opérations Pro'}
                </span>
              </button>

              <button
                type="button"
                onClick={onSignOut}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-red-200 bg-red-50 px-4 py-3.5 text-xs font-bold text-red-700 hover:bg-red-600 hover:text-white transition-colors cursor-pointer"
              >
                <span>Retour</span>
                <X className="h-4 w-4" />
              </button>
            </div>
          </form>

          {/* Right: WhatsApp 0851797375 & Future Mobile Money API */}
          <div className="lg:col-span-5 space-y-4">
            <section className="rounded-2xl border border-emerald-200 bg-white p-6 space-y-4">
              <div className="flex items-center gap-2.5">
                <MessageCircle className="h-6 w-6 text-emerald-700 shrink-0" />
                <div>
                  <h2 className="text-base font-bold text-slate-900">
                    Pas encore de clé ? Contactez-nous sur WhatsApp
                  </h2>
                  <p className="text-xs font-mono font-bold text-emerald-700">
                    Numéro officiel : {WHATSAPP_ACTIVATION_DISPLAY}
                  </p>
                </div>
              </div>

              <div className="space-y-2 text-xs text-slate-600 leading-relaxed">
                <p>
                  1. Lisez ci-dessus tout ce que <strong>ESPO COMATIQUE</strong> vous permet d’accomplir (facture vocale, scan photo/QR, caisse CDF/USD, dettes, SERVIR multi-téléphones).
                </p>
                <p>
                  2. Cliquez ci-dessous pour contacter le <strong>WhatsApp {WHATSAPP_ACTIVATION_DISPLAY}</strong> et recevoir votre clé unique.
                </p>
                <p>
                  3. Une seule clé suffit pour <strong>ce compte Google et tous les téléphones collaborateurs</strong> connectés à votre boutique.
                </p>
              </div>

              <a
                href={whatsappHref}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-700 px-5 py-3.5 text-sm font-bold text-white hover:bg-emerald-800 transition-colors"
              >
                <MessageCircle className="h-4 w-4" />
                <span>
                  Demander ma clé sur WhatsApp ({WHATSAPP_ACTIVATION_DISPLAY})
                </span>
              </a>
            </section>

            {/* Mobile Money Automatic Payment (API Readiness Card) */}
            <section className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Wallet className="h-5 w-5 text-slate-800 shrink-0" />
                  <h3 className="text-sm font-bold text-slate-900">
                    Achat &amp; Activation par Mobile Money
                  </h3>
                </div>
                <span className="text-[11px] font-bold text-amber-700">
                  Prochainement
                </span>
              </div>
              <p className="text-xs text-slate-600 leading-relaxed">
                Une passerelle API Mobile Money (M-Pesa, Orange Money, Airtel Money) est prête pour permettre prochainement l’achat automatique et la livraison instantanée de clés. Actuellement, l’activation se fait via WhatsApp au <strong>{WHATSAPP_ACTIVATION_DISPLAY}</strong>.
              </p>

              <button
                type="button"
                disabled={checkingMm}
                onClick={handleCheckMobileMoney}
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-xs font-bold text-slate-800 hover:bg-slate-100 disabled:opacity-50 cursor-pointer"
              >
                <Smartphone className="h-4 w-4 text-emerald-700" />
                <span>
                  {checkingMm
                    ? 'Vérification passerelle...'
                    : 'Payer par Mobile Money (Bientôt via API)'}
                </span>
              </button>

              {mobileMoneyNotice && (
                <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs font-medium text-amber-900">
                  {mobileMoneyNotice}
                </div>
              )}
            </section>
          </div>
        </div>
      </main>
    </div>
  );
};
