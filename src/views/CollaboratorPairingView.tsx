import { BrowserMultiFormatReader, IScannerControls } from '@zxing/browser';
import { BarcodeFormat, DecodeHintType } from '@zxing/library';
import {
  ArrowLeft,
  Camera,
  CheckCircle2,
  ImagePlus,
  KeyRound,
  Pause,
  Play,
  QrCode,
  RefreshCw,
  ShieldCheck,
  Store,
  X,
} from 'lucide-react';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { EspoLogo } from '../components/EspoLogo';
import type {
  CollaboratorPermission,
  CollaboratorRole,
  CollaboratorSession,
} from '../types';
import {
  pickPreferredVideoDevice,
  safeStopScanner,
} from '../utils/cameraUtils';
import {
  COLLABORATOR_ROLE_LABELS,
  getPermissionLabel,
} from '../utils/servePermissions';

interface CollaboratorPairingViewProps {
  initialPairId?: string;
  initialShopId?: string;
  onPairedSuccess: (session: CollaboratorSession) => void;
  onBackToLogin?: () => void;
}

interface PairingInfoPreview {
  shopId: string;
  companyName: string;
  sectorLabel: string;
  label: string;
  role: CollaboratorRole;
  permissions: CollaboratorPermission[];
  active: boolean;
  shopLicensed?: boolean;
}

export function extractPairFromQrText(
  rawText: string
): { pair: string; shop: string } | null {
  try {
    const url = new URL(rawText.trim());
    const pair = url.searchParams.get('pair');
    const shop = url.searchParams.get('shop');
    if (pair && shop) return { pair, shop };
  } catch {
    const mPair = rawText.match(/[?&]pair=([^&\s]+)/);
    const mShop = rawText.match(/[?&]shop=([^&\s]+)/);
    if (mPair && mShop) {
      return {
        pair: decodeURIComponent(mPair[1]),
        shop: decodeURIComponent(mShop[1]),
      };
    }
  }
  return null;
}

