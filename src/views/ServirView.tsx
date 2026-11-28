import {
  Check,
  CheckCircle2,
  ClipboardCheck,
  Hand,
  Mic,
  MicOff,
  PackageCheck,
  Plus,
  Radio,
  Receipt,
  Send,
  ShoppingBasket,
  Smartphone,
  Sparkles,
  Store,
  Trash2,
  Truck,
  WifiOff,
  X,
} from 'lucide-react';
import React, { useMemo, useState } from 'react';
import { CollaboratorManagerPanel } from '../components/CollaboratorManagerPanel';
import { useOnlineStatus } from '../hooks/usePWAInstall';
import { useVoiceInput } from '../hooks/useVoiceInput';
import type {
  CartItem,
  CollaboratorDevice,
  CollaboratorPermission,
  CollaboratorRole,
  CompanySettings,
  Customer,
  Product,
  ServeDestination,
  ServeOrder,
  ServeOrderItem,
} from '../types';
import { formatDateTime, formatMoney } from '../utils/invoiceUtils';
import {
  parseAudioOrderWithAI,
  parseOrderLocally,
  parseOrderWithAI,
} from '../utils/voiceOrderParser';

interface ServirViewProps {
  isManager: boolean;
  shopId: string;
  actorId: string;
  actorName: string;
  permissions: CollaboratorPermission[];
  products: Product[];
  customers: Customer[];
  settings: CompanySettings;
  serveOrders: ServeOrder[];
  collaborators?: CollaboratorDevice[];
  onCreateServeOrder: (payload: {
    senderName: string;
    customerLabel: string;
    destination: ServeDestination;
    courierOrCounterNote: string;
    rawRequestText: string;
    items: ServeOrderItem[];
  }) => Promise<void>;
  onClaimServeOrder: (orderId: string) => Promise<void>;
  onToggleServeItemGathered: (orderId: string, lineId: string) => Promise<void>;
  onPrepareServeOrder: (orderId: string) => Promise<void>;
  onDeliverServeOrder: (orderId: string) => Promise<void>;
  onDeleteServeOrder?: (orderId: string) => Promise<void>;
  onConvertServeToInvoice?: (order: ServeOrder, items: CartItem[]) => void;
  onCreateCollaborator?: (payload: {
    label: string;
    role: CollaboratorRole;
    permissions: CollaboratorPermission[];
  }) => Promise<{ device: CollaboratorDevice; accessCode: string }>;
  onUpdateCollaborator?: (
    deviceId: string,
    patch: {
      label?: string;
      role?: CollaboratorRole;
      permissions?: CollaboratorPermission[];
      active?: boolean;
    }
  ) => Promise<void>;
  onRegenerateCollaboratorCode?: (deviceId: string) => Promise<{
    device: CollaboratorDevice;
    accessCode: string;
  }>;
  onDeleteCollaborator?: (deviceId: string) => Promise<void>;
}

function parseUnregisteredSegment(segment: string): {
  quantity: number;
  unit: string;
  name: string;
} {
  const cleaned = segment.trim();
  const match = cleaned.match(
    /^(\d+(?:[.,]\d+)?)\s*([a-zA-Zéèêàîïûôç]+)?\s*(.*)$/i
  );
  if (match && match[3]?.trim()) {
    return {
      quantity: Math.max(0.1, parseFloat(match[1].replace(',', '.')) || 1),
      unit: (match[2] || 'pièce').toLowerCase(),
      name: match[3].trim(),
    };
  }
  return { quantity: 1, unit: 'pièce', name: cleaned };
}

