import { BrowserMultiFormatReader, IScannerControls } from '@zxing/browser';
import { BarcodeFormat, DecodeHintType } from '@zxing/library';
import {
  ArrowLeft,
  Camera,
  Check,
  Copy,
  ExternalLink,
  ImagePlus,
  Pause,
  Play,
  QrCode,
  Receipt,
  RefreshCw,
  ShoppingCart,
  Sparkles,
  X,
} from 'lucide-react';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ProductIconBadge } from '../components/ProductIcon';
import { useOnlineStatus } from '../hooks/usePWAInstall';
import type { CompanySettings, Product, Sale } from '../types';
import {
  pickPreferredVideoDevice,
  safeStopScanner,
} from '../utils/cameraUtils';
import {
  captureVideoFrameToDataUrl,
  compressImageFileToDataUrl,
} from '../utils/imageUtils';
import { formatMoney } from '../utils/invoiceUtils';
import { extractPairFromQrText } from './CollaboratorPairingView';

interface QRScannerViewProps {
  products: Product[];
  sales: Sale[];
  settings: CompanySettings;
  onAddProductToInvoice: (product: Product) => void;
  onOpenInvoice: (sale: Sale) => void;
  onPairCollaboratorQr?: (pair: string, shop: string) => void;
  onBack?: () => void;
}

const ALL_SUPPORTED_FORMATS = [
  BarcodeFormat.QR_CODE,
  BarcodeFormat.EAN_13,
  BarcodeFormat.EAN_8,
  BarcodeFormat.UPC_A,
  BarcodeFormat.UPC_E,
  BarcodeFormat.CODE_128,
  BarcodeFormat.CODE_39,
];

