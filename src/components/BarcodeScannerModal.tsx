import { BrowserMultiFormatReader, IScannerControls } from '@zxing/browser';
import { BarcodeFormat, DecodeHintType } from '@zxing/library';
import {
  Camera,
  CheckCircle2,
  Keyboard,
  RefreshCw,
  ScanBarcode,
  Volume2,
  X,
  Zap,
} from 'lucide-react';
import React, { useEffect, useRef, useState } from 'react';
import type { CurrencyCode, Product } from '../types';
import {
  pickPreferredVideoDevice,
  safeStopScanner,
} from '../utils/cameraUtils';
import { formatMoney } from '../utils/invoiceUtils';

interface BarcodeScannerModalProps {
  isOpen: boolean;
  onClose: () => void;
  products: Product[];
  currency: CurrencyCode;
  onBarcodeDetected: (barcode: string) => {
    matched: Product | null;
    newCartQty?: number;
  };
  title?: string;
  captureOnly?: boolean;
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
    // Ignore audio context blocks
  }
}

export const BarcodeScannerModal: React.FC<BarcodeScannerModalProps> = ({
  isOpen,
  onClose,
  products,
  currency,
  onBarcodeDetected,
  title = 'Scanner code-barres en temps réel',
  captureOnly = false,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const controlsRef = useRef<IScannerControls | null>(null);
  const activeDeviceIdRef = useRef<string>('');
  const lastScanRef = useRef<{ code: string; at: number }>({ code: '', at: 0 });

  const [cameraError, setCameraError] = useState<string | null>(null);
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
  const [selectedDeviceId, setSelectedDeviceId] = useState<string>('');
  const [manualCode, setManualCode] = useState('');
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [lastFeedback, setLastFeedback] = useState<{
    code: string;
    productName?: string;
    found: boolean;
    cartQty?: number;
  } | null>(null);

  const handleDetectedCode = (code: string) => {
    const trimmed = code.trim();
    if (!trimmed) return;
    const now = Date.now();
    // 900ms cooldown prevents accidental multi-frame burst while allowing rapid multi-bottle scans
    if (lastScanRef.current.code === trimmed && now - lastScanRef.current.at < 900) {
      return;
    }
    lastScanRef.current = { code: trimmed, at: now };

    if (soundEnabled) playBeep();
    const result = onBarcodeDetected(trimmed);
    setLastFeedback({
      code: trimmed,
      productName: result.matched?.name,
      found: !!result.matched,
      cartQty: result.newCartQty,
    });

    if (captureOnly) {
      onClose();
    }
  };

  useEffect(() => {
    if (!isOpen) return;
    let active = true;
    setCameraError(null);

    const startScanner = async () => {
      try {
        const videoDevices = await BrowserMultiFormatReader.listVideoInputDevices();
        if (!active) return;
        setDevices(videoDevices);

        if (videoDevices.length === 0) {
          setCameraError(
            'Aucune caméra détectée. Utilisez la saisie manuelle ou un lecteur USB ci-dessous.'
          );
          return;
        }

        const preferred = pickPreferredVideoDevice(
          videoDevices,
          selectedDeviceId
        );
        activeDeviceIdRef.current = preferred;

        const hints = new Map();
        hints.set(DecodeHintType.POSSIBLE_FORMATS, [
          BarcodeFormat.EAN_13,
          BarcodeFormat.EAN_8,
          BarcodeFormat.UPC_A,
          BarcodeFormat.UPC_E,
          BarcodeFormat.CODE_128,
          BarcodeFormat.CODE_39,
          BarcodeFormat.QR_CODE,
        ]);

        const reader = new BrowserMultiFormatReader(hints);
        if (!active || !videoRef.current) return;

        const controls = await reader.decodeFromVideoDevice(
          preferred,
          videoRef.current,
          (result) => {
            if (result && active) {
              handleDetectedCode(result.getText());
            }
          }
        );

        if (!active) {
          safeStopScanner(controls, videoRef.current);
          return;
        }
        controlsRef.current = controls;
      } catch (err) {
        if (!active) return;
        console.warn('Camera scanner unavailable:', err);
        setCameraError(
          'Accès caméra bloqué ou indisponible. Vous pouvez saisir ou simuler un code-barres ci-dessous.'
        );
      }
    };

    void startScanner();

    return () => {
      active = false;
      safeStopScanner(controlsRef.current, videoRef.current);
      controlsRef.current = null;
    };
  }, [isOpen, selectedDeviceId]);

  if (!isOpen) return null;

  const sampleProducts = products.slice(0, 4);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
      <div className="w-full max-w-2xl overflow-hidden rounded-xl border border-slate-200 bg-white">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200">
              <ScanBarcode className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-slate-900">{title}</h2>
              <p className="text-xs text-slate-500">
                EAN-13 · EAN-8 · Code-128 · Lecteur USB ou caméra
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setSoundEnabled((v) => !v)}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium cursor-pointer ${
                soundEnabled
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                  : 'border-slate-200 bg-white text-slate-600'
              }`}
            >
              <Volume2 className="h-3.5 w-3.5" />
              <span>{soundEnabled ? 'Bip actif' : 'Muet'}</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
              aria-label="Fermer le scanner"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Camera Viewport */}
        <div className="p-5 space-y-4">
          <div className="relative aspect-video w-full overflow-hidden rounded-lg border border-slate-200 bg-slate-900 flex items-center justify-center">
            {!cameraError ? (
              <>
                <video
                  ref={videoRef}
                  className="h-full w-full object-cover"
                  muted
                  playsInline
                />
                {/* Crisp targeting frame */}
                <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                  <div className="relative h-36 w-72 rounded-lg border-2 border-emerald-400/90 bg-emerald-400/5">
                    <div className="absolute inset-x-3 top-1/2 h-0.5 bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.9)]" />
                  </div>
                </div>
              </>
            ) : (
              <div className="flex flex-col items-center justify-center p-6 text-center text-slate-300">
                <Camera className="h-10 w-10 text-slate-400 mb-2" />
                <p className="text-sm font-medium text-white max-w-md">{cameraError}</p>
              </div>
            )}

            {devices.length > 1 && !cameraError && (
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

          {/* Live feedback banner */}
          {lastFeedback && (
            <div
              className={`flex items-center justify-between rounded-lg border px-4 py-3 text-sm ${
                lastFeedback.found
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                  : 'border-amber-200 bg-amber-50 text-amber-900'
              }`}
            >
              <div className="flex items-center gap-2.5">
                <CheckCircle2 className="h-5 w-5 shrink-0" />
                <div>
                  <p className="font-semibold">
                    {lastFeedback.found
                      ? `${lastFeedback.productName} ajouté au panier`
                      : `Code inconnu : ${lastFeedback.code}`}
                  </p>
                  <p className="text-xs opacity-80 font-mono tabular-nums">
                    Code: {lastFeedback.code}
                    {lastFeedback.cartQty !== undefined
                      ? ` · Quantité ticket : ${lastFeedback.cartQty}`
                      : ''}
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* Manual / USB scanner entry */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleDetectedCode(manualCode);
              setManualCode('');
            }}
            className="flex flex-col sm:flex-row gap-2"
          >
            <div className="relative flex-1">
              <Keyboard className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={manualCode}
                onChange={(e) => setManualCode(e.target.value)}
                placeholder="Saisir ou bipper un code-barres (ex: 3274080005003)"
                className="w-full rounded-lg border border-slate-200 bg-slate-50 py-2.5 pl-9 pr-3 text-sm font-mono text-slate-900 focus:border-emerald-600 focus:bg-white focus:outline-none"
              />
            </div>
            <button
              type="submit"
              className="rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-medium text-white hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer"
            >
              Valider code
            </button>
          </form>

          {/* Quick test / simulation bar for demo without physical barcodes */}
          {!captureOnly && sampleProducts.length > 0 && (
            <div className="border-t border-slate-200 pt-3">
              <div className="flex items-center gap-1.5 text-xs font-medium text-slate-500 mb-2">
                <Zap className="h-3.5 w-3.5 text-emerald-700" />
                <span>Test rapide sans caméra (cliquer pour simuler un bip code-barres) :</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {sampleProducts.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => handleDetectedCode(p.barcode)}
                    className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-left transition-colors hover:border-emerald-400 hover:bg-emerald-50/60 cursor-pointer"
                  >
                    <div className="min-w-0 pr-2">
                      <p className="truncate text-xs font-semibold text-slate-900">{p.name}</p>
                      <p className="font-mono text-[11px] text-slate-500">{p.barcode}</p>
                    </div>
                    <span className="font-mono text-xs font-semibold text-emerald-700 tabular-nums shrink-0">
                      {formatMoney(p.unitPrice, currency)}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}
          <div className="flex justify-end border-t border-slate-100 pt-3">
            <button
              type="button"
              onClick={onClose}
              className="inline-flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-4 py-2 text-xs font-bold text-red-700 hover:bg-red-600 hover:text-white transition-colors cursor-pointer"
            >
              <X className="h-4 w-4" />
              <span>Retour / Fermer</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
