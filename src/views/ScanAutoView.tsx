import { BrowserMultiFormatReader, IScannerControls } from '@zxing/browser';
import { BarcodeFormat, DecodeHintType } from '@zxing/library';
import {
  ArrowLeft,
  ArrowRight,
  Camera,
  CheckCircle2,
  ImagePlus,
  Keyboard,
  Minus,
  Pause,
  Play,
  Plus,
  RefreshCw,
  ScanBarcode,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ProductIconBadge } from '../components/ProductIcon';
import { useOnlineStatus } from '../hooks/usePWAInstall';
import type { CartItem, CompanySettings, Product } from '../types';
import {
  pickPreferredVideoDevice,
  safeStopScanner,
} from '../utils/cameraUtils';
import {
  captureVideoFrameToDataUrl,
  compressImageFileToDataUrl,
} from '../utils/imageUtils';
import { formatMoney } from '../utils/invoiceUtils';

interface ScanAutoViewProps {
  products: Product[];
  settings: CompanySettings;
  onSendToInvoice: (items: CartItem[]) => void;
  onBack?: () => void;
}

function playBeep() {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = 1046;
    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.12);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.13);
  } catch {
    // Ignore
  }
}

export const ScanAutoView: React.FC<ScanAutoViewProps> = ({
  products,
  settings,
  onSendToInvoice,
  onBack,
}) => {
  const isOnline = useOnlineStatus();
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const controlsRef = useRef<IScannerControls | null>(null);
  const activeDeviceIdRef = useRef('');
  const photoInputRef = useRef<HTMLInputElement | null>(null);
  const lastCodeRef = useRef<{ code: string; at: number }>({ code: '', at: 0 });
  const lastAutoImgRef = useRef<{ id: string; at: number }>({ id: '', at: 0 });
  const recognizingRef = useRef(false);

  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
  const [selectedDeviceId, setSelectedDeviceId] = useState('');
  const [cameraEnabled, setCameraEnabled] = useState(true);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [manualCode, setManualCode] = useState('');
  const [scannedCart, setScannedCart] = useState<CartItem[]>([]);
  const [recognizingPhoto, setRecognizingPhoto] = useState(false);
  const [autoScanImage, setAutoScanImage] = useState(true);
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error' | 'info';
    text: string;
  } | null>(null);

  const addProductToScannedCart = useCallback((product: Product) => {
    if (product.stock <= 0) {
      setFeedback({
        type: 'error',
        text: `${product.name} est en rupture de stock (0 disponible).`,
      });
      return;
    }
    playBeep();
    setScannedCart((prev) => {
      const idx = prev.findIndex((i) => i.productId === product.id);
      if (idx >= 0) {
        const nextQty = Math.min(product.stock, prev[idx].quantity + 1);
        return prev.map((item, k) =>
          k === idx ? { ...item, quantity: nextQty } : item
        );
      }
      return [
        ...prev,
        {
          lineId: `${product.id}-${Date.now()}`,
          productId: product.id,
          name: product.name,
          quantity: 1,
          unitPrice: product.unitPrice,
          costPrice: product.costPrice,
          unit: product.unit,
          iconKey: product.iconKey,
          photoDataUrl: product.photoDataUrl,
        },
      ];
    });
    setFeedback({
      type: 'success',
      text: `${product.name} reconnu et ajouté (+1).`,
    });
  }, []);

  const handleCodeDetected = (rawCode: string) => {
    const code = rawCode.trim();
    if (!code) return;
    const now = Date.now();
    if (lastCodeRef.current.code === code && now - lastCodeRef.current.at < 900) {
      return;
    }
    lastCodeRef.current = { code, at: now };

    const matched = products.find((p) => p.barcode === code);
    if (!matched) {
      setFeedback({
        type: 'error',
        text: `Aucun produit enregistré avec le code : ${code}`,
      });
      return;
    }
    addProductToScannedCart(matched);
  };

  const handleCodeDetectedRef = useRef<(rawCode: string) => void>(() => {});
  handleCodeDetectedRef.current = handleCodeDetected;

  const stopCameraStream = useCallback(() => {
    safeStopScanner(controlsRef.current, videoRef.current);
    controlsRef.current = null;
  }, []);

  useEffect(() => {
    if (!cameraEnabled) {
      stopCameraStream();
      return;
    }

    let active = true;
    setCameraError(null);

    const startCamera = async () => {
      try {
        if (!navigator.mediaDevices?.getUserMedia) {
          if (active) {
            setCameraError(
              'Caméra non supportée. Utilisez la saisie code-barres, importez une photo produit ou touchez une fiche ci-dessous.'
            );
          }
          return;
        }
        const videoDevices = await BrowserMultiFormatReader.listVideoInputDevices();
        if (!active) return;
        setDevices(videoDevices);

        if (videoDevices.length === 0 || !videoRef.current) {
          setCameraError(
            'Aucune caméra détectée. Utilisez la saisie code-barres, importez une photo produit ou touchez une fiche ci-dessous.'
          );
          return;
        }

        const devId = pickPreferredVideoDevice(videoDevices, selectedDeviceId);
        activeDeviceIdRef.current = devId;

        const hints = new Map();
        hints.set(DecodeHintType.POSSIBLE_FORMATS, [
          BarcodeFormat.EAN_13,
          BarcodeFormat.EAN_8,
          BarcodeFormat.UPC_A,
          BarcodeFormat.UPC_E,
          BarcodeFormat.CODE_128,
          BarcodeFormat.CODE_39,
        ]);

        const reader = new BrowserMultiFormatReader(hints);
        if (!active || !videoRef.current) return;

        const controls = await reader.decodeFromVideoDevice(
          devId,
          videoRef.current,
          (result) => {
            if (result && active) {
              handleCodeDetectedRef.current(result.getText());
            }
          }
        );

        if (!active) {
          safeStopScanner(controls, videoRef.current);
          return;
        }
        controlsRef.current = controls;
      } catch {
        if (!active) return;
        setCameraError(
          'Accès caméra indisponible. Vous pouvez importer une photo produit ou saisir un code-barres.'
        );
      }
    };

    void startCamera();
    return () => {
      active = false;
      stopCameraStream();
    };
  }, [selectedDeviceId, cameraEnabled, stopCameraStream]);

  const recognizeByPhotoDataUrl = useCallback(
    async (captureDataUrl: string, silentAuto = false) => {
      if (recognizingRef.current) return;
      if (products.length === 0) {
        if (!silentAuto) {
          setFeedback({
            type: 'error',
            text: 'Enregistrez d’abord au moins un produit avant de scanner par photo.',
          });
        }
        return;
      }
      if (!isOnline) {
        if (!silentAuto) {
          setFeedback({
            type: 'info',
            text: 'Mode hors ligne : touchez directement la photo du produit dans la grille ci-dessous.',
          });
        }
        return;
      }

      recognizingRef.current = true;
      if (!silentAuto) {
        setRecognizingPhoto(true);
        setFeedback(null);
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
        const minConfidence = silentAuto ? 0.58 : 0.4;
        if (found && (data.confidence ?? 0) >= minConfidence) {
          const now = Date.now();
          if (
            !silentAuto ||
            lastAutoImgRef.current.id !== found.id ||
            now - lastAutoImgRef.current.at > 4500
          ) {
            lastAutoImgRef.current = { id: found.id, at: now };
            addProductToScannedCart(found);
          }
        } else if (!silentAuto) {
          setFeedback({
            type: 'info',
            text:
              data.reason ||
              'Produit non identifié avec certitude sur cette photo. Essayez un angle plus net.',
          });
        }
      } catch (err) {
        if (!silentAuto) {
          setFeedback({
            type: 'error',
            text:
              err instanceof Error
                ? err.message
                : 'Erreur lors de l’analyse photo.',
          });
        }
      } finally {
        recognizingRef.current = false;
        if (!silentAuto) setRecognizingPhoto(false);
      }
    },
    [addProductToScannedCart, isOnline, products]
  );

  // Automatic live object recognition loop when placing an item in front of the camera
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
        void recognizeByPhotoDataUrl(frame, true);
      }
    }, 2600);
    return () => window.clearInterval(timer);
  }, [autoScanImage, cameraEnabled, cameraError, isOnline, products.length, recognizeByPhotoDataUrl]);

  const handleCaptureCameraPhoto = () => {
    if (!videoRef.current) return;
    const dataUrl = captureVideoFrameToDataUrl(videoRef.current);
    if (!dataUrl) {
      setFeedback({
        type: 'error',
        text: 'Impossible de capturer l’image de la caméra.',
      });
      return;
    }
    recognizeByPhotoDataUrl(dataUrl);
  };

  const handleUploadPhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressed = await compressImageFileToDataUrl(file, 420, 0.8);
      await recognizeByPhotoDataUrl(compressed);
    } catch {
      setFeedback({ type: 'error', text: 'Fichier image invalide.' });
    }
  };

  const totalAmount = useMemo(
    () => scannedCart.reduce((sum, i) => sum + i.quantity * i.unitPrice, 0),
    [scannedCart]
  );

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
      {/* Left: Dual Barcode + Photo Recognition Camera */}
      <div className="xl:col-span-7 space-y-5">
        <section className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-xl font-bold text-slate-900">
                Scan Auto · Code-barres & Photo Produit
              </h2>
              <p className="text-xs text-slate-500">
                Placez un produit ou code-barres devant la caméra : l’application reconnaît l’objet automatiquement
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
                ref={photoInputRef}
                type="file"
                accept="image/*"
                onChange={handleUploadPhoto}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => photoInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                <ImagePlus className="h-4 w-4" />
                <span>Importer photo</span>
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
                  <div className="relative h-36 w-72 rounded-xl border-2 border-emerald-400/90 bg-emerald-400/5">
                    <div className="absolute inset-x-3 top-1/2 h-0.5 bg-emerald-400" />
                  </div>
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
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-700 px-5 py-3 text-sm font-bold text-white hover:bg-emerald-800 disabled:opacity-50 whitespace-nowrap cursor-pointer"
              >
                <Sparkles className="h-4 w-4" />
                <span>
                  {recognizingPhoto
                    ? 'Identification visuelle...'
                    : 'Capturer maintenant'}
                </span>
              </button>
            )}

            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleCodeDetected(manualCode);
                setManualCode('');
              }}
              className="flex flex-1 gap-2"
            >
              <div className="relative flex-1">
                <Keyboard className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={manualCode}
                  onChange={(e) => setManualCode(e.target.value)}
                  placeholder="Code-barres manuel ou lecteur USB"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 py-3 pl-9 pr-3 text-sm font-mono focus:border-emerald-600 focus:bg-white focus:outline-none"
                />
              </div>
              <button
                type="submit"
                className="rounded-xl bg-slate-900 px-4 py-3 text-xs font-bold text-white hover:bg-slate-800 cursor-pointer"
              >
                OK
              </button>
            </form>
          </div>

          {feedback && (
            <div
              className={`flex items-center gap-2 rounded-xl border px-4 py-3 text-xs font-semibold ${
                feedback.type === 'success'
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                  : feedback.type === 'error'
                    ? 'border-red-200 bg-red-50 text-red-900'
                    : 'border-amber-200 bg-amber-50 text-amber-900'
              }`}
            >
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>{feedback.text}</span>
            </div>
          )}
        </section>

        {/* Visual Product Photo Match Grid (always works 100% offline!) */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3">
          <h3 className="text-sm font-bold text-slate-900">
            Sélection visuelle rapide par photo produit ({products.length})
          </h3>
          {products.length === 0 ? (
            <p className="text-xs text-slate-500 py-4">
              Aucun produit enregistré. Utilisez « Enregistrer Produit » depuis l’accueil pour ajouter vos articles avec leur photo.
            </p>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              {products.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => addProductToScannedCart(p)}
                  className="flex items-center gap-2.5 rounded-xl border border-slate-200 bg-slate-50 p-2.5 text-left transition-colors hover:border-emerald-500 hover:bg-emerald-50/50 cursor-pointer"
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
          )}
        </section>
      </div>

      {/* Right: Scanned Ticket */}
      <aside className="xl:col-span-5 rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 space-y-5">
        <div className="flex items-center justify-between border-b border-slate-200 pb-4">
          <div className="flex items-center gap-2">
            <ScanBarcode className="h-5 w-5 text-emerald-700" />
            <h3 className="text-base font-bold text-slate-900">Articles scannés</h3>
          </div>
          {scannedCart.length > 0 && (
            <button
              type="button"
              onClick={() => setScannedCart([])}
              className="text-xs font-semibold text-red-700 hover:underline cursor-pointer"
            >
              Vider
            </button>
          )}
        </div>

        <div className="rounded-xl bg-slate-900 p-4 text-white flex items-baseline justify-between">
          <span className="text-xs text-slate-300">Total scanné</span>
          <span className="font-mono text-2xl font-extrabold text-emerald-400 tabular-nums">
            {formatMoney(totalAmount, settings.currency)}
          </span>
        </div>

        {scannedCart.length === 0 ? (
          <p className="py-8 text-center text-sm text-slate-500">
            Scannez un code-barres ou une photo produit pour remplir le ticket.
          </p>
        ) : (
          <div className="divide-y divide-slate-100 max-h-72 overflow-y-auto">
            {scannedCart.map((line) => (
              <div
                key={line.lineId}
                className="flex items-center justify-between gap-2 py-3"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-slate-900">
                    {line.name}
                  </p>
                  <p className="font-mono text-xs text-slate-500 tabular-nums">
                    {formatMoney(line.unitPrice, settings.currency)}
                  </p>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() =>
                      setScannedCart((prev) =>
                        prev
                          .map((i) =>
                            i.lineId === line.lineId
                              ? i.quantity > 1
                                ? { ...i, quantity: i.quantity - 1 }
                                : null
                              : i
                          )
                          .filter((x): x is CartItem => x !== null)
                      )
                    }
                    className="flex h-7 w-7 items-center justify-center rounded border border-slate-200 bg-slate-50 cursor-pointer"
                  >
                    <Minus className="h-3.5 w-3.5" />
                  </button>
                  <span className="w-6 text-center font-mono text-xs font-bold tabular-nums">
                    {line.quantity}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setScannedCart((prev) =>
                        prev.map((i) =>
                          i.lineId === line.lineId
                            ? { ...i, quantity: i.quantity + 1 }
                            : i
                        )
                      )
                    }
                    className="flex h-7 w-7 items-center justify-center rounded border border-slate-200 bg-slate-50 cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setScannedCart((prev) =>
                        prev.filter((i) => i.lineId !== line.lineId)
                      )
                    }
                    className="ml-1 p-1 text-slate-400 hover:text-red-600 cursor-pointer"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        {scannedCart.length > 0 && (
          <button
            type="button"
            onClick={() => onSendToInvoice(scannedCart)}
            className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-700 py-3.5 px-4 text-sm font-bold text-white hover:bg-emerald-800 cursor-pointer"
          >
            <span>Valider sur Calcul Facture</span>
            <ArrowRight className="h-4 w-4" />
          </button>
        )}
      </aside>
    </div>
  );
};