export const QRScannerView: React.FC<QRScannerViewProps> = ({
  products,
  sales,
  settings,
  onAddProductToInvoice,
  onOpenInvoice,
  onPairCollaboratorQr,
  onBack,
}) => {
  const isOnline = useOnlineStatus();
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const controlsRef = useRef<IScannerControls | null>(null);
  const activeDeviceIdRef = useRef('');
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const recognizingRef = useRef(false);
  const lastAutoImgRef = useRef<{ id: string; at: number }>({ id: '', at: 0 });

  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
  const [selectedDeviceId, setSelectedDeviceId] = useState('');
  const [cameraEnabled, setCameraEnabled] = useState(true);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [manualQr, setManualQr] = useState('');
  const [decodedText, setDecodedText] = useState<string | null>(null);
  const [photoMatchedProduct, setPhotoMatchedProduct] = useState<{
    product: Product;
    reason?: string;
  } | null>(null);
  const [recognizingPhoto, setRecognizingPhoto] = useState(false);
  const [autoScanImage, setAutoScanImage] = useState(true);
  const [photoFeedback, setPhotoFeedback] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const stopCameraStream = useCallback(() => {
    safeStopScanner(controlsRef.current, videoRef.current);
    controlsRef.current = null;
  }, []);

  useEffect(() => {
    if (!cameraEnabled) {
      stopCameraStream();
      return;
    }

    let cancelled = false;
    setCameraError(null);

    const startCamera = async () => {
      try {
        if (!navigator.mediaDevices?.getUserMedia) {
          if (!cancelled) {
            setCameraError(
              'Caméra non supportée sur ce navigateur. Importez une photo ou saisissez un code ci-dessous.'
            );
          }
          return;
        }
        const videoDevices = await BrowserMultiFormatReader.listVideoInputDevices();
        if (cancelled) return;
        setDevices(videoDevices);
        if (videoDevices.length === 0 || !videoRef.current) {
          setCameraError(
            'Aucune caméra détectée. Importez une photo (QR, code-barres ou article) ou touchez un produit ci-dessous.'
          );
          return;
        }

        const devId = pickPreferredVideoDevice(videoDevices, selectedDeviceId);
        activeDeviceIdRef.current = devId;

        const hints = new Map();
        hints.set(DecodeHintType.POSSIBLE_FORMATS, ALL_SUPPORTED_FORMATS);
        const reader = new BrowserMultiFormatReader(hints);
        if (cancelled || !videoRef.current) return;

        const controls = await reader.decodeFromVideoDevice(
          devId,
          videoRef.current,
          (result) => {
            if (result && !cancelled) {
              setPhotoMatchedProduct(null);
              setPhotoFeedback(null);
              setDecodedText(result.getText());
            }
          }
        );

        if (cancelled) {
          safeStopScanner(controls, videoRef.current);
          return;
        }
        controlsRef.current = controls;
      } catch {
        if (!cancelled) {
          setCameraError(
            'Caméra indisponible ou permission refusée. Importez une photo (QR / produit) ou utilisez la sélection visuelle ci-dessous.'
          );
        }
      }
    };

    void startCamera();
    return () => {
      cancelled = true;
      stopCameraStream();
    };
  }, [selectedDeviceId, cameraEnabled, stopCameraStream]);

  const recognizeProductPhoto = useCallback(
    async (captureDataUrl: string, silentAuto = false) => {
      if (recognizingRef.current) return;
      if (products.length === 0) {
        if (!silentAuto) {
          setPhotoFeedback(
            'Aucun produit enregistré pour comparer la photo. Enregistrez d’abord un article avec sa photo.'
          );
        }
        return;
      }
      if (!isOnline) {
        if (!silentAuto) {
          setPhotoFeedback(
            'Mode hors ligne : sélectionnez directement la photo de votre produit dans la grille ci-dessous.'
          );
        }
        return;
      }

      recognizingRef.current = true;
      if (!silentAuto) {
        setRecognizingPhoto(true);
        setPhotoFeedback(null);
      }
      try {
        const response = await fetch('/api/recognize-product', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            captureDataUrl,
            products: products.map((p) => ({
              id: p.id,
              name: p.name,
              category: p.category,
              unit: p.unit,
              aliases: p.aliases,
              photoDataUrl: p.photoDataUrl,
            })),
          }),
        });
        const data = (await response.json()) as {
          matchedProductId?: string;
          confidence?: number;
          reason?: string;
          error?: string;
        };
        if (!response.ok) {
          throw new Error(data.error || 'Reconnaissance photo impossible.');
        }

        const found = data.matchedProductId
          ? products.find((p) => p.id === data.matchedProductId)
          : undefined;
        const minConf = silentAuto ? 0.58 : 0.4;
        if (found && (data.confidence ?? 0) >= minConf) {
          const now = Date.now();
          if (
            !silentAuto ||
            lastAutoImgRef.current.id !== found.id ||
            now - lastAutoImgRef.current.at > 3500
          ) {
            lastAutoImgRef.current = { id: found.id, at: now };
            setDecodedText(null);
            setPhotoFeedback(null);
            setPhotoMatchedProduct({ product: found, reason: data.reason });
          }
        } else if (!silentAuto) {
          setPhotoFeedback(
            data.reason ||
              'Produit non identifié avec certitude sur cette photo. Essayez un angle plus net ou choisissez-le dans la liste.'
          );
        }
      } catch (err) {
        if (!silentAuto) {
          setPhotoFeedback(
            err instanceof Error
              ? err.message
              : 'Erreur lors de la reconnaissance photo.'
          );
        }
      } finally {
        recognizingRef.current = false;
        if (!silentAuto) setRecognizingPhoto(false);
      }
    },
    [isOnline, products]
  );

  useEffect(() => {
    if (
      !cameraEnabled ||
      cameraError ||
      !autoScanImage ||
      !isOnline ||
      products.length === 0
    ) {
      return;
    }
    const timer = window.setInterval(() => {
      if (
        recognizingRef.current ||
        !videoRef.current ||
        videoRef.current.readyState < 2
      ) {
        return;
      }
      const frame = captureVideoFrameToDataUrl(videoRef.current, 420, 0.72);
      if (frame) {
        void recognizeProductPhoto(frame, true);
      }
    }, 2600);
    return () => window.clearInterval(timer);
  }, [autoScanImage, cameraEnabled, cameraError, isOnline, products.length, recognizeProductPhoto]);

  const handleCaptureCameraPhoto = () => {
    if (!videoRef.current) return;
    const dataUrl = captureVideoFrameToDataUrl(videoRef.current);
    if (!dataUrl) {
      setPhotoFeedback('Impossible de capturer l’image de la caméra.');
      return;
    }
    recognizeProductPhoto(dataUrl);
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setPhotoFeedback(null);
    const url = URL.createObjectURL(file);
    try {
      const hints = new Map();
      hints.set(DecodeHintType.POSSIBLE_FORMATS, ALL_SUPPORTED_FORMATS);
      const reader = new BrowserMultiFormatReader(hints);
      const res = await reader.decodeFromImageUrl(url);
      setPhotoMatchedProduct(null);
      setDecodedText(res.getText());
    } catch {
      // No QR or barcode in image — fallback automatically to photo product recognition!
      try {
        const compressed = await compressImageFileToDataUrl(file, 420, 0.8);
        await recognizeProductPhoto(compressed);
      } catch {
        setPhotoFeedback(
          'Aucun QR code détecté et fichier image illisible pour reconnaissance photo.'
        );
      }
    } finally {
      URL.revokeObjectURL(url);
      e.target.value = '';
    }
  };

  const matchedProductByCode = decodedText
    ? products.find(
        (p) =>
          p.barcode === decodedText.trim() ||
          p.name.toLowerCase() === decodedText.trim().toLowerCase()
      )
    : undefined;

  const activeProduct = photoMatchedProduct?.product || matchedProductByCode;

  const matchedSale = decodedText
    ? sales.find(
        (s) =>
          s.invoiceNumber.toLowerCase() === decodedText.trim().toLowerCase() ||
          s.id === decodedText.trim()
      )
    : undefined;

  const isUrl = decodedText ? /^https?:\/\//i.test(decodedText.trim()) : false;
  const pairingQrData = decodedText
    ? extractPairFromQrText(decodedText)
    : null;

  const handleCopy = async () => {
    if (!decodedText) return;
    try {
      await navigator.clipboard.writeText(decodedText);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Ignore clipboard restrictions
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Left: Live QR + Barcode + Photo Camera */}
      <div className="lg:col-span-7 space-y-5">
        <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-xl font-bold text-slate-900">
                Scannage QR, Code-barres & Photo Produit
              </h2>
              <p className="text-xs text-slate-500">
                Placez un QR code, un code-barres ou directement l’objet devant la caméra : détection automatique
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {onBack && (
                <button
                  type="button"
                  onClick={() => {
                    stopCameraStream();
                    onBack();
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-bold text-red-700 hover:bg-red-600 hover:text-white transition-colors cursor-pointer"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  <span>Retour</span>
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setCameraError(null);
                  setCameraEnabled((v) => !v);
                }}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold cursor-pointer ${
                  cameraEnabled && !cameraError
                    ? 'border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100'
                    : 'border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                }`}
              >
                {cameraEnabled && !cameraError ? (
                  <>
                    <Pause className="h-3.5 w-3.5" />
                    <span>Arrêter caméra</span>
                  </>
                ) : (
                  <>
                    <Play className="h-3.5 w-3.5" />
                    <span>Activer caméra</span>
                  </>
                )}
              </button>
              {cameraEnabled && !cameraError && isOnline && (
                <button
                  type="button"
                  onClick={() => setAutoScanImage((v) => !v)}
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold cursor-pointer ${
                    autoScanImage
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  {autoScanImage ? (
                    <>
                      <Pause className="h-3.5 w-3.5" />
                      <span>Auto-image actif</span>
                    </>
                  ) : (
                    <>
                      <Play className="h-3.5 w-3.5" />
                      <span>Activer auto-image</span>
                    </>
                  )}
                </button>
              )}
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={handleImageUpload}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                <ImagePlus className="h-4 w-4" />
                <span>Importer QR ou Photo</span>
              </button>
            </div>
          </div>

          <div className="relative aspect-video w-full overflow-hidden rounded-xl border border-slate-200 bg-slate-900 flex items-center justify-center">
            {cameraEnabled && !cameraError ? (
              <>
                <video
                  ref={videoRef}
                  className="h-full w-full object-cover"
                  muted
                  playsInline
                />
                <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                  <div className="h-44 w-56 rounded-2xl border-2 border-emerald-400 bg-emerald-400/5" />
                </div>
                {autoScanImage && isOnline && (
                  <div className="pointer-events-none absolute left-3 bottom-3 rounded-lg bg-slate-950/75 px-3 py-1.5 text-[11px] font-semibold text-emerald-300">
                    Reconnaissance d’objet en direct active
                  </div>
                )}
              </>
            ) : (
              <div className="p-6 text-center text-slate-300 space-y-2">
                <Camera className="mx-auto h-10 w-10 text-slate-400" />
                <p className="text-sm font-medium text-white max-w-md">
                  {cameraError || 'Caméra arrêtée. Importez une photo ou réactivez la caméra.'}
                </p>
              </div>
            )}

            {onBack && (
              <button
                type="button"
                onClick={() => {
                  stopCameraStream();
                  onBack();
                }}
                className="absolute left-3 top-3 inline-flex items-center gap-1 rounded-lg bg-red-600/90 px-2.5 py-1.5 text-xs font-bold text-white hover:bg-red-700 cursor-pointer"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>Retour (X)</span>
              </button>
            )}

            {devices.length > 1 && cameraEnabled && !cameraError && (
              <button
                type="button"
                onClick={() => {
                  const currentId = selectedDeviceId || activeDeviceIdRef.current;
                  const idx = devices.findIndex((d) => d.deviceId === currentId);
                  const next = devices[(idx + 1) % devices.length];
                  if (next) setSelectedDeviceId(next.deviceId);
                }}
                className="absolute right-3 top-3 inline-flex items-center gap-1.5 rounded-lg bg-slate-900/80 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-900 cursor-pointer"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                <span>Changer caméra</span>
              </button>
            )}
          </div>

          <div className="flex flex-col sm:flex-row gap-2.5">
            {cameraEnabled && !cameraError && (
              <button
                type="button"
                disabled={recognizingPhoto}
                onClick={handleCaptureCameraPhoto}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-700 px-4 py-2.5 text-xs sm:text-sm font-bold text-white hover:bg-emerald-800 disabled:opacity-50 whitespace-nowrap cursor-pointer"
              >
                <Sparkles className="h-4 w-4" />
                <span>
                  {recognizingPhoto
                    ? 'Analyse photo...'
                    : 'Capturer maintenant'}
                </span>
              </button>
            )}

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (manualQr.trim()) {
                  setPhotoMatchedProduct(null);
                  setPhotoFeedback(null);
                  setDecodedText(manualQr.trim());
                  setManualQr('');
                }
              }}
              className="flex flex-1 gap-2"
            >
              <input
                type="text"
                value={manualQr}
                onChange={(e) => setManualQr(e.target.value)}
                placeholder="Code QR, code-barres ou N° facture..."
                className="flex-1 rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm font-mono focus:border-emerald-600 focus:bg-white focus:outline-none"
              />
              <button
                type="submit"
                className="rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-bold text-white hover:bg-slate-800 cursor-pointer"
              >
                Décoder
              </button>
            </form>
          </div>

          {photoFeedback && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs font-medium text-amber-900">
              {photoFeedback}
            </div>
          )}
        </section>

        {/* Offline visual product photo tap selector */}
        {products.length > 0 && (
          <section className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3">
            <h3 className="text-sm font-bold text-slate-900">
              Reconnaissance directe par photo produit ({products.length})
            </h3>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
              {products.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => {
                    setDecodedText(null);
                    setPhotoFeedback(null);
                    setPhotoMatchedProduct({
                      product: p,
                      reason: 'Sélection visuelle directe depuis votre catalogue photo.',
                    });
                  }}
                  className="flex items-center gap-2.5 rounded-xl border border-slate-200 bg-slate-50 p-2.5 text-left hover:border-emerald-500 hover:bg-emerald-50/50 cursor-pointer"
                >
                  <ProductIconBadge
                    iconKey={p.iconKey}
                    photoDataUrl={p.photoDataUrl}
                    alt={p.name}
                    size="sm"
                  />
                  <div className="min-w-0">
                    <p className="truncate text-xs font-bold text-slate-900">
                      {p.name}
                    </p>
                    <p className="font-mono text-[11px] text-emerald-700 tabular-nums">
                      {formatMoney(p.unitPrice, settings.currency)}
                    </p>
                  </div>
                </button>
              ))}
            </div>
          </section>
        )}
      </div>

      {/* Right: Decoded QR / Barcode / Photo Output & Actions */}
      <aside className="lg:col-span-5 rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 space-y-4">
        <div className="flex items-center gap-2 border-b border-slate-200 pb-4">
          <QrCode className="h-5 w-5 text-emerald-700" />
          <h3 className="text-base font-bold text-slate-900">
            Résultat QR, Code & Photo
          </h3>
        </div>

        {!decodedText && !activeProduct ? (
          <div className="py-10 text-center">
            <QrCode className="mx-auto h-10 w-10 text-slate-300" />
            <p className="mt-2 text-sm font-medium text-slate-700">
              En attente d’un QR code ou d’une photo produit
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Placez un QR/code-barres devant la caméra ou cliquez sur « Reconnaître par photo ».
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {decodedText && (
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                <p className="text-xs font-medium text-slate-500 mb-1">
                  Contenu décodé :
                </p>
                <p className="break-all font-mono text-sm font-semibold text-slate-900">
                  {decodedText}
                </p>
              </div>
            )}

            {activeProduct && (
              <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 space-y-3">
                <div className="flex items-start gap-3">
                  <ProductIconBadge
                    iconKey={activeProduct.iconKey}
                    photoDataUrl={activeProduct.photoDataUrl}
                    alt={activeProduct.name}
                  />
                  <div>
                    <p className="text-xs font-semibold text-emerald-800">
                      {photoMatchedProduct
                        ? 'Produit reconnu par photo'
                        : 'Produit reconnu par code'}
                    </p>
                    <p className="text-base font-bold text-slate-900 mt-0.5">
                      {activeProduct.name}
                    </p>
                    <p className="font-mono text-sm text-emerald-800 tabular-nums">
                      {formatMoney(activeProduct.unitPrice, settings.currency)} · Stock :{' '}
                      {activeProduct.stock} {activeProduct.unit}
                    </p>
                    {photoMatchedProduct?.reason && (
                      <p className="mt-1 text-xs text-emerald-900/80">
                        {photoMatchedProduct.reason}
                      </p>
                    )}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onAddProductToInvoice(activeProduct)}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-emerald-700 py-2.5 px-4 text-xs font-bold text-white hover:bg-emerald-800 cursor-pointer"
                >
                  <ShoppingCart className="h-4 w-4" />
                  <span>Facturer ce produit</span>
                </button>
              </div>
            )}

            {pairingQrData && onPairCollaboratorQr && (
              <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 space-y-2.5">
                <p className="text-xs font-bold text-emerald-900">
                  QR d’invitation téléphone collaborateur détecté
                </p>
                <button
                  type="button"
                  onClick={() =>
                    onPairCollaboratorQr(pairingQrData.pair, pairingQrData.shop)
                  }
                  className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-emerald-700 py-2.5 px-4 text-xs font-bold text-white hover:bg-emerald-800 cursor-pointer"
                >
                  <QrCode className="h-4 w-4" />
                  <span>Ouvrir &amp; Saisir code d’accès</span>
                </button>
              </div>
            )}

            {matchedSale && (
              <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 space-y-3">
                <div>
                  <p className="text-xs font-semibold text-emerald-800">
                    Facture trouvée
                  </p>
                  <p className="text-base font-bold text-slate-900 mt-0.5">
                    {matchedSale.invoiceNumber} · {matchedSale.customerName}
                  </p>
                  <p className="font-mono text-sm text-emerald-800 tabular-nums">
                    {formatMoney(matchedSale.totalAmount, settings.currency)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onOpenInvoice(matchedSale)}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-slate-900 py-2.5 px-4 text-xs font-bold text-white hover:bg-slate-800 cursor-pointer"
                >
                  <Receipt className="h-4 w-4" />
                  <span>Ouvrir la facture</span>
                </button>
              </div>
            )}

            {decodedText && (
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={handleCopy}
                  className="flex-1 inline-flex items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-xs font-semibold text-slate-800 hover:bg-slate-50 cursor-pointer"
                >
                  {copied ? (
                    <>
                      <Check className="h-4 w-4 text-emerald-700" />
                      <span>Copié</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-4 w-4" />
                      <span>Copier texte</span>
                    </>
                  )}
                </button>

                {isUrl && (
                  <a
                    href={decodedText.trim()}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex-1 inline-flex items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 py-2.5 text-xs font-semibold text-white hover:bg-slate-800"
                  >
                    <ExternalLink className="h-4 w-4" />
                    <span>Ouvrir le lien</span>
                  </a>
                )}
              </div>
            )}
          </div>
        )}
      </aside>
    </div>
  );
};
