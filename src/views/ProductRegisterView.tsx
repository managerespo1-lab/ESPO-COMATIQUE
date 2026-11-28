import {
  Camera,
  CheckCircle2,
  Edit3,
  ImagePlus,
  Layers,
  Mic,
  MicOff,
  Package,
  Plus,
  Radio,
  ScanBarcode,
  Sparkles,
  Trash2,
  Wand2,
  X,
} from 'lucide-react';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { BarcodeScannerModal } from '../components/BarcodeScannerModal';
import { ProductIconBadge } from '../components/ProductIcon';
import { DEFAULT_PRODUCT_UNITS, getSectorById } from '../data/sectors';
import { useOnlineStatus } from '../hooks/usePWAInstall';
import { useVoiceInput } from '../hooks/useVoiceInput';
import type {
  CompanySettings,
  Product,
  ProductIconKey,
  ProductUnitVariant,
} from '../types';
import { safeStopMediaStream } from '../utils/cameraUtils';
import {
  captureVideoFrameToDataUrl,
  compressImageFileToDataUrl,
} from '../utils/imageUtils';
import { calculateMarginPercent, formatMoney } from '../utils/invoiceUtils';
import {
  DraftProductQuickAdd,
  parseAudioCatalogProductsWithAI,
  parseCatalogProductsLocally,
  parseCatalogProductsWithAI,
} from '../utils/voiceOrderParser';

interface ProductRegisterViewProps {
  products: Product[];
  settings: CompanySettings;
  initialEditProductId?: string;
  onClearInitialEdit?: () => void;
  onAddProduct: (product: Omit<Product, 'id' | 'updatedAt'>) => void;
  onUpdateProduct: (id: string, patch: Partial<Product>) => void;
  onDeleteProduct: (id: string) => void;
  onRestockProduct: (id: string, delta: number, reason?: string) => void;
}

const ICON_OPTIONS: { key: ProductIconKey; label: string }[] = [
  { key: 'package', label: 'Colis / Standard' },
  { key: 'droplets', label: 'Liquide / Bouteille' },
  { key: 'cup-soda', label: 'Boisson / Canette' },
  { key: 'wheat', label: 'Épice / Céréale / Pain' },
  { key: 'shopping-bag', label: 'Sac / Épicerie' },
  { key: 'milk', label: 'Lait / Frais' },
  { key: 'coffee', label: 'Café / Thé' },
  { key: 'sparkles', label: 'Pharmacie / Hygiène' },
];

