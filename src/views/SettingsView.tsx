import {
  Building2,
  Camera,
  CheckCircle2,
  Download,
  HardDrive,
  ImagePlus,
  KeyRound,
  MessageCircle,
  RotateCcw,
  SlidersHorizontal,
  Upload,
  Wifi,
  WifiOff,
} from 'lucide-react';
import React, { useRef, useState } from 'react';
import { PWAInstallButton } from '../components/PWAInstallButton';
import {
  DEFAULT_CURRENCIES,
  getSectorById,
  WHATSAPP_ACTIVATION_DISPLAY,
  WHATSAPP_ACTIVATION_INTL,
} from '../data/sectors';
import { useOnlineStatus } from '../hooks/usePWAInstall';
import { getStorageSizeKB, LocalDatabase } from '../store/storage';
import type { CompanySettings, CurrencyCode } from '../types';
import { compressImageFileToDataUrl } from '../utils/imageUtils';
import { buildWhatsAppLink, normalizeAppCurrency } from '../utils/invoiceUtils';

interface SettingsViewProps {
  uid: string;
  settings: CompanySettings;
  db: LocalDatabase;
  onSaveSettings: (next: CompanySettings) => Promise<void>;
  onImportDatabase: (next: LocalDatabase) => void;
  onReconfigureSector: () => void;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  uid,
  settings,
  db,
  onSaveSettings,
  onImportDatabase,
  onReconfigureSector,
}) => {
  const isOnline = useOnlineStatus();
  const [form, setForm] = useState<CompanySettings>({
    ...settings,
    currency: normalizeAppCurrency(settings.currency),
  });
  const [savedNotice, setSavedNotice] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const sectorPhotoInputRef = useRef<HTMLInputElement | null>(null);

  const storageKB = getStorageSizeKB(uid);
  const sectorInfo = getSectorById(form.sectorId);
  const activeSectorPhoto = form.customSectorPhotoDataUrl || sectorInfo.imageUrl;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await onSaveSettings({
      ...form,
      currency: normalizeAppCurrency(form.currency),
    });
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 2500);
  };

  const handleUploadSectorPhoto = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressed = await compressImageFileToDataUrl(file, 640, 0.82);
      setForm((prev) => ({ ...prev, customSectorPhotoDataUrl: compressed }));
    } catch {
      // ignore invalid image
    }
  };

  const handleDownloadBackup = () => {
    const blob = new Blob([JSON.stringify(db, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `espo-comatique-sauvegarde-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImportError(null);
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result)) as LocalDatabase;
        if (
          !Array.isArray(parsed.products) ||
          !Array.isArray(parsed.sales) ||
          !parsed.settings
        ) {
          setImportError('Fichier de sauvegarde invalide.');
          return;
        }
        onImportDatabase(parsed);
        setForm(parsed.settings);
        setSavedNotice(true);
        setTimeout(() => setSavedNotice(false), 2500);
      } catch {
        setImportError('Impossible de lire ce fichier JSON.');
      }
    };
    reader.readAsText(file);
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      <form
        onSubmit={handleSubmit}
        className="lg:col-span-7 rounded-xl border border-slate-200 bg-white p-5 sm:p-6 space-y-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-4">
          <div className="flex items-center gap-2.5">
            <Building2 className="h-5 w-5 text-emerald-700" />
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Informations de l’entreprise
              </h2>
              <p className="text-xs text-slate-500">
                {form.sectorLabel} · {form.activityLabel}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            {savedNotice && (
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
                <CheckCircle2 className="h-4 w-4" />
                <span>Enregistré</span>
              </span>
            )}
            <button
              type="button"
              onClick={onReconfigureSector}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-100 cursor-pointer"
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
              <span>Changer secteur</span>
            </button>
          </div>
        </div>

        {/* Custom Sector / Boutique Photo Manager */}
        <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 flex flex-col sm:flex-row items-start sm:items-center gap-4">
          <div className="h-20 w-32 overflow-hidden rounded-lg border border-slate-200 bg-white shrink-0">
            <img
              src={activeSectorPhoto}
              alt={form.sectorLabel}
              referrerPolicy="no-referrer"
              className="h-full w-full object-cover"
            />
          </div>
          <div className="flex-1 space-y-2">
            <p className="text-xs font-semibold text-slate-900 flex items-center gap-1.5">
              <Camera className="h-4 w-4 text-emerald-700" />
              <span>
                Photo d’illustration ({form.customSectorPhotoDataUrl ? 'Personnalisée' : 'Par défaut'})
              </span>
            </p>
            <div className="flex flex-wrap gap-2">
              <input
                ref={sectorPhotoInputRef}
                type="file"
                accept="image/*"
                onChange={handleUploadSectorPhoto}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => sectorPhotoInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 cursor-pointer"
              >
                <ImagePlus className="h-3.5 w-3.5" />
                <span>Importer ma photo</span>
              </button>
              {form.customSectorPhotoDataUrl && (
                <button
                  type="button"
                  onClick={() =>
                    setForm((prev) => ({
                      ...prev,
                      customSectorPhotoDataUrl: undefined,
                    }))
                  }
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>Photo par défaut</span>
                </button>
              )}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Nom de l’entreprise / Boutique
            </label>
            <input
              type="text"
              required
              value={form.companyName}
              onChange={(e) => setForm({ ...form, companyName: e.target.value })}
              className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm focus:border-emerald-600 focus:bg-white focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Secteur (modifiable)
            </label>
            <input
              type="text"
              required
              value={form.sectorLabel}
              onChange={(e) => setForm({ ...form, sectorLabel: e.target.value })}
              className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm focus:border-emerald-600 focus:bg-white focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Activité de vente (modifiable)
            </label>
            <input
              type="text"
              required
              value={form.activityLabel}
              onChange={(e) => setForm({ ...form, activityLabel: e.target.value })}
              className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm focus:border-emerald-600 focus:bg-white focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Gérant / Responsable
            </label>
            <input
              type="text"
              value={form.ownerName}
              onChange={(e) => setForm({ ...form, ownerName: e.target.value })}
              className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm focus:border-emerald-600 focus:bg-white focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Téléphone boutique
            </label>
            <input
              type="tel"
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
              className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm font-mono focus:border-emerald-600 focus:bg-white focus:outline-none"
            />
          </div>

          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Adresse complète
            </label>
            <input
              type="text"
              value={form.address}
              onChange={(e) => setForm({ ...form, address: e.target.value })}
              className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm focus:border-emerald-600 focus:bg-white focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              N° Fiscal (NIF / RCCM / ID Nat)
            </label>
            <input
              type="text"
              value={form.taxId}
              onChange={(e) => setTaxIdOrTax(e.target.value)}
              className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm font-mono focus:border-emerald-600 focus:bg-white focus:outline-none"
            />
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-slate-700">
              Devise affichée (CDF ou USD)
            </label>
            <div className="grid grid-cols-2 gap-2">
              {DEFAULT_CURRENCIES.map((c) => {
                const active = normalizeAppCurrency(form.currency) === c.code;
                return (
                  <button
                    key={c.code}
                    type="button"
                    onClick={() =>
                      setForm({ ...form, currency: c.code as CurrencyCode })
                    }
                    className={`rounded-lg border px-3 py-2.5 text-xs font-bold transition-colors cursor-pointer ${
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

          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Message en pied de facture
            </label>
            <input
              type="text"
              value={form.receiptFooter}
              onChange={(e) => setForm({ ...form, receiptFooter: e.target.value })}
              className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm focus:border-emerald-600 focus:bg-white focus:outline-none"
            />
          </div>
        </div>

        <div className="flex justify-end border-t border-slate-200 pt-4">
          <button
            type="submit"
            className="rounded-lg bg-emerald-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-emerald-800 cursor-pointer"
          >
            Enregistrer les informations
          </button>
        </div>
      </form>

      <div className="lg:col-span-5 space-y-5">
        <section className="rounded-xl border border-emerald-200 bg-white p-5 space-y-3">
          <div className="flex items-center gap-2.5">
            <KeyRound className="h-5 w-5 text-emerald-700" />
            <div>
              <h3 className="text-base font-semibold text-slate-900">
                Licence Pro ESPO COMATIQUE
              </h3>
              <p className="text-xs text-emerald-700 font-semibold">
                {db.license?.provider === 'owner_admin'
                  ? 'Accès Propriétaire Principal (Sans clé requise)'
                  : db.license?.activated
                    ? `Activée (${db.license.keyMasked || 'Clé vérifiée'})`
                    : 'En attente d’activation'}
              </p>
            </div>
          </div>
          <p className="text-xs text-slate-600">
            Une seule clé active ce compte Google et l’ensemble de vos téléphones collaborateurs connectés (SERVIR). Support WhatsApp : <strong>{WHATSAPP_ACTIVATION_DISPLAY}</strong>. Paiement automatique Mobile Money bientôt disponible par API.
          </p>
          <a
            href={buildWhatsAppLink(
              WHATSAPP_ACTIVATION_INTL,
              `Bonjour, je contacte le support ESPO COMATIQUE (${settings.companyName || 'Boutique'}).`
            )}
            target="_blank"
            rel="noopener noreferrer"
            className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-emerald-700 px-4 py-2.5 text-xs font-bold text-white hover:bg-emerald-800 transition-colors"
          >
            <MessageCircle className="h-4 w-4" />
            <span>Contacter WhatsApp {WHATSAPP_ACTIVATION_DISPLAY}</span>
          </a>
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
          <div className="flex items-center gap-2.5">
            <HardDrive className="h-5 w-5 text-slate-700" />
            <div>
              <h3 className="text-base font-semibold text-slate-900">
                Stockage Local & Mode Hors Ligne
              </h3>
              <p className="text-xs text-slate-500">
                Toutes vos données restent enregistrées sur cet appareil
              </p>
            </div>
          </div>

          <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5 space-y-2 text-xs">
            <div className="flex items-center justify-between">
              <span className="text-slate-600">État de la connexion</span>
              <span
                className={`inline-flex items-center gap-1.5 font-semibold ${
                  isOnline ? 'text-emerald-700' : 'text-amber-700'
                }`}
              >
                {isOnline ? (
                  <>
                    <Wifi className="h-3.5 w-3.5" />
                    <span>En ligne</span>
                  </>
                ) : (
                  <>
                    <WifiOff className="h-3.5 w-3.5" />
                    <span>Hors ligne (100% opérationnel)</span>
                  </>
                )}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-600">Espace local utilisé</span>
              <span className="font-mono font-semibold text-slate-900 tabular-nums">
                {storageKB} Ko
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-600">Produits / Ventes / Clients</span>
              <span className="font-mono font-semibold text-slate-900 tabular-nums">
                {db.products.length} / {db.sales.length} / {db.customers.length}
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <PWAInstallButton />
          </div>

          <div className="border-t border-slate-200 pt-4 space-y-2.5">
            <button
              type="button"
              onClick={handleDownloadBackup}
              className="w-full inline-flex items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-xs font-semibold text-slate-800 hover:bg-slate-50 cursor-pointer"
            >
              <Download className="h-4 w-4" />
              <span>Télécharger une sauvegarde (JSON)</span>
            </button>

            <input
              ref={fileInputRef}
              type="file"
              accept="application/json"
              onChange={handleFileChange}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="w-full inline-flex items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-xs font-semibold text-slate-800 hover:bg-slate-50 cursor-pointer"
            >
              <Upload className="h-4 w-4" />
              <span>Restaurer depuis un fichier</span>
            </button>

            {importError && (
              <p className="text-xs font-medium text-red-700">{importError}</p>
            )}
          </div>
        </section>
      </div>
    </div>
  );

  function setTaxIdOrTax(val: string) {
    setForm((prev) => ({ ...prev, taxId: val }));
  }
};
