import { BookOpen, FileText, ShieldCheck, X } from 'lucide-react';
import React, { useState } from 'react';

export type LegalGuideTab = 'guide' | 'privacy' | 'terms';

interface LegalAndGuideModalProps {
  isOpen: boolean;
  initialTab?: LegalGuideTab;
  onClose: () => void;
}

export const LegalAndGuideModal: React.FC<LegalAndGuideModalProps> = ({
  isOpen,
  initialTab = 'guide',
  onClose,
}) => {
  const [activeTab, setActiveTab] = useState<LegalGuideTab>(initialTab);

  React.useEffect(() => {
    if (isOpen) {
      setActiveTab(initialTab);
    }
  }, [isOpen, initialTab]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="Guide complet, politique de confidentialité et conditions d'utilisation"
    >
      <div className="flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4 sm:px-6">
          <div>
            <h2 className="font-display text-lg sm:text-xl font-extrabold text-slate-900">
              ESPO COMATIQUE · Documentation & Informations Légales
            </h2>
            <p className="text-xs text-slate-500">
              Guide d’utilisation complet, confidentialité des données et conditions d’utilisation
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-200 p-2 text-slate-500 hover:bg-slate-50 hover:text-slate-900 cursor-pointer"
            aria-label="Fermer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Navigation Tabs */}
        <div className="flex flex-wrap gap-2 border-b border-slate-200 bg-slate-50 px-5 py-3 sm:px-6">
          <button
            type="button"
            onClick={() => setActiveTab('guide')}
            className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-bold transition-colors cursor-pointer ${
              activeTab === 'guide'
                ? 'bg-emerald-700 text-white'
                : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
            }`}
          >
            <BookOpen className="h-4 w-4" />
            <span>Guide complet</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('privacy')}
            className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-bold transition-colors cursor-pointer ${
              activeTab === 'privacy'
                ? 'bg-slate-900 text-white'
                : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
            }`}
          >
            <ShieldCheck className="h-4 w-4" />
            <span>Politique de confidentialité</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('terms')}
            className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-bold transition-colors cursor-pointer ${
              activeTab === 'terms'
                ? 'bg-slate-900 text-white'
                : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
            }`}
          >
            <FileText className="h-4 w-4" />
            <span>Conditions d’utilisation</span>
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-7 space-y-6 text-sm text-slate-700 leading-relaxed">
          {activeTab === 'guide' && (
            <div className="space-y-6">
              <div>
                <h3 className="font-display text-lg font-bold text-slate-900">
                  Guide complet d’utilisation — ESPO COMATIQUE
                </h3>
                <p className="mt-1 text-slate-600">
                  Suivez ce guide étape par étape pour maîtriser chaque module de votre point de vente, en ligne comme hors ligne.
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-1.5">
                  <p className="font-bold text-slate-900">
                    1. Connexion Google, Clé Pro (WhatsApp 0851797375) &amp; Configuration
                  </p>
                  <p className="text-xs text-slate-600">
                    Connectez votre compte Google, puis activez votre licence Pro à l’aide d’une clé unique délivrée sur WhatsApp au <strong>0851797375</strong> (paiement automatique Mobile Money bientôt disponible). Renseignez ensuite votre entreprise, votre devise (<strong>CDF</strong> ou <strong>USD</strong>), votre secteur et votre photo commerciale.
                  </p>
                </div>

                <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-1.5">
                  <p className="font-bold text-slate-900">
                    2. Enregistrer Produit (catalogue & conditionnements)
                  </p>
                  <p className="text-xs text-slate-600">
                    Ajoutez chaque article avec sa photo (pour la reconnaissance visuelle), son code-barres, son coût d’achat, son prix de vente, sa quantité initiale et son seuil critique. Ajoutez aussi des variantes d’unités (carton, sac, boîte, paquet, kilo) afin que la facture vocale applique le tarif exact de chaque conditionnement. Chaque produit reste totalement modifiable à tout moment.
                  </p>
                </div>

                <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-1.5">
                  <p className="font-bold text-slate-900">
                    3. Calcul Auto (calculateur vocal rapide sur chiffres)
                  </p>
                  <p className="text-xs text-slate-600">
                    Utilisez <strong>Dicter</strong>, <strong>Audio micro</strong> ou le clavier tactile pour calculer rapidement des chiffres avec les quatre signes : <strong>+</strong> (plus), <strong>-</strong> (moins), <strong>×</strong> (fois), <strong>:</strong> (divisé par). Ce calcul sert uniquement à connaître un montant instantanément sans toucher aux stocks.
                  </p>
                </div>

                <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-1.5">
                  <p className="font-bold text-slate-900">
                    4. Calcul Facture (facture vocale sur produits enregistrés)
                  </p>
                  <p className="text-xs text-slate-600">
                    Dictez par exemple <em>« 6 carton sardine + 5 sac riz + 6 boites lait »</em> ou sélectionnez vos fiches produits. La facture est strictement basée sur vos produits enregistrés. Choisissez « Sur place » ou « Livraison rapide », validez la facture pour déduire automatiquement les stocks, puis envoyez le reçu par <strong>WhatsApp</strong> ou <strong>SMS</strong> au client.
                  </p>
                </div>

                <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-1.5">
                  <p className="font-bold text-slate-900">
                    5. Scan Auto & Scannage QR / Photo
                  </p>
                  <p className="text-xs text-slate-600">
                    Scannez les codes-barres et codes QR en temps réel via la caméra ou un lecteur USB/Bluetooth, ou identifiez un produit directement grâce à sa photo (capture caméra en direct, image importée ou grille visuelle hors ligne).
                  </p>
                </div>

                <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-1.5">
                  <p className="font-bold text-slate-900">
                    6. Clients, Mouvements de Stock (+/-), Caisse & Hors Ligne
                  </p>
                  <p className="text-xs text-slate-600">
                    Enregistrez vos clients pour consulter leur historique d’achats. Dans <strong>Gestion Commerciale</strong>, enregistrez vos entrées et sorties de stock (+/-), suivez la caisse (entrées/sorties), gérez les livraisons rapides et exportez ou restaurez vos données en JSON. L’application fonctionne hors ligne et peut être installée sur votre téléphone ou PC.
                  </p>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'privacy' && (
            <div className="space-y-4">
              <h3 className="font-display text-lg font-bold text-slate-900">
                Politique de confidentialité — ESPO COMATIQUE
              </h3>
              <p className="text-xs text-slate-500">
                Dernière mise à jour : Novembre 2026
              </p>

              <section className="space-y-2">
                <h4 className="font-bold text-slate-900">
                  1. Données collectées et authentification Google
                </h4>
                <p>
                  Lorsque vous vous connectez avec Google, ESPO COMATIQUE utilise uniquement votre identifiant unique Google, votre nom d’affichage et votre adresse e-mail afin d’ouvrir votre espace de travail personnel et de synchroniser les paramètres de votre entreprise (nom commercial, secteur, adresse, téléphone, devise et pied de facture).
                </p>
              </section>

              <section className="space-y-2">
                <h4 className="font-bold text-slate-900">
                  2. Stockage local sur votre appareil
                </h4>
                <p>
                  Vos produits, photos de produits, ventes, factures, fiches clients, mouvements de stock et mouvements de caisse sont enregistrés localement dans le stockage de votre navigateur afin de garantir un fonctionnement fluide, rapide et disponible même sans connexion Internet.
                </p>
              </section>

              <section className="space-y-2">
                <h4 className="font-bold text-slate-900">
                  3. Microphone, Caméra et traitement vocal / visuel
                </h4>
                <p>
                  L’accès au microphone et à la caméra n’est activé que lorsque vous appuyez volontairement sur un bouton de dictée vocale, d’enregistrement audio ou de scan. Les extraits audio ou captures photo envoyés pour analyse vocale ou reconnaissance produit sont traités uniquement pour exécuter votre demande instantanée et ne sont ni revendus ni utilisés à des fins publicitaires.
                </p>
              </section>

              <section className="space-y-2">
                <h4 className="font-bold text-slate-900">
                  4. Partage, exportation et suppression de vos données
                </h4>
                <p>
                  ESPO COMATIQUE ne vend, ne loue et ne partage aucune donnée commerciale avec des tiers. Depuis l’onglet Paramètres de la Gestion Commerciale, vous pouvez à tout moment exporter l’intégralité de votre base locale au format JSON, ou la réinitialiser.
                </p>
              </section>
            </div>
          )}

          {activeTab === 'terms' && (
            <div className="space-y-4">
              <h3 className="font-display text-lg font-bold text-slate-900">
                Conditions d’utilisation — ESPO COMATIQUE
              </h3>
              <p className="text-xs text-slate-500">
                Dernière mise à jour : Novembre 2026
              </p>

              <section className="space-y-2">
                <h4 className="font-bold text-slate-900">
                  1. Objet du service
                </h4>
                <p>
                  ESPO COMATIQUE est une application web et hors ligne d’aide à la gestion commerciale, au calcul rapide, à la facturation vocale, au suivi des stocks, à la gestion de caisse et au suivi des livraisons.
                </p>
              </section>

              <section className="space-y-2">
                <h4 className="font-bold text-slate-900">
                  2. Responsabilité du commerçant
                </h4>
                <p>
                  Le commerçant demeure seul responsable de l’exactitude des prix enregistrés, des taux de marge, des informations fiscales ou d’identification (RCCM, NIF, adresse, téléphone), de la vérification physique des stocks et de la conformité légale des reçus envoyés à ses clients par impression, WhatsApp ou SMS.
                </p>
              </section>

              <section className="space-y-2">
                <h4 className="font-bold text-slate-900">
                  3. Sauvegardes et continuité hors ligne
                </h4>
                <p>
                  Les données opérationnelles étant stockées localement sur votre appareil, il est vivement recommandé d’effectuer régulièrement une sauvegarde JSON depuis « Gestion Commerciale → Paramètres » avant tout changement d’appareil ou suppression du cache navigateur.
                </p>
              </section>

              <section className="space-y-2">
                <h4 className="font-bold text-slate-900">
                  4. Disponibilité des fonctions en ligne et hors ligne
                </h4>
                <p>
                  Les opérations courantes (calculatrice arithmétique écrite, ajout produit, facturation sur catalogue, gestion de caisse et mouvements de stock) fonctionnent hors ligne. Les fonctionnalités nécessitant une synchronisation cloud, la transcription audio serveur ou la reconnaissance photo intelligente requièrent une connexion Internet active.
                </p>
              </section>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="border-t border-slate-200 bg-slate-50 px-5 py-3.5 sm:px-6 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl bg-slate-900 px-5 py-2.5 text-xs font-bold text-white hover:bg-slate-800 cursor-pointer"
          >
            Fermer
          </button>
        </div>
      </div>
    </div>
  );
};