export const ServirView: React.FC<ServirViewProps> = ({
  isManager,
  shopId,
  actorId,
  actorName,
  permissions,
  products,
  customers,
  settings,
  serveOrders,
  collaborators = [],
  onCreateServeOrder,
  onClaimServeOrder,
  onToggleServeItemGathered,
  onPrepareServeOrder,
  onDeliverServeOrder,
  onDeleteServeOrder,
  onConvertServeToInvoice,
  onCreateCollaborator,
  onUpdateCollaborator,
  onRegenerateCollaboratorCode,
  onDeleteCollaborator,
}) => {
  const isOnline = useOnlineStatus();

  const canViewOrders = isManager || permissions.includes('view_orders');
  const canClaim = isManager || permissions.includes('claim_order');
  const canPrepare = isManager || permissions.includes('prepare_order');
  const canDeliver = isManager || permissions.includes('deliver_order');
  const canSend = isManager || permissions.includes('send_order');
  const canViewInvoices = isManager || permissions.includes('view_invoices');

  const defaultTab = canViewOrders
    ? 'board'
    : canSend
      ? 'send'
      : isManager
        ? 'phones'
        : 'board';

  const [activeTab, setActiveTab] = useState<'board' | 'send' | 'phones'>(
    defaultTab
  );
  const [boardFilter, setBoardFilter] = useState<
    'pending' | 'mine' | 'prepared' | 'delivered'
  >('pending');

  // Send order composer state
  const [senderName, setSenderName] = useState(actorName || 'Vendeur');
  const [customerLabel, setCustomerLabel] = useState('');
  const [destination, setDestination] = useState<ServeDestination>('livreur');
  const [courierOrCounterNote, setCourierOrCounterNote] = useState('');
  const [requestText, setRequestText] = useState('');
  const [draftItems, setDraftItems] = useState<ServeOrderItem[]>([]);
  const [isParsingAI, setIsParsingAI] = useState(false);
  const [sending, setSending] = useState(false);
  const [busyOrderId, setBusyOrderId] = useState<string | null>(null);
  const [banner, setBanner] = useState<{
    type: 'success' | 'info' | 'error';
    text: string;
  } | null>(null);

  const appendParsedToDraft = (
    matchedItems: ServeOrderItem[],
    freeSegments: string[]
  ) => {
    const extras: ServeOrderItem[] = freeSegments
      .filter((s) => s.trim().length >= 2)
      .map((seg, i) => {
        const parsed = parseUnregisteredSegment(seg);
        return {
          lineId: `free-${Date.now()}-${i}-${Math.random().toString(36).slice(2, 5)}`,
          name: parsed.name,
          quantity: parsed.quantity,
          unit: parsed.unit,
          gathered: false,
        };
      });

    const combined = [...matchedItems, ...extras];
    if (combined.length === 0) {
      setBanner({
        type: 'info',
        text: 'Aucun article détecté. Décrivez clairement les quantités et produits demandés.',
      });
      return;
    }

    setDraftItems((prev) => [...prev, ...combined].slice(0, 50));
    setBanner({
      type: 'success',
      text: `${combined.length} article(s) ajouté(s) au bon SERVIR.`,
    });
  };

  const handleParseDraft = async (textToParse: string, preferAI = false) => {
    const trimmed = textToParse.trim();
    if (!trimmed) return;

    if (products.length === 0) {
      const segs = trimmed
        .split(/\s*(?:,|;|\n|\+|(?:\bet\b|\bpuis\b))\s*/i)
        .filter(Boolean);
      appendParsedToDraft([], segs);
      return;
    }

    const local = parseOrderLocally(trimmed, products);
    if (
      (!preferAI &&
        local.items.length > 0 &&
        local.unregisteredSegments.length === 0) ||
      !isOnline
    ) {
      appendParsedToDraft(
        local.items.map((item, idx) => ({
          lineId: `srv-${item.product.id}-${Date.now()}-${idx}`,
          productId: item.product.id,
          name: item.matchedName,
          quantity: item.quantity,
          unit: item.unit,
          unitPrice: item.unitPrice,
          costPrice: item.costPrice,
          gathered: false,
        })),
        local.unregisteredSegments
      );
      if (local.deliveryRequested) setDestination('livreur');
      if (local.customerName && !customerLabel) {
        setCustomerLabel(local.customerName);
      }
      if (local.deliveryAddress && !courierOrCounterNote) {
        setCourierOrCounterNote(local.deliveryAddress);
      }
      return;
    }

    setIsParsingAI(true);
    try {
      const ai = await parseOrderWithAI(trimmed, products);
      appendParsedToDraft(
        ai.items.map((item, idx) => ({
          lineId: `srv-ai-${item.product.id}-${Date.now()}-${idx}`,
          productId: item.product.id,
          name: item.matchedName,
          quantity: item.quantity,
          unit: item.unit,
          unitPrice: item.unitPrice,
          costPrice: item.costPrice,
          gathered: false,
        })),
        ai.unregisteredSegments
      );
      if (ai.deliveryRequested) setDestination('livreur');
      if (ai.customerName && !customerLabel) setCustomerLabel(ai.customerName);
      if (ai.deliveryAddress && !courierOrCounterNote) {
        setCourierOrCounterNote(ai.deliveryAddress);
      }
    } catch {
      appendParsedToDraft(
        local.items.map((item, idx) => ({
          lineId: `srv-${item.product.id}-${Date.now()}-${idx}`,
          productId: item.product.id,
          name: item.matchedName,
          quantity: item.quantity,
          unit: item.unit,
          unitPrice: item.unitPrice,
          costPrice: item.costPrice,
          gathered: false,
        })),
        local.unregisteredSegments
      );
    } finally {
      setIsParsingAI(false);
    }
  };

  const {
    isListening,
    isRecordingAudio,
    isProcessingAudio,
    toggleSpeechDictation,
    toggleAudioRecording,
  } = useVoiceInput({
    isOnline,
    continuous: true,
    onInterimText: (t) => setRequestText(t),
    onFinalTranscript: (t) => {
      void handleParseDraft(t, false);
    },
    onRecordedAudio: async (audioBase64, mimeType) => {
      const res = await parseAudioOrderWithAI(audioBase64, mimeType, products);
      if (res.transcript) setRequestText(res.transcript);
      appendParsedToDraft(
        res.items.map((item, idx) => ({
          lineId: `srv-aud-${item.product.id}-${Date.now()}-${idx}`,
          productId: item.product.id,
          name: item.matchedName,
          quantity: item.quantity,
          unit: item.unit,
          unitPrice: item.unitPrice,
          costPrice: item.costPrice,
          gathered: false,
        })),
        res.unregisteredSegments
      );
    },
    onError: (msg) => setBanner({ type: 'error', text: msg }),
  });

  const handleQuickAddProduct = (p: Product) => {
    setDraftItems((prev) => {
      const idx = prev.findIndex((i) => i.productId === p.id);
      if (idx >= 0) {
        return prev.map((item, k) =>
          k === idx ? { ...item, quantity: item.quantity + 1 } : item
        );
      }
      return [
        ...prev,
        {
          lineId: `srv-tap-${p.id}-${Date.now()}`,
          productId: p.id,
          name: p.name,
          quantity: 1,
          unit: p.unit,
          unitPrice: p.unitPrice,
          costPrice: p.costPrice,
          gathered: false,
        },
      ].slice(0, 50);
    });
  };

  const handleSendToPhones = async () => {
    if (!isOnline) {
      setBanner({
        type: 'error',
        text: 'Connexion internet requise pour envoyer une commande aux téléphones SERVIR.',
      });
      return;
    }
    let itemsToSend = [...draftItems];
    if (itemsToSend.length === 0 && requestText.trim()) {
      const segs = requestText
        .trim()
        .split(/\s*(?:,|;|\n|\+)\s*/i)
        .filter(Boolean);
      itemsToSend = segs.map((seg, i) => {
        const parsed = parseUnregisteredSegment(seg);
        return {
          lineId: `srv-raw-${Date.now()}-${i}`,
          name: parsed.name,
          quantity: parsed.quantity,
          unit: parsed.unit,
          gathered: false,
        };
      });
    }
    if (itemsToSend.length === 0) return;

    setSending(true);
    try {
      await onCreateServeOrder({
        senderName: senderName.trim() || actorName || 'Vendeur',
        customerLabel: customerLabel.trim() || 'Client comptoir',
        destination,
        courierOrCounterNote: courierOrCounterNote.trim(),
        rawRequestText: requestText.trim(),
        items: itemsToSend.slice(0, 50),
      });
      setDraftItems([]);
      setRequestText('');
      setCustomerLabel('');
      setCourierOrCounterNote('');
      setBanner({
        type: 'success',
        text: 'Commande envoyée en temps réel à tous les téléphones connectés !',
      });
      if (canViewOrders) setActiveTab('board');
    } catch (err) {
      setBanner({
        type: 'error',
        text:
          err instanceof Error
            ? err.message
            : 'Envoi impossible pour le moment. Vérifiez votre connexion.',
      });
    } finally {
      setSending(false);
    }
  };

  const handleInvoiceServeOrder = (order: ServeOrder) => {
    if (!onConvertServeToInvoice) return;
    const cartItems: CartItem[] = [];
    for (const item of order.items) {
      const matched = item.productId
        ? products.find((p) => p.id === item.productId)
        : products.find(
            (p) => p.name.toLowerCase() === item.name.trim().toLowerCase()
          );
      if (matched) {
        cartItems.push({
          lineId: `from-srv-${order.id}-${matched.id}-${Math.random()
            .toString(36)
            .slice(2, 6)}`,
          productId: matched.id,
          name: matched.name,
          quantity: item.quantity,
          unitPrice: item.unitPrice ?? matched.unitPrice,
          costPrice: item.costPrice ?? matched.costPrice,
          unit: item.unit || matched.unit,
          stockFactor: 1,
          iconKey: matched.iconKey,
          photoDataUrl: matched.photoDataUrl,
        });
      }
    }
    if (cartItems.length === 0) {
      setBanner({
        type: 'error',
        text: 'Aucun article de ce bon n’est encore dans votre catalogue enregistré.',
      });
      return;
    }
    onConvertServeToInvoice(order, cartItems);
  };

  const runAction = async (
    orderId: string,
    fn: () => Promise<void>,
    successMsg?: string
  ) => {
    setBusyOrderId(orderId);
    try {
      await fn();
      if (successMsg) setBanner({ type: 'success', text: successMsg });
    } catch (err) {
      setBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'Action refusée.',
      });
    } finally {
      setBusyOrderId(null);
    }
  };

  // Partition orders cleanly:
  // 1) pendingOrders: visible to ALL phones until ONE phone taps "Reçu"
  // 2) claimedOrders: ONLY visible to the claiming phone (or Manager supervising)
  // 3) preparedOrders: ready for Facturier or Livreur ("Livré")
  // 4) deliveredOrders: completed
  const queues = useMemo(() => {
    const pending = serveOrders.filter((o) => o.status === 'pending');
    const mine = serveOrders.filter(
      (o) =>
        o.status === 'claimed' &&
        (isManager || o.claimedByDeviceId === actorId)
    );
    const prepared = serveOrders.filter((o) => o.status === 'prepared');
    const delivered = serveOrders.filter((o) => o.status === 'delivered');
    return { pending, mine, prepared, delivered };
  }, [serveOrders, isManager, actorId]);

  const displayedOrders = queues[boardFilter];

  return (
    <div className="space-y-6">
      {/* Header + Internet Requirement + Sub-Tabs */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4">
        <div>
          <h2 className="font-display text-xl font-bold text-slate-900">
            SERVIR · Flux Temps Réel Boutique &amp; Téléphones
          </h2>
          <p className="text-xs text-slate-500">
            {isOnline
              ? 'Connecté en temps réel · Reçu exclusif → Préparé → Livré'
              : 'Hors ligne — La fonctionnalité SERVIR nécessite Internet pour communiquer entre les téléphones'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 p-1">
          {canViewOrders && (
            <button
              type="button"
              onClick={() => setActiveTab('board')}
              className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs sm:text-sm font-bold transition-colors whitespace-nowrap cursor-pointer ${
                activeTab === 'board'
                  ? 'bg-emerald-700 text-white'
                  : 'text-slate-700 hover:bg-white'
              }`}
            >
              <PackageCheck className="h-4 w-4 shrink-0" />
              <span>Commandes ({queues.pending.length} dispo)</span>
            </button>
          )}
          {canSend && (
            <button
              type="button"
              onClick={() => setActiveTab('send')}
              className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs sm:text-sm font-bold transition-colors whitespace-nowrap cursor-pointer ${
                activeTab === 'send'
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-700 hover:bg-white'
              }`}
            >
              <ShoppingBasket className="h-4 w-4 shrink-0" />
              <span>Envoyer commande</span>
            </button>
          )}
          {isManager && (
            <button
              type="button"
              onClick={() => setActiveTab('phones')}
              className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs sm:text-sm font-bold transition-colors whitespace-nowrap cursor-pointer ${
                activeTab === 'phones'
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-700 hover:bg-white'
              }`}
            >
              <Smartphone className="h-4 w-4 shrink-0" />
              <span>Téléphones ({collaborators.length})</span>
            </button>
          )}
        </div>
      </div>

      {!isOnline && (
        <div className="flex items-center gap-2.5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs font-semibold text-amber-900">
          <WifiOff className="h-4 w-4 shrink-0" />
          <span>
            Internet requis pour SERVIR : reconnectez-vous pour envoyer ou recevoir les commandes entre téléphones.
          </span>
        </div>
      )}

      {banner && (
        <div
          className={`flex items-center justify-between gap-2 rounded-xl border px-4 py-3 text-xs font-semibold ${
            banner.type === 'success'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
              : banner.type === 'error'
                ? 'border-red-200 bg-red-50 text-red-900'
                : 'border-amber-200 bg-amber-50 text-amber-900'
          }`}
        >
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{banner.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setBanner(null)}
            className="p-0.5 opacity-60 hover:opacity-100 cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* TAB 1: Real-time Orders Board */}
      {activeTab === 'board' && canViewOrders && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-slate-200 bg-white p-1.5">
            {(
              [
                {
                  id: 'pending',
                  label: `Nouvelles reçues (${queues.pending.length})`,
                },
                {
                  id: 'mine',
                  label: `En rassemblement (${queues.mine.length})`,
                },
                {
                  id: 'prepared',
                  label: `Préparées / À livrer (${queues.prepared.length})`,
                },
                {
                  id: 'delivered',
                  label: `Livrées (${queues.delivered.length})`,
                },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setBoardFilter(tab.id)}
                className={`rounded-lg px-3.5 py-2 text-xs font-bold transition-colors whitespace-nowrap cursor-pointer ${
                  boardFilter === tab.id
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {displayedOrders.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center space-y-2">
              <ClipboardCheck className="mx-auto h-10 w-10 text-slate-300" />
              <p className="text-sm font-bold text-slate-900">
                {boardFilter === 'pending'
                  ? 'Aucune nouvelle commande en attente'
                  : boardFilter === 'mine'
                    ? 'Aucune commande en cours de rassemblement'
                    : boardFilter === 'prepared'
                      ? 'Aucune commande préparée en attente de livraison'
                      : 'Aucune commande livrée pour le moment'}
              </p>
              <p className="text-xs text-slate-500 max-w-md mx-auto">
                {boardFilter === 'pending'
                  ? 'Dès que le facturier envoie une facture ou demande client, elle apparaît ici sur tous les téléphones connectés. Le premier qui appuie sur « Reçu » la prend en charge.'
                  : 'Utilisez les onglets ci-dessus pour suivre l’avancement des commandes.'}
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {displayedOrders.map((order) => {
                const gatheredCount = order.items.filter((i) => i.gathered).length;
                const isBusy = busyOrderId === order.id;

                return (
                  <div
                    key={order.id}
                    className={`rounded-2xl border bg-white p-5 space-y-4 ${
                      order.status === 'pending'
                        ? 'border-amber-300'
                        : order.status === 'prepared'
                          ? 'border-emerald-400'
                          : 'border-slate-200'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-3">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          <span className="font-mono font-bold text-slate-900">
                            {order.orderNumber}
                          </span>
                          {order.invoiceNumber && (
                            <>
                              <span className="text-slate-300" aria-hidden="true">
                                ·
                              </span>
                              <span className="font-mono font-bold text-emerald-700">
                                Facture {order.invoiceNumber}
                              </span>
                            </>
                          )}
                          <span className="text-slate-300" aria-hidden="true">
                            ·
                          </span>
                          <span className="font-bold text-slate-700">
                            {order.destination === 'livreur'
                              ? 'Pour Livreur'
                              : 'Pour Facturier'}
                          </span>
                        </div>
                        <h3 className="mt-1 text-base font-bold text-slate-900 truncate">
                          {order.customerLabel}
                        </h3>
                        <p className="text-xs text-slate-500">
                          Envoyé par {order.senderName} ·{' '}
                          {formatDateTime(order.createdAt)}
                        </p>
                        {order.courierOrCounterNote && (
                          <p className="mt-1 text-xs font-medium text-slate-700">
                            Note / Adresse : {order.courierOrCounterNote}
                          </p>
                        )}
                        {order.claimedByName && (
                          <p className="mt-1 text-[11px] font-semibold text-emerald-700">
                            Pris en charge (« Reçu ») par {order.claimedByName}
                          </p>
                        )}
                        {order.preparedByName && (
                          <p className="text-[11px] font-semibold text-slate-700">
                            Préparé par {order.preparedByName}
                          </p>
                        )}
                        {order.deliveredByName && (
                          <p className="text-[11px] font-bold text-emerald-700">
                            Livré par {order.deliveredByName}
                          </p>
                        )}
                      </div>

                      <div className="text-right shrink-0">
                        <span className="font-mono text-xs font-bold text-slate-700 tabular-nums">
                          {gatheredCount}/{order.items.length}
                        </span>
                        {canViewInvoices &&
                          typeof order.totalAmount === 'number' && (
                            <p className="mt-1 font-mono text-sm font-extrabold text-slate-900 tabular-nums">
                              {formatMoney(
                                order.totalAmount,
                                order.currencyLabel || settings.currency
                              )}
                            </p>
                          )}
                      </div>
                    </div>

                    {/* Items list (interactive checkboxes during 'claimed') */}
                    <div className="space-y-1.5 max-h-64 overflow-y-auto">
                      {order.items.map((item, idx) => {
                        const canCheckItem =
                          order.status === 'claimed' && canPrepare;
                        if (canCheckItem) {
                          return (
                            <button
                              key={item.lineId}
                              type="button"
                              disabled={isBusy}
                              onClick={() =>
                                void runAction(order.id, () =>
                                  onToggleServeItemGathered(
                                    order.id,
                                    item.lineId
                                  )
                                )
                              }
                              className={`w-full flex items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-left text-xs transition-colors cursor-pointer ${
                                item.gathered
                                  ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                                  : 'border-slate-200 bg-slate-50 text-slate-900 hover:bg-slate-100'
                              }`}
                            >
                              <div className="flex items-center gap-2.5 min-w-0">
                                <span
                                  className={`flex h-5 w-5 items-center justify-center rounded border shrink-0 ${
                                    item.gathered
                                      ? 'border-emerald-700 bg-emerald-700 text-white'
                                      : 'border-slate-300 bg-white'
                                  }`}
                                >
                                  {item.gathered && (
                                    <Check className="h-3.5 w-3.5" />
                                  )}
                                </span>
                                <span
                                  className={`font-semibold ${
                                    item.gathered ? 'line-through opacity-80' : ''
                                  }`}
                                >
                                  #{idx + 1} · {item.quantity} {item.unit} —{' '}
                                  {item.name}
                                </span>
                              </div>
                            </button>
                          );
                        }
                        return (
                          <div
                            key={item.lineId}
                            className="flex items-center justify-between gap-2 rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-800"
                          >
                            <span className="font-semibold">
                              #{idx + 1} · {item.quantity} {item.unit} —{' '}
                              {item.name}
                            </span>
                            {canViewInvoices && item.unitPrice ? (
                              <span className="font-mono text-slate-500 tabular-nums shrink-0">
                                {formatMoney(
                                  item.quantity * item.unitPrice,
                                  order.currencyLabel || settings.currency
                                )}
                              </span>
                            ) : null}
                          </div>
                        );
                      })}
                    </div>

                    {/* Workflow Action Buttons */}
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      {order.status === 'pending' && canClaim && (
                        <button
                          type="button"
                          disabled={isBusy || !isOnline}
                          onClick={() =>
                            void runAction(
                              order.id,
                              () => onClaimServeOrder(order.id),
                              'Commande prise en charge ! Elle a disparu des autres téléphones.'
                            ).then(() => setBoardFilter('mine'))
                          }
                          className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-700 py-3 px-4 text-xs font-bold text-white hover:bg-emerald-800 disabled:opacity-40 cursor-pointer"
                        >
                          <Hand className="h-4 w-4" />
                          <span>
                            {isBusy
                              ? 'Validation...'
                              : 'Reçu (Prendre la commande)'}
                          </span>
                        </button>
                      )}

                      {order.status === 'claimed' && canPrepare && (
                        <button
                          type="button"
                          disabled={isBusy || !isOnline}
                          onClick={() =>
                            void runAction(
                              order.id,
                              () => onPrepareServeOrder(order.id),
                              'Commande marquée Préparée !'
                            ).then(() => setBoardFilter('prepared'))
                          }
                          className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl bg-slate-900 py-3 px-4 text-xs font-bold text-white hover:bg-emerald-700 disabled:opacity-40 cursor-pointer"
                        >
                          <PackageCheck className="h-4 w-4" />
                          <span>
                            {isBusy
                              ? 'Validation...'
                              : 'Préparer / Colis prêt'}
                          </span>
                        </button>
                      )}

                      {order.status === 'prepared' && canDeliver && (
                        <button
                          type="button"
                          disabled={isBusy || !isOnline}
                          onClick={() =>
                            void runAction(
                              order.id,
                              () => onDeliverServeOrder(order.id),
                              'Commande cochée Livrée !'
                            )
                          }
                          className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-700 py-3 px-4 text-xs font-bold text-white hover:bg-emerald-800 disabled:opacity-40 cursor-pointer"
                        >
                          <CheckCircle2 className="h-4 w-4" />
                          <span>{isBusy ? 'Validation...' : 'Cocher Livré'}</span>
                        </button>
                      )}

                      {isManager &&
                        onConvertServeToInvoice &&
                        !order.invoiceNumber &&
                        order.status !== 'delivered' && (
                          <button
                            type="button"
                            onClick={() => handleInvoiceServeOrder(order)}
                            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-xs font-bold text-slate-800 hover:bg-slate-50 cursor-pointer"
                          >
                            <Receipt className="h-3.5 w-3.5 text-emerald-700" />
                            <span>Facturer</span>
                          </button>
                        )}

                      {isManager && onDeleteServeOrder && (
                        <button
                          type="button"
                          onClick={() =>
                            void runAction(order.id, () =>
                              onDeleteServeOrder(order.id)
                            )
                          }
                          className="rounded-xl border border-slate-200 bg-white p-2.5 text-slate-400 hover:text-red-600 cursor-pointer"
                          aria-label="Supprimer cette commande"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: Send New Command / Delivery Need */}
      {activeTab === 'send' && canSend && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
          <div className="xl:col-span-7 space-y-5">
            <section className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h3 className="text-base font-bold text-slate-900">
                    Envoyer une commande ou un besoin aux téléphones connectés
                  </h3>
                  <p className="text-xs text-slate-500">
                    Dictez en vocal, écrivez ou touchez les produits : tous les téléphones autorisés recevront immédiatement la commande.
                  </p>
                </div>
                {canViewOrders && (
                  <button
                    type="button"
                    onClick={() => setActiveTab('board')}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-bold text-red-700 hover:bg-red-600 hover:text-white transition-colors shrink-0 cursor-pointer"
                  >
                    <span>Retour</span>
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Expéditeur
                  </label>
                  <input
                    type="text"
                    maxLength={100}
                    value={senderName}
                    onChange={(e) => setSenderName(e.target.value)}
                    placeholder="Votre nom"
                    className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 focus:border-emerald-600 focus:bg-white focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Client / Repère
                  </label>
                  <input
                    type="text"
                    maxLength={120}
                    list="servir-customers-list"
                    value={customerLabel}
                    onChange={(e) => setCustomerLabel(e.target.value)}
                    placeholder="Nom du client ou comptoir"
                    className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 focus:border-emerald-600 focus:bg-white focus:outline-none"
                  />
                  <datalist id="servir-customers-list">
                    {customers.map((c) => (
                      <option key={c.id} value={c.name} />
                    ))}
                  </datalist>
                </div>
              </div>

              <div className="space-y-2">
                <textarea
                  rows={2}
                  maxLength={1000}
                  value={requestText}
                  onChange={(e) => setRequestText(e.target.value)}
                  placeholder='Ex : "24 pièces jumbo crevette, 2 paquets jumbo, 6 cartons sardine..."'
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 focus:border-emerald-600 focus:bg-white focus:outline-none"
                />
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={toggleSpeechDictation}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-bold transition-colors whitespace-nowrap cursor-pointer ${
                      isListening
                        ? 'bg-red-600 text-white'
                        : 'bg-emerald-700 text-white hover:bg-emerald-800'
                    }`}
                  >
                    {isListening ? (
                      <>
                        <MicOff className="h-3.5 w-3.5" />
                        <span>Arrêter dictée</span>
                      </>
                    ) : (
                      <>
                        <Mic className="h-3.5 w-3.5" />
                        <span>Dicter demande</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={toggleAudioRecording}
                    disabled={isProcessingAudio}
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold whitespace-nowrap cursor-pointer ${
                      isRecordingAudio
                        ? 'border-red-300 bg-red-600 text-white'
                        : 'border-slate-300 bg-slate-50 text-slate-800 hover:bg-slate-100'
                    }`}
                  >
                    <Radio className="h-3.5 w-3.5" />
                    <span>
                      {isProcessingAudio
                        ? 'Transcription...'
                        : isRecordingAudio
                          ? 'Valider audio'
                          : 'Audio micro'}
                    </span>
                  </button>

                  <button
                    type="button"
                    disabled={!requestText.trim() || isParsingAI}
                    onClick={() => void handleParseDraft(requestText, false)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-bold text-white hover:bg-slate-800 disabled:opacity-40 whitespace-nowrap cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>{isParsingAI ? 'Analyse...' : 'Extraire'}</span>
                  </button>

                  {isOnline && requestText.trim() && (
                    <button
                      type="button"
                      disabled={isParsingAI}
                      onClick={() => void handleParseDraft(requestText, true)}
                      className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 disabled:opacity-40 whitespace-nowrap cursor-pointer"
                    >
                      <Sparkles className="h-3.5 w-3.5" />
                      <span>IA</span>
                    </button>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 border-t border-slate-100 pt-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Destination finale :
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setDestination('facturier')}
                      className={`inline-flex items-center justify-center gap-1.5 rounded-lg border py-2 text-xs font-bold cursor-pointer ${
                        destination === 'facturier'
                          ? 'border-slate-900 bg-slate-900 text-white'
                          : 'border-slate-200 bg-white text-slate-700'
                      }`}
                    >
                      <Store className="h-3.5 w-3.5" />
                      <span>Facturier</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setDestination('livreur')}
                      className={`inline-flex items-center justify-center gap-1.5 rounded-lg border py-2 text-xs font-bold cursor-pointer ${
                        destination === 'livreur'
                          ? 'border-emerald-700 bg-emerald-700 text-white'
                          : 'border-slate-200 bg-white text-slate-700'
                      }`}
                    >
                      <Truck className="h-3.5 w-3.5" />
                      <span>Livreur</span>
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Adresse livraison / Note
                  </label>
                  <input
                    type="text"
                    maxLength={250}
                    value={courierOrCounterNote}
                    onChange={(e) => setCourierOrCounterNote(e.target.value)}
                    placeholder="Quartier, référence ou guichet..."
                    className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 focus:border-emerald-600 focus:bg-white focus:outline-none"
                  />
                </div>
              </div>

              {products.length > 0 && (
                <div className="border-t border-slate-100 pt-3 space-y-2">
                  <p className="text-xs font-semibold text-slate-700">
                    Catalogue ({products.length}) :
                  </p>
                  <div className="flex flex-wrap gap-1.5 max-h-32 overflow-y-auto">
                    {products.slice(0, 24).map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => handleQuickAddProduct(p)}
                        className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-800 hover:border-emerald-500 hover:bg-emerald-50 cursor-pointer"
                      >
                        + {p.name} ({p.unit})
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </section>
          </div>

          <section className="xl:col-span-5 rounded-2xl border border-slate-200 bg-white p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">
                Panier à diffuser ({draftItems.length} ligne(s))
              </h3>
              {draftItems.length > 0 && (
                <button
                  type="button"
                  onClick={() => setDraftItems([])}
                  className="text-xs font-semibold text-red-700 hover:underline cursor-pointer"
                >
                  Vider
                </button>
              )}
            </div>

            {draftItems.length === 0 ? (
              <p className="text-xs text-slate-500 py-3">
                Ajoutez des produits ci-contre puis cliquez sur « Envoyer aux téléphones ».
              </p>
            ) : (
              <div className="divide-y divide-slate-100 max-h-64 overflow-y-auto">
                {draftItems.map((it, idx) => (
                  <div
                    key={it.lineId}
                    className="flex items-center justify-between gap-2 py-2 text-xs"
                  >
                    <span className="font-semibold text-slate-900">
                      <span className="font-mono text-emerald-700 mr-1.5">
                        #{idx + 1}
                      </span>
                      {it.quantity} {it.unit} · {it.name}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setDraftItems((prev) =>
                          prev.filter((d) => d.lineId !== it.lineId)
                        )
                      }
                      className="p-1 text-slate-400 hover:text-red-600 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}

            <button
              type="button"
              disabled={
                sending ||
                !isOnline ||
                (draftItems.length === 0 && !requestText.trim())
              }
              onClick={() => void handleSendToPhones()}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-700 py-3.5 px-5 text-sm font-bold text-white hover:bg-emerald-800 disabled:opacity-40 cursor-pointer"
            >
              <Send className="h-4 w-4" />
              <span>
                {sending
                  ? 'Diffusion en cours...'
                  : 'Envoyer aux téléphones connectés'}
              </span>
            </button>
          </section>
        </div>
      )}

      {/* TAB 3: Manager Collaborators & QR Configuration */}
      {activeTab === 'phones' &&
        isManager &&
        onCreateCollaborator &&
        onUpdateCollaborator &&
        onRegenerateCollaboratorCode &&
        onDeleteCollaborator && (
          <div className="space-y-4">
            {canViewOrders && (
              <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-white px-4 py-2.5">
                <span className="text-xs font-bold text-slate-700">
                  Configuration des téléphones collaborateurs (QR &amp; Code)
                </span>
                <button
                  type="button"
                  onClick={() => setActiveTab('board')}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-bold text-red-700 hover:bg-red-600 hover:text-white transition-colors cursor-pointer"
                >
                  <span>Retour aux commandes</span>
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            )}
            <CollaboratorManagerPanel
              shopId={shopId}
              settings={settings}
              devices={collaborators}
              isOnline={isOnline}
              onCreateDevice={onCreateCollaborator}
              onUpdateDevice={onUpdateCollaborator}
              onRegenerateCode={onRegenerateCollaboratorCode}
              onDeleteDevice={onDeleteCollaborator}
            />
          </div>
        )}
    </div>
  );
};
