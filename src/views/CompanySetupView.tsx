import {
  ArrowRight,
  Building2,
  Camera,
  CheckCircle2,
  ImagePlus,
  LogOut,
  PenLine,
  RotateCcw,
  Store,
  X,
} from 'lucide-react';
import React, { useRef, useState } from 'react';
import { EspoLogo } from '../components/EspoLogo';
import {
  BUSINESS_SECTORS,
  DEFAULT_CURRENCIES,
  getSectorById,
} from '../data/sectors';
import type { CompanySettings, CurrencyCode } from '../types';
import { compressImageFileToDataUrl } from '../utils/imageUtils';
import { normalizeAppCurrency } from '../utils/invoiceUtils';

interface CompanySetupViewProps {
  userEmail: string;
  userName: string;
  initialSettings: CompanySettings;
  onCompleteSetup: (settings: CompanySettings) => Promise<void>;
  onCancel?: () => void;
  onSignOut: () => void;
}

export const CompanySetupView: React.FC<CompanySetupViewProps> = ({
  userEmail,
  userName,
  initialSettings,
  onCompleteSetup,
  onCancel,
  onSignOut,
}) => {
  const [selectedSectorId, setSelectedSectorId] = useState<string>(
    initialSettings.sectorId || 'aliment'
  );
  const [customSectorLabel, setCustomSectorLabel] = useState<string>(
    initialSettings.sectorId === 'custom' ? initialSettings.sectorLabel : ''
  );
  const [customSectorPhotoDataUrl, setCustomSectorPhotoDataUrl] = useState<
    string | undefined
  >(initialSettings.customSectorPhotoDataUrl);

  const [activityLabel, setActivityLabel] = useState<string>(
    initialSettings.activityLabel || BUSINESS_SECTORS[0].activities[0]
  );
  const [customActivityInput, setCustomActivityInput] = useState<string>('');
  const [companyName, setCompanyName] = useState<string>(
    initialSettings.companyName || ''
  );
  const [ownerName, setOwnerName] = useState<string>(
    initialSettings.ownerName || userName || ''
  );
  const [phone, setPhone] = useState<string>(initialSettings.phone || '');
  const [address, setAddress] = useState<string>(initialSettings.address || '');
  const [taxId, setTaxId] = useState<string>(initialSettings.taxId || '');

  const [currency, setCurrency] = useState<CurrencyCode>(
    normalizeAppCurrency(initialSettings.currency)
  );
  const [receiptFooter, setReceiptFooter] = useState<string>(
    initialSettings.receiptFooter || 'Merci pour votre confiance · ESPO COMATIQUE.'
  );

  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const photoInputRef = useRef<HTMLInputElement | null>(null);

  const activeSector = getSectorById(selectedSectorId);
  const activePreviewImage = customSectorPhotoDataUrl || activeSector.imageUrl;

  const handleSelectSector = (sectorId: string) => {
    setSelectedSectorId(sectorId);
    const sec = getSectorById(sectorId);
    if (sectorId === 'custom') {
      setActivityLabel('');
    } else if (sec.activities.length > 0) {
      setActivityLabel(sec.activities[0]);
      setCustomActivityInput('');
    }
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressed = await compressImageFileToDataUrl(file, 640, 0.82);
      setCustomSectorPhotoDataUrl(compressed);
    } catch {
      setErrorMsg('Impossible de charger cette photo. Essayez un fichier JPG ou PNG.');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    const finalSectorLabel =
      selectedSectorId === 'custom'
        ? customSectorLabel.trim() || 'Commerce personnalisé'
        : activeSector.label;

    const finalActivity =
      customActivityInput.trim() || activityLabel.trim() || finalSectorLabel;

    const finalCurrency: CurrencyCode = normalizeAppCurrency(currency);

    if (!companyName.trim()) {
      setErrorMsg("Veuillez saisir le nom de votre entreprise.");
      return;
    }

    setSaving(true);
    try {
      await onCompleteSetup({
        configured: true,
        companyName: companyName.trim(),
        sectorId: selectedSectorId,
        sectorLabel: finalSectorLabel,
        activityLabel: finalActivity,
        customSectorPhotoDataUrl,
        ownerName: ownerName.trim() || userName || 'Gérant',
        phone: phone.trim(),
        address: address.trim(),
        taxId: taxId.trim(),
        currency: finalCurrency,
        receiptFooter: receiptFooter.trim() || 'Merci pour votre confiance.',
        autoPrintReceipt: false,
      });
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Erreur lors de la sauvegarde de votre configuration.'
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          <div className="flex items-center gap-3">
            <EspoLogo size="sm" />
            <span className="text-slate-300 hidden sm:inline" aria-hidden="true">
              /
            </span>
            <span className="hidden sm:inline text-sm font-semibold text-slate-700">
              Configuration de l’entreprise
            </span>
          </div>

          <div className="flex items-center gap-2.5">
            {onCancel && (
              <button
                type="button"
                onClick={onCancel}
                className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-bold text-red-700 hover:bg-red-600 hover:text-white transition-colors cursor-pointer"
              >
                <span>Retour</span>
                <X className="h-3.5 w-3.5" />
              </button>
            )}
            <span className="hidden md:inline text-xs text-slate-500 font-mono">
              {userEmail}
            </span>
            <button
              type="button"
              onClick={onSignOut}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>Changer de compte</span>
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 sm:px-6 py-8">
        <form onSubmit={handleSubmit} className="space-y-8">
          {/* Step 1: Commercial Sector Choice with Photos + Custom Photo Option */}
          <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-7 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h1 className="font-display text-xl sm:text-2xl font-bold text-slate-900">
                  1. Choisissez le secteur commercial (ou saisissez-le manuellement)
                </h1>
                <p className="mt-1 text-sm text-slate-500">
                  Sélectionnez un secteur par défaut avec illustration du Congo ou importez votre propre photo d’entreprise.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {BUSINESS_SECTORS.map((sector) => {
                const selected = selectedSectorId === sector.id;
                return (
                  <button
                    key={sector.id}
                    type="button"
                    onClick={() => handleSelectSector(sector.id)}
                    className={`group overflow-hidden rounded-xl border text-left transition-all cursor-pointer ${
                      selected
                        ? 'border-emerald-700 ring-2 ring-emerald-700/20 bg-emerald-50/40'
                        : 'border-slate-200 bg-white hover:border-slate-300'
                    }`}
                  >
                    <div className="relative aspect-[4/3] w-full bg-slate-100 overflow-hidden">
                      <img
                        src={sector.imageUrl}
                        alt={sector.label}
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                      />
                      {selected && (
                        <div className="absolute right-2.5 top-2.5 flex h-7 w-7 items-center justify-center rounded-full bg-emerald-700 text-white">
                          <CheckCircle2 className="h-4 w-4" />
                        </div>
                      )}
                    </div>
                    <div className="p-3.5">
                      <p className="text-sm font-bold text-slate-900">{sector.label}</p>
                      <p className="mt-1 text-xs text-slate-500 line-clamp-2">
                        {sector.subtitle}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>

            {selectedSectorId === 'custom' && (
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-4">
                <label className="block text-xs font-semibold text-slate-800 mb-1.5">
                  Saisir manuellement le nom de votre secteur
                </label>
                <input
                  type="text"
                  required
                  value={customSectorLabel}
                  onChange={(e) => setCustomSectorLabel(e.target.value)}
                  placeholder="Ex : Bijouterie, Librairie, Pâtisserie artisanale, Matériel agricole..."
                  className="w-full rounded-lg border border-slate-200 bg-white px-4 py-3 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none"
                />
              </div>
            )}

            {/* Custom Business Category Photo Picker */}
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 flex flex-col sm:flex-row items-start sm:items-center gap-4">
              <div className="h-24 w-36 overflow-hidden rounded-lg border border-slate-200 bg-white shrink-0">
                <img
                  src={activePreviewImage}
                  alt="Photo d'illustration de votre catégorie"
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover"
                />
              </div>
              <div className="flex-1 space-y-2">
                <p className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                  <Camera className="h-4 w-4 text-emerald-700" />
                  <span>
                    Photo de votre boutique / catégorie :{' '}
                    {customSectorPhotoDataUrl
                      ? 'Photo personnalisée chargée'
                      : 'Photo par défaut du secteur'}
                  </span>
                </p>
                <p className="text-xs text-slate-500">
                  Vous pouvez conserver l’image par défaut ou importer la vraie photo de votre entreprise / rayon.
                </p>
                <div className="flex flex-wrap gap-2">
                  <input
                    ref={photoInputRef}
                    type="file"
                    accept="image/*"
                    onChange={handlePhotoUpload}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => photoInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 cursor-pointer"
                  >
                    <ImagePlus className="h-4 w-4" />
                    <span>Mettre ma propre photo</span>
                  </button>
                  {customSectorPhotoDataUrl && (
                    <button
                      type="button"
                      onClick={() => setCustomSectorPhotoDataUrl(undefined)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      <span>Laisser photo par défaut</span>
                    </button>
                  )}
                </div>
              </div>
            </div>
          </section>

          {/* Step 2: Sales Activity Selection */}
          <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-7 space-y-5">
            <div className="flex items-center gap-2.5">
              <Store className="h-5 w-5 text-emerald-700" />
              <div>
                <h2 className="font-display text-lg sm:text-xl font-bold text-slate-900">
                  2. Précisez votre activité de vente (par défaut ou manuelle)
                </h2>
                <p className="text-xs text-slate-500">
                  Choisissez parmi les activités proposées ou saisissez la vôtre manuellement.
                </p>
              </div>
            </div>

            {activeSector.activities.length > 0 && (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                {activeSector.activities.map((act) => {
                  const selected =
                    !customActivityInput.trim() && activityLabel === act;
                  return (
                    <button
                      key={act}
                      type="button"
                      onClick={() => {
                        setActivityLabel(act);
                        setCustomActivityInput('');
                      }}
                      className={`flex items-center justify-between rounded-xl border px-4 py-3 text-left text-sm font-semibold transition-colors cursor-pointer ${
                        selected
                          ? 'border-emerald-700 bg-emerald-700 text-white'
                          : 'border-slate-200 bg-slate-50 text-slate-800 hover:bg-slate-100'
                      }`}
                    >
                      <span className="pr-2">{act}</span>
                      {selected && <CheckCircle2 className="h-4 w-4 shrink-0" />}
                    </button>
                  );
                })}
              </div>
            )}

            <div>
              <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 mb-1.5">
                <PenLine className="h-3.5 w-3.5 text-emerald-700" />
                <span>Ou saisir manuellement votre activité commerciale :</span>
              </label>
              <input
                type="text"
                value={customActivityInput}
                onChange={(e) => setCustomActivityInput(e.target.value)}
                placeholder="Ex : Dépôt gros/détail Kinshasa, vente de vivres frais et conserves..."
                className="w-full rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-900 focus:border-emerald-600 focus:bg-white focus:outline-none"
              />
            </div>
          </section>

          {/* Step 3: Company Identity for Invoices */}
          <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-7 space-y-5">
            <div className="flex items-center gap-2.5">
              <Building2 className="h-5 w-5 text-emerald-700" />
              <div>
                <h2 className="font-display text-lg sm:text-xl font-bold text-slate-900">
                  3. Informations de l’entreprise (pour vos factures)
                </h2>
                <p className="text-xs text-slate-500">
                  Tous les champs sont personnalisables librement.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Nom commercial de l’entreprise *
                </label>
                <input
                  type="text"
                  required
                  value={companyName}
                  onChange={(e) => setCompanyName(e.target.value)}
                  placeholder="Ex : Établissements Espoir, Alimentation Matonge, Quincaillerie Kasaï..."
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-sm font-medium text-slate-900 focus:border-emerald-600 focus:bg-white focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Nom du responsable / gérant
                </label>
                <input
                  type="text"
                  value={ownerName}
                  onChange={(e) => setOwnerName(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-900 focus:border-emerald-600 focus:bg-white focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Téléphone boutique (WhatsApp / SMS)
                </label>
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+243 ..."
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-sm font-mono text-slate-900 focus:border-emerald-600 focus:bg-white focus:outline-none"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Adresse physique
                </label>
                <input
                  type="text"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="Avenue, commune, ville"
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-900 focus:border-emerald-600 focus:bg-white focus:outline-none"
                />
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-700">
                  Devise principale (CDF ou USD)
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {DEFAULT_CURRENCIES.map((c) => {
                    const active = currency === c.code;
                    return (
                      <button
                        key={c.code}
                        type="button"
                        onClick={() => setCurrency(c.code)}
                        className={`rounded-lg border px-3 py-3 text-xs font-bold transition-colors cursor-pointer ${
                          active
                            ? 'border-emerald-700 bg-emerald-700 text-white'
                            : 'border-slate-200 bg-slate-50 text-slate-800 hover:bg-slate-100'
                        }`}
                      >
                        {c.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  N° Fiscal / RCCM / ID Nat (optionnel)
                </label>
                <input
                  type="text"
                  value={taxId}
                  onChange={(e) => setTaxId(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-sm font-mono text-slate-900 focus:border-emerald-600 focus:bg-white focus:outline-none"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Pied de facture
                </label>
                <input
                  type="text"
                  value={receiptFooter}
                  onChange={(e) => setReceiptFooter(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-900 focus:border-emerald-600 focus:bg-white focus:outline-none"
                />
              </div>
            </div>

            {errorMsg && (
              <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-800">
                {errorMsg}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-end gap-3 pt-2">
              {onCancel && (
                <button
                  type="button"
                  onClick={onCancel}
                  className="inline-flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-5 py-4 text-sm font-bold text-red-700 hover:bg-red-600 hover:text-white transition-colors cursor-pointer"
                >
                  <span>Retour</span>
                  <X className="h-4 w-4" />
                </button>
              )}
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-2.5 rounded-xl bg-emerald-700 px-7 py-4 text-base font-bold text-white transition-colors hover:bg-emerald-800 disabled:opacity-60 cursor-pointer"
              >
                <span>
                  {saving
                    ? 'Enregistrement...'
                    : 'Valider la configuration et ouvrir ESPO COMATIQUE'}
                </span>
                <ArrowRight className="h-5 w-5" />
              </button>
            </div>
          </section>
        </form>
      </main>
    </div>
  );
};