export const ProductRegisterView: React.FC<ProductRegisterViewProps> = ({
  products,
  settings,
  initialEditProductId,
  onClearInitialEdit,
  onAddProduct,
  onUpdateProduct,
  onDeleteProduct,
  onRestockProduct,
}) => {
  const isOnline = useOnlineStatus();
  const sector = getSectorById(settings.sectorId);
  const defaultCats = sector.defaultCategories;

  // Quick voice/text batch registration state
  const [quickInput, setQuickInput] = useState('');
  const [isQuickParsing, setIsQuickParsing] = useState(false);
  const [quickError, setQuickError] = useState<string | null>(null);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [barcode, setBarcode] = useState('');
  const [category, setCategory] = useState(defaultCats[0] || 'Général');
  const [useManualCategory, setUseManualCategory] = useState(false);
  const [manualCategory, setManualCategory] = useState('');
  const [iconKey, setIconKey] = useState<ProductIconKey>('package');
  const [photoDataUrl, setPhotoDataUrl] = useState<string | undefined>(undefined);
  const [initialStock, setInitialStock] = useState(20);
  const [stock, setStock] = useState(20);
  const [minStock, setMinStock] = useState(5);
  const [costPrice, setCostPrice] = useState(0);
  const [unitPrice, setUnitPrice] = useState(0);

  const [unit, setUnit] = useState('pièce');
  const [useManualUnit, setUseManualUnit] = useState(false);
  const [manualUnit, setManualUnit] = useState('');
  const [unitVariants, setUnitVariants] = useState<ProductUnitVariant[]>([]);
  const [variantUnitInput, setVariantUnitInput] = useState('carton');
  const [variantManualUnit, setVariantManualUnit] = useState('');
  const [useManualVariantUnit, setUseManualVariantUnit] = useState(false);
  const [variantPrice, setVariantPrice] = useState(0);
  const [variantCostPrice, setVariantCostPrice] = useState(0);
  const [variantStockFactor, setVariantStockFactor] = useState(1);

  const [aliasesText, setAliasesText] = useState('');

  const [scanOpen, setScanOpen] = useState(false);
  const [cameraCaptureOpen, setCameraCaptureOpen] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [savedBanner, setSavedBanner] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const formRef = useRef<HTMLFormElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const cameraOpenRef = useRef(false);

  const commitDraftProducts = useCallback(
    (drafts: DraftProductQuickAdd[], sourceLabel: string) => {
      if (drafts.length === 0) {
        setQuickError(
          'Aucun produit détecté. Exemple : « Jumbo Crevette 200 FC pièce stock 50, Riz Parfumé 35000 sac ».'
        );
        return;
      }
      setQuickError(null);
      const baseTs = Date.now();
      drafts.forEach((d, idx) => {
        onAddProduct({
          name: d.name,
          barcode: String(baseTs + idx).slice(-13),
          category: d.category || defaultCats[0] || 'Général',
          iconKey: 'package',
          photoDataUrl: undefined,
          initialStock: d.stock,
          stock: d.stock,
          minStock: 5,
          costPrice: d.costPrice,
          unitPrice: d.unitPrice,
          unit: d.unit || 'pièce',
          unitVariants: [],
          aliases: [d.name.toLowerCase()],
        });
      });

      setQuickInput('');
      setSavedBanner(
        `${sourceLabel} : ${drafts.length} produit(s) ajouté(s) (${drafts
          .map((d) => d.name)
          .join(', ')}). Vous pouvez ajouter leurs photos ou modifier chaque fiche à droite.`
      );
      window.setTimeout(() => setSavedBanner(null), 6000);
    },
    [defaultCats, onAddProduct]
  );

  const handleQuickTextSubmit = useCallback(
    async (rawText: string, preferAI = false) => {
      const text = rawText.trim();
      if (!text) return;
      setQuickError(null);
      const defCat = defaultCats[0] || 'Général';

      if (!isOnline || (!preferAI && text.length < 180)) {
        const localDrafts = parseCatalogProductsLocally(text, defCat);
        if (localDrafts.length > 0 && !preferAI) {
          commitDraftProducts(localDrafts, 'Enregistrement rapide');
          return;
        }
      }

      if (!isOnline) {
        const localDrafts = parseCatalogProductsLocally(text, defCat);
        commitDraftProducts(localDrafts, 'Enregistrement local');
        return;
      }

      setIsQuickParsing(true);
      try {
        const aiDrafts = await parseCatalogProductsWithAI(text, defCat);
        if (aiDrafts.length > 0) {
          commitDraftProducts(aiDrafts, 'Enregistrement rapide IA');
        } else {
          const fallback = parseCatalogProductsLocally(text, defCat);
          commitDraftProducts(fallback, 'Enregistrement rapide');
        }
      } catch {
        const fallback = parseCatalogProductsLocally(text, defCat);
        commitDraftProducts(fallback, 'Enregistrement local');
      } finally {
        setIsQuickParsing(false);
      }
    },
    [commitDraftProducts, defaultCats, isOnline]
  );

  const {
    isListening: isQuickListening,
    isRecordingAudio: isQuickRecording,
    isProcessingAudio: isQuickAudioProcessing,
    toggleSpeechDictation: toggleQuickDictation,
    toggleAudioRecording: toggleQuickAudio,
  } = useVoiceInput({
    isOnline,
    continuous: true,
    onInterimText: (t) => setQuickInput(t),
    onFinalTranscript: (t) => {
      void handleQuickTextSubmit(t, false);
    },
    onRecordedAudio: async (audioBase64, mimeType) => {
      const defCat = defaultCats[0] || 'Général';
      const { transcript, products: drafts } =
        await parseAudioCatalogProductsWithAI(audioBase64, mimeType, defCat);
      if (transcript) setQuickInput(transcript);
      commitDraftProducts(drafts, 'Audio IA');
    },
    onError: (msg) => setQuickError(msg),
  });

  const loadForEdit = (p: Product) => {
    setEditingId(p.id);
    setName(p.name);
    setBarcode(p.barcode);
    const inDefaults = defaultCats.includes(p.category);
    setUseManualCategory(!inDefaults);
    if (inDefaults) setCategory(p.category);
    else setManualCategory(p.category);
    setIconKey(p.iconKey);
    setPhotoDataUrl(p.photoDataUrl);
    setInitialStock(p.initialStock);
    setStock(p.stock);
    setMinStock(p.minStock);
    setCostPrice(p.costPrice);
    setUnitPrice(p.unitPrice);

    const unitInDefaults = DEFAULT_PRODUCT_UNITS.includes(p.unit);
    setUseManualUnit(!unitInDefaults);
    if (unitInDefaults) setUnit(p.unit);
    else setManualUnit(p.unit);

    setUnitVariants(p.unitVariants ? [...p.unitVariants] : []);
    setAliasesText(p.aliases.join(', '));
    window.setTimeout(() => {
      formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 50);
  };

  useEffect(() => {
    if (initialEditProductId) {
      const target = products.find((p) => p.id === initialEditProductId);
      if (target) {
        loadForEdit(target);
      }
      onClearInitialEdit?.();
    }
  }, [initialEditProductId, products, onClearInitialEdit]);

  const stopPhotoCamera = useCallback(() => {
    cameraOpenRef.current = false;
    safeStopMediaStream(streamRef.current);
    streamRef.current = null;
    if (videoRef.current) {
      try {
        videoRef.current.srcObject = null;
      } catch {
        // Ignore
      }
    }
    setCameraCaptureOpen(false);
  }, []);

  useEffect(() => {
    return () => {
      cameraOpenRef.current = false;
      safeStopMediaStream(streamRef.current);
      streamRef.current = null;
    };
  }, []);

  const openPhotoCamera = async () => {
    safeStopMediaStream(streamRef.current);
    streamRef.current = null;
    cameraOpenRef.current = true;
    setCameraError(null);
    setCameraCaptureOpen(true);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
      });
      if (!cameraOpenRef.current) {
        safeStopMediaStream(stream);
        return;
      }
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
    } catch {
      if (cameraOpenRef.current) {
        setCameraError(
          'Caméra indisponible. Utilisez « Choisir fichier » depuis votre appareil.'
        );
      }
    }
  };

  const snapPhotoFromCamera = () => {
    if (!videoRef.current || videoRef.current.readyState < 2) return;
    const dataUrl = captureVideoFrameToDataUrl(videoRef.current, 360, 0.8);
    if (dataUrl) {
      setPhotoDataUrl(dataUrl);
      stopPhotoCamera();
    }
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressed = await compressImageFileToDataUrl(file, 360, 0.8);
      setPhotoDataUrl(compressed);
    } catch {
      // Ignore invalid file
    }
  };

  const resetForm = () => {
    setEditingId(null);
    setName('');
    setBarcode('');
    setCategory(defaultCats[0] || 'Général');
    setUseManualCategory(false);
    setManualCategory('');
    setIconKey('package');
    setPhotoDataUrl(undefined);
    setInitialStock(20);
    setStock(20);
    setMinStock(5);
    setCostPrice(0);
    setUnitPrice(0);
    setUnit('pièce');
    setUseManualUnit(false);
    setManualUnit('');
    setUnitVariants([]);
    setAliasesText('');
  };

  const handleAddVariant = () => {
    const vUnit = (
      useManualVariantUnit ? variantManualUnit.trim() : variantUnitInput.trim()
    ).toLowerCase();
    if (!vUnit || variantPrice <= 0) return;

    const nextVariant: ProductUnitVariant = {
      id: `var-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      unit: vUnit,
      price: Math.max(0, Number(variantPrice) || 0),
      costPrice: Math.max(0, Number(variantCostPrice) || 0),
      stockFactor: Math.max(1, Number(variantStockFactor) || 1),
    };
    setUnitVariants((prev) => [
      ...prev.filter((v) => v.unit.toLowerCase() !== vUnit),
      nextVariant,
    ]);
    setVariantPrice(0);
    setVariantCostPrice(0);
    setVariantStockFactor(1);
    setVariantManualUnit('');
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;

    const finalCat =
      (useManualCategory ? manualCategory.trim() : category.trim()) || 'Général';
    const finalUnit =
      (useManualUnit ? manualUnit.trim() : unit.trim()) || 'pièce';
    const aliases = aliasesText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    const payload = {
      name: name.trim(),
      barcode: barcode.trim() || String(Date.now()).slice(-13),
      category: finalCat,
      iconKey,
      photoDataUrl,
      initialStock: Math.max(0, Number(initialStock) || 0),
      stock: Math.max(0, Number(stock) || 0),
      minStock: Math.max(0, Number(minStock) || 0),
      costPrice: Math.max(0, Number(costPrice) || 0),
      unitPrice: Math.max(0, Number(unitPrice) || 0),
      unit: finalUnit,
      unitVariants,
      aliases: aliases.length > 0 ? aliases : [name.trim().toLowerCase()],
    };

    if (editingId) {
      onUpdateProduct(editingId, payload);
      setSavedBanner(`Produit « ${payload.name} » entièrement mis à jour.`);
    } else {
      onAddProduct(payload);
      setSavedBanner(`Produit « ${payload.name} » enregistré avec succès.`);
    }

    resetForm();
    setTimeout(() => setSavedBanner(null), 3500);
  };

  const marginValue = unitPrice - costPrice;
  const marginPct = calculateMarginPercent(costPrice, unitPrice);

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
      {/* Left: Rapid Voice/Text Batch Add + Full Product Registration/Edit Form */}
      <div className="xl:col-span-6 space-y-5">
        <section className="rounded-2xl border border-emerald-200 bg-white p-5 space-y-3.5">
          <div>
            <h2 className="font-display text-lg font-bold text-slate-900">
              Enregistrement rapide (Vocal ou Écrit · Sans photo immédiate)
            </h2>
            <p className="text-xs text-slate-500">
              Dictez ou écrivez vite un ou plusieurs produits. Vous pourrez ajouter leurs photos et modifier chaque détail ensuite.
            </p>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void handleQuickTextSubmit(quickInput, false);
            }}
            className="space-y-2.5"
          >
            <textarea
              rows={2}
              value={quickInput}
              onChange={(e) => setQuickInput(e.target.value)}
              placeholder="Ex : Jumbo Crevette 200 FC pièce stock 50, Jumbo 2000 FC paquet stock 20, Sardine 1500 FC boîte"
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:bg-white focus:outline-none"
            />
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={toggleQuickDictation}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-bold transition-colors whitespace-nowrap cursor-pointer ${
                  isQuickListening
                    ? 'bg-red-600 text-white hover:bg-red-700'
                    : 'bg-emerald-700 text-white hover:bg-emerald-800'
                }`}
              >
                {isQuickListening ? (
                  <>
                    <MicOff className="h-3.5 w-3.5" />
                    <span>Arrêter dictée</span>
                  </>
                ) : (
                  <>
                    <Mic className="h-3.5 w-3.5" />
                    <span>Dicter vite</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={toggleQuickAudio}
                disabled={isQuickAudioProcessing}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold whitespace-nowrap cursor-pointer ${
                  isQuickRecording
                    ? 'border-red-300 bg-red-600 text-white'
                    : 'border-slate-300 bg-slate-50 text-slate-800 hover:bg-slate-100'
                }`}
              >
                <Radio className="h-3.5 w-3.5" />
                <span>
                  {isQuickAudioProcessing
                    ? 'Transcription...'
                    : isQuickRecording
                      ? 'Valider audio'
                      : 'Audio micro'}
                </span>
              </button>

              <button
                type="submit"
                disabled={!quickInput.trim() || isQuickParsing || isQuickAudioProcessing}
                className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-bold text-white hover:bg-slate-800 disabled:opacity-40 whitespace-nowrap cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>{isQuickParsing ? 'Ajout...' : 'Ajouter au catalogue'}</span>
              </button>

              {isOnline && quickInput.trim() && (
                <button
                  type="button"
                  disabled={isQuickParsing}
                  onClick={() => void handleQuickTextSubmit(quickInput, true)}
                  className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 disabled:opacity-40 whitespace-nowrap cursor-pointer"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>IA</span>
                </button>
              )}
            </div>
          </form>

          {quickError && (
            <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-800">
              {quickError}
            </p>
          )}
        </section>

        <form
          ref={formRef}
          onSubmit={handleSubmit}
          className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 space-y-5"
        >
        <div className="flex items-center justify-between border-b border-slate-200 pb-4">
          <div>
            <h2 className="font-display text-xl font-bold text-slate-900">
              {editingId ? 'Modifier un produit enregistré' : 'Enregistrer un nouveau produit'}
            </h2>
            <p className="text-xs text-slate-500">
              Photo reconnaissable, unité par défaut ou manuelle et tarifs par conditionnement
            </p>
          </div>
          {editingId && (
            <button
              type="button"
              onClick={resetForm}
              className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-bold text-red-700 hover:bg-red-600 hover:text-white transition-colors cursor-pointer"
            >
              <span>Annuler modification</span>
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        {savedBanner && (
          <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-semibold text-emerald-900">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{savedBanner}</span>
          </div>
        )}

        {/* Photo Capture Section */}
        <div className="space-y-2.5">
          <label className="block text-xs font-semibold text-slate-700">
            Photo du produit (reconnaissable au scannage)
          </label>
          <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4 rounded-xl border border-slate-200 bg-slate-50 p-3.5">
            <div className="relative h-24 w-32 overflow-hidden rounded-lg border border-slate-200 bg-white flex items-center justify-center shrink-0">
              {photoDataUrl ? (
                <>
                  <img
                    src={photoDataUrl}
                    alt="Aperçu produit"
                    className="h-full w-full object-cover"
                  />
                  <button
                    type="button"
                    onClick={() => setPhotoDataUrl(undefined)}
                    className="absolute right-1 top-1 rounded-full bg-slate-900/75 p-1 text-white hover:bg-slate-900 cursor-pointer"
                    aria-label="Retirer la photo"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </>
              ) : (
                <Camera className="h-7 w-7 text-slate-300" />
              )}
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={openPhotoCamera}
                className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 cursor-pointer"
              >
                <Camera className="h-4 w-4" />
                <span>Prendre photo</span>
              </button>

              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={handlePhotoUpload}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-100 cursor-pointer"
              >
                <ImagePlus className="h-4 w-4" />
                <span>Choisir fichier</span>
              </button>
            </div>
          </div>

          {cameraCaptureOpen && (
            <div className="rounded-xl border border-slate-200 bg-slate-900 p-3 space-y-3">
              <div className="flex items-center justify-between text-xs text-slate-300">
                <span className="font-semibold">Caméra photo produit</span>
                <button
                  type="button"
                  onClick={stopPhotoCamera}
                  className="inline-flex items-center gap-1 rounded-md bg-slate-800 px-2 py-1 text-xs font-bold text-white hover:bg-red-600 cursor-pointer"
                >
                  <span>Fermer</span>
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
              {cameraError ? (
                <p className="text-xs text-amber-300 text-center py-4">{cameraError}</p>
              ) : (
                <video
                  ref={videoRef}
                  className="aspect-video w-full rounded-lg object-cover"
                  muted
                  playsInline
                />
              )}
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={stopPhotoCamera}
                  className="inline-flex items-center gap-1 rounded-lg bg-slate-700 px-3 py-2 text-xs font-semibold text-white hover:bg-red-600 cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                  <span>Fermer</span>
                </button>
                {!cameraError && (
                  <button
                    type="button"
                    onClick={snapPhotoFromCamera}
                    className="rounded-lg bg-emerald-600 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-700 cursor-pointer"
                  >
                    Capturer la photo
                  </button>
                )}
              </div>
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Nom complet du produit *
            </label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ex : Sardine, Riz parfumé, Lait concentré, Curcuma..."
              className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm focus:border-emerald-600 focus:bg-white focus:outline-none"
            />
          </div>

          {/* Category (Sector Default or Manual Input) */}
          <div className="sm:col-span-2 space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-xs font-semibold text-slate-700">
                Catégorie ({sector.label})
              </label>
              <button
                type="button"
                onClick={() => setUseManualCategory((v) => !v)}
                className="text-xs font-semibold text-emerald-700 hover:underline cursor-pointer"
              >
                {useManualCategory
                  ? 'Choisir dans la liste par défaut'
                  : 'Saisir manuellement'}
              </button>
            </div>
            {useManualCategory ? (
              <input
                type="text"
                required
                value={manualCategory}
                onChange={(e) => setManualCategory(e.target.value)}
                placeholder="Saisir le nom de votre catégorie"
                className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm focus:border-emerald-600 focus:bg-white focus:outline-none"
              />
            ) : (
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm focus:border-emerald-600 focus:bg-white focus:outline-none"
              >
                {defaultCats.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            )}
          </div>

          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Code-barres ou Code QR
            </label>
            <div className="flex flex-wrap gap-2">
              <input
                type="text"
                value={barcode}
                onChange={(e) => setBarcode(e.target.value)}
                placeholder="Scanner ou laisser vide pour générer"
                className="flex-1 min-w-[180px] rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm font-mono focus:border-emerald-600 focus:bg-white focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setScanOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-xs font-semibold text-slate-800 hover:bg-slate-50 cursor-pointer"
              >
                <ScanBarcode className="h-4 w-4" />
                <span>Scanner</span>
              </button>
              <button
                type="button"
                onClick={() => setBarcode(String(Date.now()).slice(-13))}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-xs font-semibold text-slate-800 hover:bg-slate-50 cursor-pointer"
              >
                <Wand2 className="h-4 w-4" />
                <span>Générer</span>
              </button>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Coût d’achat principal ({settings.currency})
            </label>
            <input
              type="number"
              min={0}
              step="any"
              required
              value={costPrice}
              onChange={(e) => setCostPrice(Number(e.target.value))}
              className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm font-mono focus:border-emerald-600 focus:bg-white focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Prix de vente principal ({settings.currency}) *
            </label>
            <input
              type="number"
              min={0}
              step="any"
              required
              value={unitPrice}
              onChange={(e) => setUnitPrice(Number(e.target.value))}
              className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm font-mono focus:border-emerald-600 focus:bg-white focus:outline-none"
            />
          </div>

          <div className="sm:col-span-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 flex items-center justify-between text-xs">
            <span className="font-medium text-emerald-900">
              Marge bénéficiaire unitaire :
            </span>
            <span className="font-mono font-bold text-emerald-800 tabular-nums">
              +{formatMoney(marginValue, settings.currency)} ({marginPct}%)
            </span>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Stock initial
            </label>
            <input
              type="number"
              min={0}
              step="any"
              value={initialStock}
              onChange={(e) => {
                const v = Number(e.target.value);
                setInitialStock(v);
                if (!editingId) setStock(v);
              }}
              className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm font-mono focus:border-emerald-600 focus:bg-white focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Stock actuel
            </label>
            <input
              type="number"
              min={0}
              step="any"
              value={stock}
              onChange={(e) => setStock(Number(e.target.value))}
              className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm font-mono focus:border-emerald-600 focus:bg-white focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Seuil d’alerte critique
            </label>
            <input
              type="number"
              min={0}
              step="any"
              value={minStock}
              onChange={(e) => setMinStock(Number(e.target.value))}
              className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm font-mono focus:border-emerald-600 focus:bg-white focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Icône de secours
            </label>
            <select
              value={iconKey}
              onChange={(e) => setIconKey(e.target.value as ProductIconKey)}
              className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5 text-xs focus:border-emerald-600 focus:bg-white focus:outline-none"
            >
              {ICON_OPTIONS.map((o) => (
                <option key={o.key} value={o.key}>
                  {o.label}
                </option>
              ))}
            </select>
          </div>

          {/* Primary Packaging Unit: Default or Manual */}
          <div className="sm:col-span-2 space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-xs font-semibold text-slate-700">
                Unité / Conditionnement de base
              </label>
              <button
                type="button"
                onClick={() => setUseManualUnit((v) => !v)}
                className="text-xs font-semibold text-emerald-700 hover:underline cursor-pointer"
              >
                {useManualUnit ? 'Liste par défaut' : 'Écrire manuellement'}
              </button>
            </div>
            {useManualUnit ? (
              <input
                type="text"
                required
                value={manualUnit}
                onChange={(e) => setManualUnit(e.target.value)}
                placeholder="Ex : tas, bouteille, carton, sac, kilo..."
                className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm focus:border-emerald-600 focus:bg-white focus:outline-none"
              />
            ) : (
              <select
                value={unit}
                onChange={(e) => setUnit(e.target.value)}
                className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm focus:border-emerald-600 focus:bg-white focus:outline-none"
              >
                {DEFAULT_PRODUCT_UNITS.map((u) => (
                  <option key={u} value={u}>
                    {u}
                  </option>
                ))}
              </select>
            )}
          </div>

          {/* Multi-Packaging Pricing Variants for Voice Invoicing */}
          <div className="sm:col-span-2 rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3">
            <div className="flex items-center gap-2">
              <Layers className="h-4 w-4 text-emerald-700" />
              <div>
                <p className="text-xs font-bold text-slate-900">
                  Tarifs par conditionnement (Optionnel · Facture vocale précise)
                </p>
                <p className="text-[11px] text-slate-500">
                  Ex : Si stock en « boîte » ou « pièce », ajoutez « carton », « paquet », « sac », « kilo » avec son prix dédié.
                </p>
              </div>
            </div>

            {unitVariants.length > 0 && (
              <div className="space-y-1.5">
                {unitVariants.map((v) => (
                  <div
                    key={v.id}
                    className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs"
                  >
                    <span className="font-semibold text-slate-900">
                      1 {v.unit} ({v.stockFactor} × unité base)
                    </span>
                    <div className="flex items-center gap-3">
                      <span className="font-mono font-bold text-emerald-700 tabular-nums">
                        {formatMoney(v.price, settings.currency)}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setUnitVariants((prev) =>
                            prev.filter((item) => item.id !== v.id)
                          )
                        }
                        className="text-slate-400 hover:text-red-600 cursor-pointer"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 items-end">
              <div>
                <div className="flex items-center justify-between mb-1">
                  <span className="text-[11px] font-semibold text-slate-600">
                    Unité
                  </span>
                  <button
                    type="button"
                    onClick={() => setUseManualVariantUnit((v) => !v)}
                    className="text-[10px] font-semibold text-emerald-700 hover:underline cursor-pointer"
                  >
                    {useManualVariantUnit ? 'Défaut' : 'Manuel'}
                  </button>
                </div>
                {useManualVariantUnit ? (
                  <input
                    type="text"
                    value={variantManualUnit}
                    onChange={(e) => setVariantManualUnit(e.target.value)}
                    placeholder="carton..."
                    className="w-full rounded-md border border-slate-200 bg-white px-2.5 py-2 text-xs"
                  />
                ) : (
                  <select
                    value={variantUnitInput}
                    onChange={(e) => setVariantUnitInput(e.target.value)}
                    className="w-full rounded-md border border-slate-200 bg-white px-2 py-2 text-xs"
                  >
                    {DEFAULT_PRODUCT_UNITS.map((u) => (
                      <option key={u} value={u}>
                        {u}
                      </option>
                    ))}
                  </select>
                )}
              </div>

              <div>
                <span className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Prix ({settings.currency})
                </span>
                <input
                  type="number"
                  min={0}
                  step="any"
                  value={variantPrice || ''}
                  onChange={(e) => setVariantPrice(Number(e.target.value))}
                  placeholder="Prix"
                  className="w-full rounded-md border border-slate-200 bg-white px-2.5 py-2 text-xs font-mono"
                />
              </div>

              <div>
                <span className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Coût achat
                </span>
                <input
                  type="number"
                  min={0}
                  step="any"
                  value={variantCostPrice || ''}
                  onChange={(e) => setVariantCostPrice(Number(e.target.value))}
                  placeholder="Coût"
                  className="w-full rounded-md border border-slate-200 bg-white px-2.5 py-2 text-xs font-mono"
                />
              </div>

              <div>
                <span className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Déduit stock
                </span>
                <div className="flex gap-1.5">
                  <input
                    type="number"
                    min={1}
                    value={variantStockFactor}
                    onChange={(e) => setVariantStockFactor(Number(e.target.value))}
                    title="Nombre d'unités de base déduites"
                    className="w-14 rounded-md border border-slate-200 bg-white px-2 py-2 text-xs font-mono"
                  />
                  <button
                    type="button"
                    onClick={handleAddVariant}
                    className="flex-1 rounded-md bg-slate-900 px-2.5 py-2 text-xs font-semibold text-white hover:bg-emerald-700 cursor-pointer"
                  >
                    +
                  </button>
                </div>
              </div>
            </div>
          </div>

          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Mots-clés vocaux (séparés par des virgules)
            </label>
            <input
              type="text"
              value={aliasesText}
              onChange={(e) => setAliasesText(e.target.value)}
              placeholder="Ex : sardine, sardines, boite sardine, poisson"
              className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm focus:border-emerald-600 focus:bg-white focus:outline-none"
            />
          </div>
        </div>

        <button
          type="submit"
          className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-700 py-3.5 px-5 text-sm font-bold text-white hover:bg-emerald-800 cursor-pointer"
        >
          <Plus className="h-4 w-4" />
          <span>{editingId ? 'Enregistrer les modifications' : 'Enregistrer le produit'}</span>
        </button>
      </form>
      </div>

      {/* Right: Registered Products List */}
      <section className="xl:col-span-6 rounded-2xl border border-slate-200 bg-white overflow-hidden">
        <div className="border-b border-slate-200 px-5 py-4 flex items-center justify-between">
          <h3 className="text-base font-bold text-slate-900">
            Catalogue enregistré ({products.length})
          </h3>
          <span className="text-xs text-slate-500">
            Cliquez sur le crayon pour tout modifier
          </span>
        </div>

        {products.length === 0 ? (
          <div className="p-10 text-center">
            <Package className="mx-auto h-10 w-10 text-slate-300" />
            <p className="mt-2 text-sm font-semibold text-slate-900">
              Aucun produit enregistré
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Remplissez le formulaire à gauche avec la photo et le prix de votre premier article.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100 max-h-[760px] overflow-y-auto">
            {products.map((p) => (
              <div
                key={p.id}
                className={`flex items-center justify-between gap-3 p-4 hover:bg-slate-50/70 ${
                  editingId === p.id ? 'bg-emerald-50/60' : ''
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <ProductIconBadge
                    iconKey={p.iconKey}
                    photoDataUrl={p.photoDataUrl}
                    alt={p.name}
                    size="md"
                  />
                  <div className="min-w-0">
                    <p className="truncate text-sm font-bold text-slate-900">{p.name}</p>
                    <p className="text-xs text-slate-500 truncate">
                      {p.category} · {p.unit} · <span className="font-mono">{p.barcode}</span>
                    </p>
                    <div className="mt-1 flex flex-wrap items-center gap-3 text-xs font-mono tabular-nums">
                      <span className="font-bold text-emerald-700">
                        {formatMoney(p.unitPrice, settings.currency)} / {p.unit}
                      </span>
                      <span className="text-slate-500">Stock : {p.stock}</span>
                      {(p.unitVariants?.length || 0) > 0 && (
                        <span className="text-slate-600">
                          +{p.unitVariants!.length} tarif(s) conditionnement
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                  {!p.photoDataUrl && (
                    <button
                      type="button"
                      onClick={() => loadForEdit(p)}
                      className="inline-flex items-center gap-1 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-xs font-semibold text-amber-900 hover:bg-amber-100 cursor-pointer"
                      title="Ajouter une photo à ce produit"
                    >
                      <Camera className="h-3.5 w-3.5" />
                      <span className="hidden sm:inline">Ajouter photo</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() =>
                      onRestockProduct(p.id, 10, 'Réapprovisionnement rapide (+10)')
                    }
                    className="rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 font-mono text-xs font-semibold text-emerald-800 hover:bg-emerald-100 cursor-pointer"
                  >
                    +10
                  </button>
                  <button
                    type="button"
                    onClick={() => loadForEdit(p)}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
                    aria-label="Modifier"
                  >
                    <Edit3 className="h-3.5 w-3.5" />
                    <span className="hidden sm:inline">Modifier</span>
                  </button>
                  {confirmDeleteId === p.id ? (
                    <button
                      type="button"
                      onClick={() => {
                        onDeleteProduct(p.id);
                        setConfirmDeleteId(null);
                      }}
                      className="rounded-lg bg-red-600 px-2.5 py-1.5 text-xs font-semibold text-white cursor-pointer"
                    >
                      Supprimer
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(p.id)}
                      className="rounded-lg border border-slate-200 bg-white p-2 text-slate-400 hover:text-red-600 cursor-pointer"
                      aria-label="Supprimer"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      <BarcodeScannerModal
        isOpen={scanOpen}
        onClose={() => setScanOpen(false)}
        products={products}
        currency={settings.currency}
        title="Scanner le code du produit"
        captureOnly
        onBarcodeDetected={(code) => {
          setBarcode(code);
          return { matched: null };
        }}
      />
    </div>
  );
};
