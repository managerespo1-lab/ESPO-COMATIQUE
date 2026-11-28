import {
  ArrowLeft,
  Calculator,
  LogOut,
  QrCode,
  ShoppingBasket,
  Store,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { EspoLogo } from '../components/EspoLogo';
import { useOnlineStatus } from '../hooks/usePWAInstall';
import type {
  CollaboratorPermission,
  CollaboratorSession,
  CompanySettings,
  ServeDestination,
  ServeOrder,
  ServeOrderItem,
} from '../types';
import { normalizeAppCurrency } from '../utils/invoiceUtils';
import { COLLABORATOR_ROLE_LABELS } from '../utils/servePermissions';
import { CalculAutoView } from './CalculAutoView';
import { QRScannerView } from './QRScannerView';
import { ServirView } from './ServirView';

interface CollaboratorWorkspaceViewProps {
  session: CollaboratorSession;
  onUpdateSessionPermissions: (perms: CollaboratorPermission[]) => void;
  onSignOut: () => void;
}

function playAlertBeep() {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(880, ctx.currentTime);
    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.25);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.26);
  } catch {
    // Ignore audio context block
  }
}

export const CollaboratorWorkspaceView: React.FC<
  CollaboratorWorkspaceViewProps
> = ({ session, onUpdateSessionPermissions, onSignOut }) => {
  const isOnline = useOnlineStatus();
  const [orders, setOrders] = useState<ServeOrder[]>([]);
  const [activeModule, setActiveModule] = useState<
    'servir' | 'calcul_auto' | 'scan_qr'
  >(
    session.permissions.includes('view_orders') ||
      session.permissions.includes('send_order')
      ? 'servir'
      : session.permissions.includes('calcul_auto')
        ? 'calcul_auto'
        : 'scan_qr'
  );
  const [revokedMsg, setRevokedMsg] = useState<string | null>(null);
  const prevPendingCountRef = useRef<number | null>(null);

  const authHeaders = useCallback(
    () => ({
      'Content-Type': 'application/json',
      Authorization: `Bearer ${session.token}`,
    }),
    [session.token]
  );

  const fetchOrders = useCallback(async () => {
    try {
      const res = await fetch('/api/serve/orders', {
        headers: { Authorization: `Bearer ${session.token}` },
      });
      if (res.status === 401 || res.status === 403) {
        if (res.status === 401) {
          setRevokedMsg(
            'Accès révoqué ou expiré par le gestionnaire principal.'
          );
        }
        return;
      }
      if (!res.ok) return;
      const data = (await res.json()) as {
        orders?: ServeOrder[];
        permissions?: CollaboratorPermission[];
      };
      if (Array.isArray(data.permissions)) {
        onUpdateSessionPermissions(data.permissions);
      }
      if (Array.isArray(data.orders)) {
        const nextPending = data.orders.filter(
          (o) => o.status === 'pending'
        ).length;
        if (
          prevPendingCountRef.current !== null &&
          nextPending > prevPendingCountRef.current
        ) {
          playAlertBeep();
        }
        prevPendingCountRef.current = nextPending;
        setOrders(data.orders);
      }
    } catch {
      // Network hiccup
    }
  }, [session.token, onUpdateSessionPermissions]);

  useEffect(() => {
    let closed = false;
    let es: EventSource | null = null;

    const connectSse = async () => {
      await fetchOrders();
      if (closed) return;
      try {
        const tRes = await fetch('/api/serve/sse-ticket', {
          method: 'POST',
          headers: { Authorization: `Bearer ${session.token}` },
        });
        if (!tRes.ok) return;
        const { ticket } = (await tRes.json()) as { ticket?: string };
        if (!ticket || closed) return;

        es = new EventSource(
          `/api/serve/stream?ticket=${encodeURIComponent(ticket)}`
        );

        es.addEventListener('snapshot', (evt) => {
          const parsed = JSON.parse((evt as MessageEvent).data) as {
            orders?: ServeOrder[];
          };
          if (Array.isArray(parsed.orders)) {
            setOrders(parsed.orders);
            prevPendingCountRef.current = parsed.orders.filter(
              (o) => o.status === 'pending'
            ).length;
          }
        });

        es.addEventListener('order_created', (evt) => {
          const parsed = JSON.parse((evt as MessageEvent).data) as {
            order?: ServeOrder;
          };
          if (!parsed.order) return;
          playAlertBeep();
          setOrders((prev) => {
            const exists = prev.some((o) => o.id === parsed.order!.id);
            return exists
              ? prev.map((o) =>
                  o.id === parsed.order!.id ? parsed.order! : o
                )
              : [parsed.order!, ...prev];
          });
        });

        es.addEventListener('order_updated', (evt) => {
          const parsed = JSON.parse((evt as MessageEvent).data) as {
            order?: ServeOrder;
          };
          if (!parsed.order) return;
          setOrders((prev) =>
            prev.map((o) => (o.id === parsed.order!.id ? parsed.order! : o))
          );
        });

        es.addEventListener('order_deleted', (evt) => {
          const parsed = JSON.parse((evt as MessageEvent).data) as {
            orderId?: string;
          };
          if (!parsed.orderId) return;
          setOrders((prev) => prev.filter((o) => o.id !== parsed.orderId));
        });

        es.addEventListener('device_updated', (evt) => {
          const parsed = JSON.parse((evt as MessageEvent).data) as {
            device?: {
              id: string;
              active: boolean;
              permissions: CollaboratorPermission[];
            };
          };
          if (parsed.device?.id === session.deviceId) {
            if (!parsed.device.active) {
              setRevokedMsg(
                'Ce téléphone a été suspendu par le gestionnaire principal.'
              );
            } else {
              onUpdateSessionPermissions(parsed.device.permissions);
            }
          }
        });

        es.addEventListener('device_revoked', (evt) => {
          const parsed = JSON.parse((evt as MessageEvent).data) as {
            deviceId?: string;
          };
          if (parsed.deviceId === session.deviceId) {
            setRevokedMsg(
              'Cet accès téléphone a été supprimé par le gestionnaire principal.'
            );
          }
        });
      } catch {
        // Fallback polling below keeps it synced
      }
    };

    void connectSse();
    const interval = setInterval(() => {
      void fetchOrders();
    }, 8000);

    return () => {
      closed = true;
      clearInterval(interval);
      es?.close();
    };
  }, [fetchOrders, session.token, session.deviceId, onUpdateSessionPermissions]);

  const callServeApi = async (path: string, body?: unknown) => {
    const res = await fetch(path, {
      method: 'POST',
      headers: authHeaders(),
      body: body ? JSON.stringify(body) : undefined,
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || 'Opération refusée.');
    }
    if (data.order) {
      setOrders((prev) => {
        const exists = prev.some((o) => o.id === data.order.id);
        return exists
          ? prev.map((o) => (o.id === data.order.id ? data.order : o))
          : [data.order, ...prev];
      });
    }
  };

  const mockSettings: CompanySettings = {
    configured: true,
    companyName: session.companyName,
    sectorId: 'custom',
    sectorLabel: session.sectorLabel,
    activityLabel: COLLABORATOR_ROLE_LABELS[session.role],
    ownerName: session.label,
    phone: '',
    address: '',
    taxId: '',
    currency: normalizeAppCurrency(session.currency),
    receiptFooter: '',
    autoPrintReceipt: false,
  };

  const canServir =
    session.permissions.includes('view_orders') ||
    session.permissions.includes('send_order');
  const canCalculAuto = session.permissions.includes('calcul_auto');
  const canScanQr = session.permissions.includes('scan_qr');

  const effectiveModule: 'servir' | 'calcul_auto' | 'scan_qr' | null =
    (activeModule === 'servir' && canServir) ||
    (activeModule === 'calcul_auto' && canCalculAuto) ||
    (activeModule === 'scan_qr' && canScanQr)
      ? activeModule
      : canServir
        ? 'servir'
        : canCalculAuto
          ? 'calcul_auto'
          : canScanQr
            ? 'scan_qr'
            : null;

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-md">
        <div className="h-1 w-full flex" aria-hidden="true">
          <div className="flex-1 bg-sky-500" />
          <div className="w-1/6 bg-amber-400" />
          <div className="flex-1 bg-red-600" />
        </div>
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
          <div className="flex items-center gap-3 min-w-0">
            <EspoLogo size="sm" />
            <span className="text-slate-300 hidden sm:inline">/</span>
            <div className="hidden sm:flex items-center gap-1.5 text-xs font-bold text-slate-800 truncate">
              <Store className="h-3.5 w-3.5 text-emerald-700 shrink-0" />
              <span className="truncate">{session.companyName}</span>
            </div>
          </div>

          <div className="flex items-center gap-2 text-xs text-slate-600">
            {isOnline ? (
              <Wifi className="h-3.5 w-3.5 text-emerald-700" />
            ) : (
              <WifiOff className="h-3.5 w-3.5 text-red-600" />
            )}
            <span className="font-bold text-slate-900 truncate max-w-[140px]">
              {session.label}
            </span>
          </div>

          <button
            type="button"
            onClick={onSignOut}
            className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-bold text-red-700 hover:bg-red-600 hover:text-white transition-colors cursor-pointer shrink-0"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>Quitter</span>
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </header>

      <main className="flex-1 mx-auto w-full max-w-6xl px-4 sm:px-6 py-6 space-y-5">
        {revokedMsg ? (
          <div className="rounded-2xl border border-red-200 bg-white p-8 text-center space-y-4">
            <QrCode className="mx-auto h-10 w-10 text-red-600" />
            <h2 className="text-lg font-bold text-slate-900">{revokedMsg}</h2>
            <p className="text-xs text-slate-500">
              Demandez au gestionnaire principal un nouveau code QR ou une réactivation.
            </p>
            <button
              type="button"
              onClick={onSignOut}
              className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-5 py-3 text-xs font-bold text-white cursor-pointer"
            >
              <ArrowLeft className="h-4 w-4" />
              <span>Retour à l’écran de connexion</span>
            </button>
          </div>
        ) : (
          <>
            {(canServir || canCalculAuto || canScanQr) && (
              <div className="flex flex-wrap items-center gap-2">
                {canServir && (
                  <button
                    type="button"
                    onClick={() => setActiveModule('servir')}
                    className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs sm:text-sm font-bold cursor-pointer ${
                      effectiveModule === 'servir'
                        ? 'bg-emerald-700 text-white'
                        : 'border border-slate-200 bg-white text-slate-700'
                    }`}
                  >
                    <ShoppingBasket className="h-4 w-4" />
                    <span>SERVIR (Commandes)</span>
                  </button>
                )}
                {canCalculAuto && (
                  <button
                    type="button"
                    onClick={() => setActiveModule('calcul_auto')}
                    className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs sm:text-sm font-bold cursor-pointer ${
                      effectiveModule === 'calcul_auto'
                        ? 'bg-slate-900 text-white'
                        : 'border border-slate-200 bg-white text-slate-700'
                    }`}
                  >
                    <Calculator className="h-4 w-4" />
                    <span>Calcul Auto</span>
                  </button>
                )}
                {canScanQr && (
                  <button
                    type="button"
                    onClick={() => setActiveModule('scan_qr')}
                    className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs sm:text-sm font-bold cursor-pointer ${
                      effectiveModule === 'scan_qr'
                        ? 'bg-slate-900 text-white'
                        : 'border border-slate-200 bg-white text-slate-700'
                    }`}
                  >
                    <QrCode className="h-4 w-4" />
                    <span>Scanner QR</span>
                  </button>
                )}
              </div>
            )}

            {effectiveModule && effectiveModule !== 'servir' && canServir && (
              <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-white px-4 py-2.5">
                <span className="text-xs font-bold text-slate-700">
                  {effectiveModule === 'calcul_auto'
                    ? 'Calcul Auto'
                    : 'Scanner QR & Photo'}
                </span>
                <button
                  type="button"
                  onClick={() => setActiveModule('servir')}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-bold text-red-700 hover:bg-red-600 hover:text-white transition-colors cursor-pointer"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  <span>Retour à SERVIR</span>
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            )}

            {effectiveModule === 'servir' && canServir ? (
              <ServirView
                isManager={false}
                shopId={session.shopId}
                actorId={session.deviceId}
                actorName={session.label}
                permissions={session.permissions}
                products={[]}
                customers={[]}
                settings={mockSettings}
                serveOrders={orders}
                onCreateServeOrder={async (payload: {
                  senderName: string;
                  customerLabel: string;
                  destination: ServeDestination;
                  courierOrCounterNote: string;
                  rawRequestText: string;
                  items: ServeOrderItem[];
                }) => {
                  await callServeApi('/api/serve/orders', payload);
                }}
                onClaimServeOrder={async (orderId) => {
                  await callServeApi(`/api/serve/orders/${orderId}/claim`);
                }}
                onToggleServeItemGathered={async (orderId, lineId) => {
                  await callServeApi(
                    `/api/serve/orders/${orderId}/toggle-item`,
                    { lineId }
                  );
                }}
                onPrepareServeOrder={async (orderId) => {
                  await callServeApi(`/api/serve/orders/${orderId}/prepare`);
                }}
                onDeliverServeOrder={async (orderId) => {
                  await callServeApi(`/api/serve/orders/${orderId}/deliver`);
                }}
              />
            ) : effectiveModule === 'calcul_auto' && canCalculAuto ? (
              <CalculAutoView settings={mockSettings} />
            ) : effectiveModule === 'scan_qr' && canScanQr ? (
              <QRScannerView
                products={[]}
                sales={[]}
                settings={mockSettings}
                onAddProductToInvoice={() => {}}
                onOpenInvoice={() => {}}
                onBack={canServir ? () => setActiveModule('servir') : onSignOut}
              />
            ) : (
              <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-600">
                Aucune opération n’est autorisée actuellement pour ce téléphone. Contactez le gestionnaire principal.
              </div>
            )}
          </>
        )}
      </main>
    </div>
  );
};