export const CollaboratorPairingView: React.FC<CollaboratorPairingViewProps> = ({
  initialPairId = '',
  initialShopId = '',
  onPairedSuccess,
  onBackToLogin,
}) => {
  const [pairId, setPairId] = useState(initialPairId);
  const [shopId, setShopId] = useState(initialShopId);
  const [pairingInfo, setPairingInfo] = useState<PairingInfoPreview | null>(null);
  const [loadingInfo, setLoadingInfo] = useState(false);
  const [code, setCode] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [scanningQr, setScanningQr] = useState(!initialPairId || !initialShopId);

  const [cameraEnabled, setCameraEnabled] = useState(true);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
  const [selectedDeviceId, setSelectedDeviceId] = useState('');
  const [manualQrText, setManualQrText] = useState('');

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const controlsRef = useRef<IScannerControls | null>(null);
  const activeDeviceIdRef = useRef('');
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const stopCameraStream = useCallback(() => {
    safeStopScanner(controlsRef.current, videoRef.current);
    controlsRef.current = null;
  }, []);

  const handleExitPairing = useCallback(() => {
    stopCameraStream();
    if (onBackToLogin) {
      onBackToLogin();
      return;
    }
    if (window.location.search.includes('pair=')) {
      window.history.replaceState({}, '', window.location.pathname);
    }
    window.location.reload();
  }, [onBackToLogin, stopCameraStream]);

  const fetchPairingInfo = async (pair: string, shop: string) => {
    if (!pair || !shop) return;
    setLoadingInfo(true);
    setErrorMsg(null);
    try {
      const res = await fetch(
        `/api/collab/pairing-info?pair=${encodeURIComponent(
          pair
        )}&shop=${encodeURIComponent(shop)}`
      );
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || 'Code QR non reconnu.');
        setPairingInfo(null);
      } else {
        setPairingInfo(data as PairingInfoPreview);
      }
    } catch {
      setErrorMsg('Connexion internet requise pour joindre la boutique.');
    } finally {
      setLoadingInfo(false);
    }
  };

  useEffect(() => {
    if (pairId && shopId) {
      void fetchPairingInfo(pairId, shopId);
    }
  }, [pairId, shopId]);

  useEffect(() => {
    if (!scanningQr || !cameraEnabled) {
      stopCameraStream();
      return;
    }

    let cancelled = false;
    setCameraError(null);

    const hangTimer = window.setTimeout(() => {
      if (!cancelled && !controlsRef.current) {
        setCameraError(
          'La caméra met trop de temps à répondre. Importez une photo du QR ou collez le lien reçu.'
        );
      }
    }, 8000);

    const startScan = async () => {
      try {
        if (!navigator.mediaDevices?.getUserMedia) {
          if (!cancelled) {
            setCameraError(
              'Caméra non supportée dans ce navigateur. Importez la photo du QR ou collez le lien.'
            );
          }
          return;
        }

        const videoDevices = await BrowserMultiFormatReader.listVideoInputDevices();
        if (cancelled) return;
        setDevices(videoDevices);

        if (videoDevices.length === 0 || !videoRef.current) {
          setCameraError(
            'Aucune caméra détectée. Importez une photo du code QR ou collez le lien reçu.'
          );
          return;
        }

        const devId = pickPreferredVideoDevice(videoDevices, selectedDeviceId);
        activeDeviceIdRef.current = devId;

        const hints = new Map();
        hints.set(DecodeHintType.POSSIBLE_FORMATS, [BarcodeFormat.QR_CODE]);
        const reader = new BrowserMultiFormatReader(hints);
        if (cancelled || !videoRef.current) return;

        const controls = await reader.decodeFromVideoDevice(
          devId,
          videoRef.current,
          (result) => {
            if (!result || cancelled) return;
            const extracted = extractPairFromQrText(result.getText());
            if (extracted) {
              setErrorMsg(null);
              setPairId(extracted.pair);
              setShopId(extracted.shop);
              setScanningQr(false);
              stopCameraStream();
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
            'Accès caméra bloqué ou refusé. Importez une photo du code QR ou collez le lien reçu.'
          );
        }
      } finally {
        window.clearTimeout(hangTimer);
      }
    };

    void startScan();
    return () => {
      cancelled = true;
      window.clearTimeout(hangTimer);
      stopCameraStream();
    };
  }, [scanningQr, cameraEnabled, selectedDeviceId, stopCameraStream]);

  const handleQrImageUpload = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg(null);
    const url = URL.createObjectURL(file);
    try {
      const hints = new Map();
      hints.set(DecodeHintType.POSSIBLE_FORMATS, [BarcodeFormat.QR_CODE]);
      const reader = new BrowserMultiFormatReader(hints);
      const res = await reader.decodeFromImageUrl(url);
      const extracted = extractPairFromQrText(res.getText());
      if (extracted) {
        stopCameraStream();
        setPairId(extracted.pair);
        setShopId(extracted.shop);
        setScanningQr(false);
      } else {
        setErrorMsg(
          'Ce QR code ne correspond pas à une invitation téléphone ESPO COMATIQUE.'
        );
      }
    } catch {
      setErrorMsg(
        'Aucun code QR valide détecté sur cette image. Essayez une photo plus nette.'
      );
    } finally {
      URL.revokeObjectURL(url);
      e.target.value = '';
    }
  };

  const applyManualQrLink = (rawText: string) => {
    const ext = extractPairFromQrText(rawText);
    if (ext) {
      stopCameraStream();
      setErrorMsg(null);
      setPairId(ext.pair);
      setShopId(ext.shop);
      setScanningQr(false);
      return true;
    }
    return false;
  };

  const handleVerifyCode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pairId || !shopId || !code.trim()) return;
    setSubmitting(true);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/collab/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          pairingId: pairId,
          shopId,
          code: code.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || 'Code incorrect.');
      } else if (data.session) {
        stopCameraStream();
        onPairedSuccess(data.session as CollaboratorSession);
      }
    } catch {
      setErrorMsg('Connexion internet requise pour vérifier le code.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleBackToScanStep = () => {
    setPairId('');
    setShopId('');
    setPairingInfo(null);
    setErrorMsg(null);
    setCameraError(null);
    setCameraEnabled(true);
    setScanningQr(true);
  };

  const isScanStep = scanningQr || !pairId || !shopId;

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-md">
        <div className="h-1 w-full flex" aria-hidden="true">
          <div className="flex-1 bg-sky-500" />
          <div className="w-1/6 bg-amber-400" />
          <div className="flex-1 bg-red-600" />
        </div>
        <div className="mx-auto flex h-16 max-w-3xl items-center justify-between px-4">
          <EspoLogo size="sm" />
          <button
            type="button"
            onClick={handleExitPairing}
            className="inline-flex items-center gap-1.5 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2 text-xs font-bold text-red-700 hover:bg-red-600 hover:text-white transition-colors cursor-pointer"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Retour</span>
            <X className="h-4 w-4" />
          </button>
        </div>
      </header>

      <main className="flex-1 mx-auto w-full max-w-lg px-4 py-6 sm:py-8 flex flex-col justify-center">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-8 space-y-5">
          <div className="flex items-start justify-between gap-3">
            <div className="space-y-1.5">
              <p className="text-xs font-bold uppercase tracking-wider text-emerald-700">
                Accès Téléphone Collaborateur · SERVIR
              </p>
              <h1 className="font-display text-2xl font-extrabold text-slate-900">
                {pairingInfo
                  ? pairingInfo.companyName
                  : 'Scanner le QR de la boutique'}
              </h1>
              <p className="text-xs text-slate-500">
                Accédez uniquement aux services autorisés par le gestionnaire principal.
              </p>
            </div>

            <button
              type="button"
              onClick={
                !isScanStep ? handleBackToScanStep : handleExitPairing
              }
              className="inline-flex items-center gap-1 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-bold text-red-700 hover:bg-red-600 hover:text-white shrink-0 transition-colors cursor-pointer"
              aria-label="Retour ou fermer"
            >
              <span>Retour</span>
              <X className="h-4 w-4" />
            </button>
          </div>

          {errorMsg && (
            <div className="flex items-start justify-between gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-semibold text-red-900">
              <span>{errorMsg}</span>
              <button
                type="button"
                onClick={() => setErrorMsg(null)}
                className="shrink-0 p-0.5 text-red-700 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          )}

          {isScanStep ? (
            <div className="space-y-4">
              {/* Quick Camera & Image Upload Controls */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setCameraError(null);
                    setCameraEnabled((v) => !v);
                  }}
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-bold cursor-pointer ${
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

                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleQrImageUpload}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  <ImagePlus className="h-4 w-4 text-emerald-700" />
                  <span>Importer photo du QR</span>
                </button>
              </div>

              <div className="relative aspect-[4/3] w-full overflow-hidden rounded-xl border border-slate-200 bg-slate-950 flex items-center justify-center">
                {cameraEnabled && !cameraError ? (
                  <>
                    <video
                      ref={videoRef}
                      muted
                      playsInline
                      className="h-full w-full object-cover"
                    />
                    <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                      <div className="h-44 w-44 rounded-xl border-2 border-emerald-400/90" />
                    </div>
                  </>
                ) : (
                  <div className="p-5 text-center space-y-3">
                    <Camera className="mx-auto h-10 w-10 text-slate-400" />
                    <p className="text-xs font-medium text-slate-200 max-w-xs mx-auto">
                      {cameraError ||
                        'Caméra en pause. Vous pouvez importer une photo du QR code ou coller le lien ci-dessous.'}
                    </p>
                    <div className="flex flex-wrap justify-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setCameraError(null);
                          setCameraEnabled(true);
                        }}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3 py-2 text-xs font-bold text-white hover:bg-emerald-600 cursor-pointer"
                      >
                        <RefreshCw className="h-3.5 w-3.5" />
                        <span>Réessayer caméra</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-white px-3 py-2 text-xs font-bold text-slate-900 hover:bg-slate-100 cursor-pointer"
                      >
                        <ImagePlus className="h-3.5 w-3.5 text-emerald-700" />
                        <span>Photo QR</span>
                      </button>
                    </div>
                  </div>
                )}

                <button
                  type="button"
                  onClick={handleExitPairing}
                  className="absolute left-2.5 top-2.5 inline-flex items-center gap-1 rounded-lg bg-red-600/90 px-2.5 py-1.5 text-[11px] font-bold text-white hover:bg-red-700 cursor-pointer"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  <span>Retour (X)</span>
                </button>

                {devices.length > 1 && cameraEnabled && !cameraError && (
                  <button
                    type="button"
                    onClick={() => {
                      const currentId =
                        selectedDeviceId || activeDeviceIdRef.current;
                      const idx = devices.findIndex(
                        (d) => d.deviceId === currentId
                      );
                      const next = devices[(idx + 1) % devices.length];
                      if (next) setSelectedDeviceId(next.deviceId);
                    }}
                    className="absolute right-2.5 top-2.5 inline-flex items-center gap-1 rounded-lg bg-slate-900/80 px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-slate-900 cursor-pointer"
                  >
                    <RefreshCw className="h-3 w-3" />
                    <span>Caméra</span>
                  </button>
                )}
              </div>

              <p className="flex items-center justify-center gap-1.5 text-xs text-slate-600 text-center">
                <Camera className="h-4 w-4 text-emerald-700 shrink-0" />
                <span>
                  Pointez la caméra sur le QR affiché par le gestionnaire principal
                </span>
              </p>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!applyManualQrLink(manualQrText)) {
                    setErrorMsg(
                      'Lien invalide. Collez le lien complet reçu depuis le QR du gestionnaire.'
                    );
                  }
                }}
                className="border-t border-slate-100 pt-3 space-y-2"
              >
                <label className="block text-xs font-semibold text-slate-700">
                  Ou collez le lien QR reçu par WhatsApp :
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={manualQrText}
                    placeholder="https://.../?pair=...&shop=..."
                    onChange={(e) => {
                      const val = e.target.value;
                      setManualQrText(val);
                      applyManualQrLink(val);
                    }}
                    className="flex-1 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5 text-xs font-mono text-slate-900 focus:border-emerald-600 focus:bg-white focus:outline-none"
                  />
                  <button
                    type="submit"
                    className="rounded-lg bg-slate-900 px-3.5 py-2.5 text-xs font-bold text-white hover:bg-slate-800 cursor-pointer"
                  >
                    OK
                  </button>
                </div>
              </form>
            </div>
          ) : loadingInfo ? (
            <div className="py-8 text-center text-xs text-slate-500">
              Vérification de la boutique en cours...
            </div>
          ) : pairingInfo ? (
            <form onSubmit={handleVerifyCode} className="space-y-4">
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-2">
                <div className="flex items-center gap-2 text-xs font-bold text-slate-900">
                  <Store className="h-4 w-4 text-emerald-700" />
                  <span>{pairingInfo.companyName}</span>
                  <span className="text-slate-400">·</span>
                  <span className="text-emerald-700">{pairingInfo.label}</span>
                </div>
                <p className="text-xs text-slate-600">
                  Rôle :{' '}
                  <strong>{COLLABORATOR_ROLE_LABELS[pairingInfo.role]}</strong>
                </p>
                <div className="border-t border-slate-200 pt-2">
                  <p className="text-[11px] font-semibold text-slate-700 flex items-center gap-1">
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-700" />
                    <span>Services autorisés pour ce téléphone :</span>
                  </p>
                  <p className="mt-0.5 text-[11px] text-slate-500">
                    {pairingInfo.permissions
                      .map((p) => getPermissionLabel(p))
                      .join(' · ')}
                  </p>
                  <p className="mt-1.5 text-[11px] font-semibold text-emerald-700">
                    Téléphone couvert par la clé unique du compte Google principal.
                  </p>
                </div>
              </div>

              {!pairingInfo.active ? (
                <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-xs font-semibold text-red-900">
                  Cet accès téléphone a été suspendu par le gestionnaire principal.
                </div>
              ) : pairingInfo.shopLicensed === false ? (
                <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs font-semibold text-amber-900">
                  Le compte Google principal de cette boutique doit d’abord activer sa clé Pro unique avant d’utiliser les téléphones connectés.
                </div>
              ) : (
                <>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">
                      Saisissez le code à 6 chiffres généré par le gestionnaire principal *
                    </label>
                    <div className="relative">
                      <KeyRound className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                      <input
                        type="text"
                        inputMode="numeric"
                        pattern="[0-9]*"
                        maxLength={8}
                        required
                        autoFocus
                        value={code}
                        onChange={(e) => setCode(e.target.value)}
                        placeholder="Ex : 482915"
                        className="w-full rounded-xl border border-slate-300 bg-white py-3.5 pl-10 pr-4 text-center font-mono text-2xl font-extrabold tracking-[0.25em] text-slate-900 focus:border-emerald-600 focus:outline-none"
                      />
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={submitting || !code.trim()}
                    className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-700 py-3.5 px-5 text-sm font-bold text-white hover:bg-emerald-800 disabled:opacity-40 cursor-pointer"
                  >
                    <ShieldCheck className="h-4 w-4" />
                    <span>
                      {submitting
                        ? 'Vérification...'
                        : 'Entrer dans l’espace autorisé'}
                    </span>
                  </button>
                </>
              )}

              <button
                type="button"
                onClick={handleBackToScanStep}
                className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                <QrCode className="h-3.5 w-3.5" />
                <span>Scanner un autre code QR</span>
              </button>
            </form>
          ) : (
            <button
              type="button"
              onClick={handleBackToScanStep}
              className="w-full rounded-xl bg-slate-900 py-3 text-xs font-bold text-white cursor-pointer"
            >
              Scanner à nouveau le code QR
            </button>
          )}

          <div className="border-t border-slate-100 pt-3">
            <button
              type="button"
              onClick={handleExitPairing}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl border border-red-200 bg-red-50 py-3 px-4 text-xs font-bold text-red-700 hover:bg-red-600 hover:text-white transition-colors cursor-pointer"
            >
              <ArrowLeft className="h-4 w-4" />
              <span>Retour / Fermer le scannage</span>
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      </main>
    </div>
  );
};
