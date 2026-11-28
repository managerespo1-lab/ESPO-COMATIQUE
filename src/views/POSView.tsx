import {
  AlertTriangle,
  Banknote,
  CheckCircle2,
  CreditCard,
  Mic,
  MicOff,
  Minus,
  PackagePlus,
  Plus,
  Radio,
  ScanBarcode,
  Search,
  ShoppingBag,
  Smartphone,
  Sparkles,
  Store,
  Trash2,
  Truck,
  UserPlus,
  X,
} from 'lucide-react';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BarcodeScannerModal } from '../components/BarcodeScannerModal';
import { ProductIconBadge } from '../components/ProductIcon';
import { useOnlineStatus } from '../hooks/usePWAInstall';
import { useVoiceInput } from '../hooks/useVoiceInput';
import type {
  CartItem,
  CompanySettings,
  Customer,
  DeliveryMode,
  PaymentMethod,
  Product,
} from '../types';
import { formatMoney } from '../utils/invoiceUtils';
import {
  ParsedOrderLine,
  parseAudioOrderWithAI,
  parseOrderLocally,
  parseOrderWithAI,
} from '../utils/voiceOrderParser';

interface POSViewProps {
  products: Product[];
  customers: Customer[];
  settings: CompanySettings;
  initialCartItems?: CartItem[];
  onClearInitialCart?: () => void;
  preselectedCustomerId?: string;
  onClearPreselectedCustomer?: () => void;
  onCompleteSale: (payload: {
    items: CartItem[];
    paymentMethod: PaymentMethod;
    paymentLabel?: string;
    customerId?: string;
    customerName: string;
    customerPhone?: string;
    voiceNote?: string;
    deliveryMode: DeliveryMode;
    deliveryAddress?: string;
    courierName?: string;
    targetMinutes: number;
  }) => void;
  onQuickAddCustomer: (customer: Omit<Customer, 'id' | 'createdAt'>) => Customer;
  onQuickRestockProduct?: (productId: string, delta: number, reason?: string) => void;
  onOpenRegisterProduct?: () => void;
}

export const POSView: React.FC<POSViewProps> = ({
  products,
  customers,
  settings,
  initialCartItems,
  onClearInitialCart,
  preselectedCustomerId,
  onClearPreselectedCustomer,
  onCompleteSale,
  onQuickAddCustomer,
  onQuickRestockProduct,
  onOpenRegisterProduct,
}) => {
  const isOnline = useOnlineStatus();

  const [cart, setCart] = useState<CartItem[]>([]);
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');

  // Voice & Calculator State
  const [voiceInput, setVoiceInput] = useState('');
  const [isParsingAI, setIsParsingAI] = useState(false);
  const [unregisteredItems, setUnregisteredItems] = useState<string[]>([]);
  const [voiceFeedback, setVoiceFeedback] = useState<{
    type: 'success' | 'info' | 'error';
    message: string;
  } | null>(null);

  // Scanner modal
  const [isScannerOpen, setIsScannerOpen] = useState(false);

  // Checkout state
  const [selectedCustomerId, setSelectedCustomerId] = useState<string>('');
  const [showNewCustomerForm, setShowNewCustomerForm] = useState(false);
  const [newCustomerName, setNewCustomerName] = useState('');
  const [newCustomerPhone, setNewCustomerPhone] = useState('');
  const [newCustomerAddress, setNewCustomerAddress] = useState('');

  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('cash');
  const [customPaymentLabel, setCustomPaymentLabel] = useState('');
  const [deliveryMode, setDeliveryMode] = useState<DeliveryMode>('pickup');
  const [deliveryAddress, setDeliveryAddress] = useState('');
  const [courierName, setCourierName] = useState('');
  const [targetMinutes, setTargetMinutes] = useState<number>(20);

  // Merge pre-populated cart lines coming from Scan Auto / QR
  useEffect(() => {
    if (initialCartItems && initialCartItems.length > 0) {
      setCart((prev) => [...prev, ...initialCartItems]);
      onClearInitialCart?.();
    }
  }, [initialCartItems, onClearInitialCart]);

  // Sync preselected customer
  useEffect(() => {
    if (preselectedCustomerId) {
      setSelectedCustomerId(preselectedCustomerId);
      const found = customers.find((c) => c.id === preselectedCustomerId);
      if (found?.address) {
        setDeliveryAddress(found.address);
      }
      onClearPreselectedCustomer?.();
    }
  }, [preselectedCustomerId, customers, onClearPreselectedCustomer]);

  const addProductToCart = useCallback(
    (
      product: Product,
      qty = 1,
      overrideUnit?: {
        unit: string;
        unitPrice: number;
        costPrice: number;
        stockFactor: number;
      }
    ) => {
      if (product.stock <= 0) {
        setVoiceFeedback({
          type: 'error',
          message: `${product.name} a un stock de 0. Réapprovisionnez avec "+10 Stock" avant de facturer.`,
        });
        return 0;
      }

      const chosenUnit = overrideUnit?.unit || product.unit;
      const chosenPrice = overrideUnit?.unitPrice ?? product.unitPrice;
      const chosenCost = overrideUnit?.costPrice ?? product.costPrice;
      const factor = Math.max(1, overrideUnit?.stockFactor || 1);

      let nextQty = qty;
      setCart((prev) => {
        const existing = prev.find(
          (c) => c.productId === product.id && c.unit === chosenUnit
        );
        if (existing) {
          const maxQtyAllowed = Math.floor(product.stock / factor) || product.stock;
          const capped = Math.min(maxQtyAllowed, existing.quantity + qty);
          nextQty = capped;
          return prev.map((c) =>
            c.lineId === existing.lineId ? { ...c, quantity: capped } : c
          );
        }
        const maxQtyAllowed = Math.floor(product.stock / factor) || product.stock;
        const capped = Math.min(maxQtyAllowed, qty);
        nextQty = capped;
        return [
          ...prev,
          {
            lineId: `${product.id}-${chosenUnit}-${Date.now()}`,
            productId: product.id,
            name: product.name,
            quantity: capped,
            unitPrice: chosenPrice,
            costPrice: chosenCost,
            unit: chosenUnit,
            stockFactor: factor,
            iconKey: product.iconKey,
            photoDataUrl: product.photoDataUrl,
          },
        ];
      });
      return nextQty;
    },
    []
  );

  const addProductRef = useRef(addProductToCart);
  addProductRef.current = addProductToCart;

  // USB/Bluetooth hardware barcode scanner listener
  useEffect(() => {
    let buffer = '';
    let lastKeyTime = 0;

    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isInput =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT');
      if (isInput || isScannerOpen) return;

      const now = Date.now();
      if (now - lastKeyTime > 80) {
        buffer = '';
      }
      lastKeyTime = now;

      if (e.key === 'Enter' && buffer.length >= 4) {
        const matched = products.find((p) => p.barcode === buffer.trim());
        if (matched) {
          addProductRef.current(matched, 1);
          setVoiceFeedback({
            type: 'success',
            message: `Code-barres détecté : +1 ${matched.name}`,
          });
        }
        buffer = '';
      } else if (/^[0-9a-zA-Z]$/.test(e.key)) {
        buffer += e.key;
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [products, isScannerOpen]);

  const availableCategories = useMemo(() => {
    const set = new Set<string>();
    for (const p of products) {
      if (p.category) set.add(p.category);
    }
    return ['all', ...Array.from(set)];
  }, [products]);

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return products.filter((p) => {
      const catOk = categoryFilter === 'all' || p.category === categoryFilter;
      if (!catOk) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.barcode.toLowerCase().includes(q) ||
        p.aliases.some((a) => a.toLowerCase().includes(q))
      );
    });
  }, [products, categoryFilter, searchQuery]);

  const cartQtyMap = useMemo(() => {
    const map = new Map<string, number>();
    for (const item of cart) {
      if (item.productId) {
        const factor = item.stockFactor || 1;
        map.set(
          item.productId,
          (map.get(item.productId) || 0) + item.quantity * factor
        );
      }
    }
    return map;
  }, [cart]);

  const totals = useMemo(() => {
    let amount = 0;
    let cost = 0;
    let count = 0;
    for (const item of cart) {
      amount += item.unitPrice * item.quantity;
      cost += item.costPrice * item.quantity;
      count += item.quantity;
    }
    return {
      amount,
      cost,
      profit: amount - cost,
      count,
    };
  }, [cart]);

  const updateCartLineQty = (lineId: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((item) => {
          if (item.lineId !== lineId) return item;
          const next = Number((item.quantity + delta).toFixed(2));
          if (next <= 0) return null;
          if (item.productId) {
            const prod = products.find((p) => p.id === item.productId);
            const factor = item.stockFactor || 1;
            const maxAllowed = prod ? Math.floor(prod.stock / factor) || prod.stock : next;
            if (prod && prod.stock > 0 && next > maxAllowed) {
              setVoiceFeedback({
                type: 'info',
                message: `Stock disponible limité à ${prod.stock} ${prod.unit} pour ${prod.name}.`,
              });
              return { ...item, quantity: maxAllowed };
            }
          }
          return { ...item, quantity: next };
        })
        .filter((x): x is CartItem => x !== null)
    );
  };

  const setCartLineExactQty = (lineId: string, rawQty: number) => {
    const next = Math.max(0.1, rawQty);
    setCart((prev) =>
      prev.map((item) => (item.lineId === lineId ? { ...item, quantity: next } : item))
    );
  };

  const commitRegisteredItemsToInvoice = useCallback(
    (
      itemsToCommit: ParsedOrderLine[],
      unregistered: string[],
      sourceLabel: string,
      deliveryFlag?: boolean,
      addr?: string,
      custName?: string
    ) => {
      setUnregisteredItems(unregistered);

      if (itemsToCommit.length > 0) {
        setCart((prev) => {
          const next = [...prev];
          for (const parsed of itemsToCommit) {
            const factor = parsed.stockFactor || 1;
            const maxAllowed =
              parsed.product.stock > 0
                ? Math.max(
                    0.1,
                    Math.floor(parsed.product.stock / factor) || parsed.product.stock
                  )
                : parsed.quantity;
            const idx = next.findIndex(
              (c) =>
                c.productId === parsed.product.id && c.unit === parsed.unit
            );
            if (idx >= 0) {
              const capped = Math.min(
                maxAllowed,
                next[idx].quantity + parsed.quantity
              );
              next[idx] = { ...next[idx], quantity: capped };
            } else {
              next.push({
                lineId: `${parsed.product.id}-${parsed.unit}-${Date.now()}-${Math.random()}`,
                productId: parsed.product.id,
                name: parsed.product.name,
                quantity:
                  parsed.product.stock > 0
                    ? Math.min(maxAllowed, parsed.quantity)
                    : parsed.quantity,
                unitPrice: parsed.unitPrice,
                costPrice: parsed.costPrice,
                unit: parsed.unit,
                stockFactor: factor,
                iconKey: parsed.product.iconKey,
                photoDataUrl: parsed.product.photoDataUrl,
              });
            }
          }
          return next;
        });

        if (deliveryFlag) {
          setDeliveryMode('delivery');
          if (addr) setDeliveryAddress(addr);
        }

        if (custName) {
          const matchCust = customers.find((c) =>
            c.name.toLowerCase().includes(custName.toLowerCase())
          );
          if (matchCust) {
            setSelectedCustomerId(matchCust.id);
            if (matchCust.address && !addr) setDeliveryAddress(matchCust.address);
          }
        }

        const summary = itemsToCommit
          .map((i) => `${i.quantity} ${i.unit} · ${i.matchedName}`)
          .join(' + ');
        setVoiceFeedback({
          type: 'success',
          message: `${sourceLabel} ajouté à la facture : ${summary}`,
        });
      } else if (unregistered.length > 0) {
        setVoiceFeedback({
          type: 'error',
          message: `Impossible de facturer : ces produits ne sont pas enregistrés (${unregistered.join(', ')}). Enregistrez-les d’abord dans votre catalogue.`,
        });
      } else {
        setVoiceFeedback({
          type: 'error',
          message:
            'Aucun produit enregistré reconnu. La facture est basée uniquement sur vos produits enregistrés.',
        });
      }
    },
    [customers]
  );

  const applyParsedOrder = useCallback(
    (inputText: string, preferAI = false) => {
      const trimmed = inputText.trim();
      if (!trimmed) return;

      if (products.length === 0) {
        setUnregisteredItems([trimmed]);
        setVoiceFeedback({
          type: 'error',
          message:
            'Votre catalogue est vide : la facture doit être basée sur des produits enregistrés. Ajoutez d’abord vos produits.',
        });
        return;
      }

      const localResult = parseOrderLocally(trimmed, products);

      if (
        (!preferAI &&
          localResult.unregisteredSegments.length === 0 &&
          localResult.items.length > 0) ||
        !isOnline
      ) {
        commitRegisteredItemsToInvoice(
          localResult.items,
          localResult.unregisteredSegments,
          'Facture vocale',
          localResult.deliveryRequested,
          localResult.deliveryAddress,
          localResult.customerName
        );
        return;
      }

      setIsParsingAI(true);
      parseOrderWithAI(trimmed, products)
        .then((aiResult) => {
          commitRegisteredItemsToInvoice(
            aiResult.items,
            aiResult.unregisteredSegments,
            'Analyse vocale IA',
            aiResult.deliveryRequested,
            aiResult.deliveryAddress,
            aiResult.customerName
          );
        })
        .catch(() => {
          commitRegisteredItemsToInvoice(
            localResult.items,
            localResult.unregisteredSegments,
            'Facture locale',
            localResult.deliveryRequested
          );
        })
        .finally(() => {
          setIsParsingAI(false);
        });
    },
    [commitRegisteredItemsToInvoice, isOnline, products]
  );

  const {
    isListening,
    isRecordingAudio,
    isProcessingAudio,
    toggleSpeechDictation,
    toggleAudioRecording,
  } = useVoiceInput({
    isOnline,
    continuous: true,
    onInterimText: (text) => setVoiceInput(text),
    onFinalTranscript: (text) => applyParsedOrder(text, false),
    onRecordedAudio: async (audioBase64, mimeType) => {
      if (products.length === 0) {
        setVoiceFeedback({
          type: 'error',
          message:
            'Catalogue vide : enregistrez d’abord vos produits avant de dicter une facture.',
        });
        return;
      }
      const res = await parseAudioOrderWithAI(audioBase64, mimeType, products);
      if (res.transcript) setVoiceInput(res.transcript);
      commitRegisteredItemsToInvoice(
        res.items,
        res.unregisteredSegments,
        'Audio IA',
        res.deliveryRequested,
        res.deliveryAddress,
        res.customerName
      );
    },
    onError: (msg) => setVoiceFeedback({ type: 'error', message: msg }),
  });

  const handleBarcodeDetected = (barcode: string) => {
    const matched = products.find((p) => p.barcode === barcode);
    if (!matched) {
      return { matched: null };
    }
    const existing = cart.find((c) => c.productId === matched.id)?.quantity || 0;
    const newQty = Math.min(matched.stock, existing + 1);
    addProductToCart(matched, 1);
    return { matched, newCartQty: newQty };
  };

  const handleCustomerChange = (id: string) => {
    setSelectedCustomerId(id);
    const cust = customers.find((c) => c.id === id);
    if (cust?.address) {
      setDeliveryAddress(cust.address);
    }
  };

  const handleCreateQuickCustomer = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCustomerName.trim()) return;
    const created = onQuickAddCustomer({
      name: newCustomerName.trim(),
      phone: newCustomerPhone.trim(),
      address: newCustomerAddress.trim(),
      notes: '',
    });
    setSelectedCustomerId(created.id);
    if (created.address) setDeliveryAddress(created.address);
    setNewCustomerName('');
    setNewCustomerPhone('');
    setNewCustomerAddress('');
    setShowNewCustomerForm(false);
  };

  const handleValidateSale = () => {
    if (cart.length === 0) return;
    const selectedCust = customers.find((c) => c.id === selectedCustomerId);
    onCompleteSale({
      items: cart,
      paymentMethod,
      paymentLabel:
        paymentMethod === 'custom'
          ? customPaymentLabel.trim() || 'Paiement personnalisé'
          : undefined,
      customerId: selectedCust?.id,
      customerName: selectedCust?.name || 'Client de passage',
      customerPhone: selectedCust?.phone,
      voiceNote: voiceInput.trim() || undefined,
      deliveryMode,
      deliveryAddress:
        deliveryMode === 'delivery'
          ? deliveryAddress.trim() || selectedCust?.address || 'Livraison locale'
          : undefined,
      courierName:
        deliveryMode === 'delivery'
          ? courierName.trim() || 'Livreur boutique'
          : undefined,
      targetMinutes:
        deliveryMode === 'delivery' ? Math.max(1, targetMinutes || 20) : 0,
    });
    setCart([]);
    setVoiceInput('');
    setCustomPaymentLabel('');
    setUnregisteredItems([]);
    setVoiceFeedback({
      type: 'success',
      message: 'Facture générée · Stock mis à jour instantanément.',
    });
  };

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
      {/* Left/Center: Voice Invoice Calculator & Registered Product Grid */}
      <div className="xl:col-span-8 space-y-5">
        <section className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 space-y-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-lg font-bold text-slate-900">
                Calcul Facture (Basé sur vos produits enregistrés)
              </h2>
              <p className="text-xs text-slate-500">
                Dictez ou écrivez la liste complète du 1er au dernier produit (ex : « 24 pièces jumbo crevette, 2 paquets jumbo »)
              </p>
            </div>
            <button
              type="button"
              onClick={() => setIsScannerOpen(true)}
              className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-xs sm:text-sm font-semibold text-white transition-colors hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ScanBarcode className="h-4 w-4 shrink-0" />
              <span>Scanner code-barres</span>
            </button>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              applyParsedOrder(voiceInput, false);
            }}
            className="flex flex-col sm:flex-row gap-2"
          >
            <button
              type="button"
              onClick={toggleSpeechDictation}
              className={`inline-flex items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                isListening
                  ? 'bg-red-600 text-white hover:bg-red-700'
                  : 'bg-emerald-700 text-white hover:bg-emerald-800'
              }`}
            >
              {isListening ? (
                <>
                  <MicOff className="h-4 w-4 shrink-0" />
                  <span>Arrêter dictée</span>
                </>
              ) : (
                <>
                  <Mic className="h-4 w-4 shrink-0" />
                  <span>Parler</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={toggleAudioRecording}
              disabled={isProcessingAudio}
              title="Enregistrement audio micro haute précision"
              className={`inline-flex items-center justify-center gap-1.5 rounded-xl border px-3.5 py-3 text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                isRecordingAudio
                  ? 'border-red-300 bg-red-600 text-white hover:bg-red-700'
                  : 'border-slate-300 bg-slate-50 text-slate-800 hover:bg-slate-100'
              }`}
            >
              <Radio className="h-4 w-4 shrink-0" />
              <span>
                {isProcessingAudio
                  ? 'Transcription...'
                  : isRecordingAudio
                    ? 'Valider audio'
                    : 'Audio micro'}
              </span>
            </button>

            <div className="relative flex-1">
              <input
                type="text"
                value={voiceInput}
                onChange={(e) => setVoiceInput(e.target.value)}
                placeholder='Ex : "24 pièces jumbo crevette, 2 paquets jumbo, 6 cartons sardine"'
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:bg-white focus:outline-none"
              />
              {voiceInput && (
                <button
                  type="button"
                  onClick={() => setVoiceInput('')}
                  className="absolute right-3 top-1/2 -translate-y-1/2 rounded p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
                  aria-label="Effacer"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>

            <button
              type="submit"
              disabled={!voiceInput.trim() || isParsingAI || isProcessingAudio}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm font-semibold text-slate-900 transition-colors hover:bg-slate-50 disabled:opacity-40 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="h-4 w-4 shrink-0" />
              <span>{isParsingAI ? 'Analyse...' : 'Ajouter'}</span>
            </button>

            {isOnline && voiceInput.trim() && (
              <button
                type="button"
                disabled={isParsingAI}
                onClick={() => applyParsedOrder(voiceInput, true)}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-3 text-sm font-semibold text-emerald-800 transition-colors hover:bg-emerald-100 disabled:opacity-40 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Sparkles className="h-4 w-4 shrink-0" />
                <span>IA</span>
              </button>
            )}
          </form>

          {/* Strict unregistered items warning banner */}
          {unregisteredItems.length > 0 && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs text-amber-950">
              <div className="space-y-0.5">
                <p className="font-bold">
                  Non calculé car non enregistré dans le catalogue :
                </p>
                <p className="font-mono text-amber-900">
                  {unregisteredItems.join(' · ')}
                </p>
              </div>
              {onOpenRegisterProduct && (
                <button
                  type="button"
                  onClick={onOpenRegisterProduct}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-bold text-white hover:bg-slate-800 whitespace-nowrap cursor-pointer"
                >
                  <PackagePlus className="h-3.5 w-3.5" />
                  <span>Enregistrer ce produit</span>
                </button>
              )}
            </div>
          )}

          {voiceFeedback && (
            <div
              className={`flex items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-xs font-medium ${
                voiceFeedback.type === 'success'
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                  : voiceFeedback.type === 'error'
                    ? 'border-red-200 bg-red-50 text-red-900'
                    : 'border-amber-200 bg-amber-50 text-amber-900'
              }`}
            >
              <div className="flex items-center gap-2">
                {voiceFeedback.type === 'error' ? (
                  <AlertTriangle className="h-4 w-4 shrink-0" />
                ) : (
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                )}
                <span>{voiceFeedback.message}</span>
              </div>
              <button
                type="button"
                onClick={() => setVoiceFeedback(null)}
                className="p-0.5 opacity-60 hover:opacity-100 cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}
        </section>

        {/* Category Filter + Search */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-1 overflow-x-auto rounded-lg border border-slate-200 bg-white p-1">
            {availableCategories.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategoryFilter(cat)}
                className={`rounded-md px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  categoryFilter === cat
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                {cat === 'all' ? 'Tout' : cat}
              </button>
            ))}
          </div>

          <div className="relative w-full sm:w-64">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Chercher produit ou code..."
              className="w-full rounded-lg border border-slate-200 bg-white py-2.5 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none"
            />
          </div>
        </div>

        {/* Visual Registered Product Grid */}
        {products.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center space-y-4">
            <ShoppingBag className="mx-auto h-10 w-10 text-slate-300" />
            <div>
              <h3 className="text-base font-bold text-slate-900">
                Aucun produit enregistré pour le moment
              </h3>
              <p className="mt-1 text-sm text-slate-500">
                La facture vocale et tactile fonctionne strictement à partir de vos produits enregistrés (prix, unités, stock).
              </p>
            </div>
            {onOpenRegisterProduct && (
              <button
                type="button"
                onClick={onOpenRegisterProduct}
                className="inline-flex items-center gap-2 rounded-xl bg-emerald-700 px-5 py-3 text-sm font-bold text-white hover:bg-emerald-800 cursor-pointer"
              >
                <PackagePlus className="h-4 w-4" />
                <span>Enregistrer mon premier produit</span>
              </button>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
            {filteredProducts.map((product) => {
              const inCart = cartQtyMap.get(product.id) || 0;
              const remaining = Math.max(0, product.stock - inCart);
              const isOut = product.stock <= 0;
              const isLow = remaining > 0 && remaining <= product.minStock;

              return (
                <div
                  key={product.id}
                  className={`flex flex-col justify-between rounded-xl border bg-white p-4 transition-colors ${
                    inCart > 0
                      ? 'border-emerald-500 ring-1 ring-emerald-500/20'
                      : 'border-slate-200 hover:border-slate-300'
                  }`}
                >
                  <div className="flex items-start gap-3">
                    <ProductIconBadge
                      iconKey={product.iconKey}
                      photoDataUrl={product.photoDataUrl}
                      alt={product.name}
                    />
                    <div className="min-w-0 flex-1">
                      <h3 className="text-sm font-semibold text-slate-900 leading-snug">
                        {product.name}
                      </h3>
                      <div className="mt-1 flex items-center gap-2 text-xs text-slate-500">
                        <span className="font-mono font-semibold text-slate-900 tabular-nums">
                          {formatMoney(product.unitPrice, settings.currency)}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{product.unit}</span>
                      </div>
                      {(product.unitVariants?.length || 0) > 0 && (
                        <div className="mt-2 flex flex-wrap gap-1.5">
                          {product.unitVariants!.map((v) => (
                            <button
                              key={v.id}
                              type="button"
                              disabled={isOut}
                              onClick={() =>
                                addProductToCart(product, 1, {
                                  unit: v.unit,
                                  unitPrice: v.price,
                                  costPrice: v.costPrice,
                                  stockFactor: v.stockFactor,
                                })
                              }
                              className="rounded border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-800 hover:bg-emerald-100 disabled:opacity-40 cursor-pointer"
                            >
                              +1 {v.unit} ({formatMoney(v.price, settings.currency)})
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="mt-4 flex items-center justify-between gap-2 border-t border-slate-100 pt-3">
                    <div className="text-xs font-medium">
                      {isOut ? (
                        <span className="inline-flex items-center gap-1 text-red-700">
                          <AlertTriangle className="h-3.5 w-3.5" />
                          <span>Rupture (0)</span>
                        </span>
                      ) : isLow ? (
                        <span className="inline-flex items-center gap-1 text-amber-700 font-mono tabular-nums">
                          <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                          <span>
                            Critique · {inCart > 0 ? `${product.stock} → ${remaining}` : remaining}
                          </span>
                        </span>
                      ) : (
                        <span className="text-slate-500 font-mono tabular-nums">
                          Stock : {inCart > 0 ? `${product.stock} → ${remaining}` : remaining}
                        </span>
                      )}
                    </div>

                    {isOut && onQuickRestockProduct ? (
                      <button
                        type="button"
                        onClick={() =>
                          onQuickRestockProduct(
                            product.id,
                            10,
                            'Réappro rapide en facturation'
                          )
                        }
                        className="inline-flex h-9 items-center gap-1 rounded-lg border border-amber-300 bg-amber-50 px-3 text-xs font-bold text-amber-900 hover:bg-amber-100 cursor-pointer"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        <span>+10 Stock</span>
                      </button>
                    ) : inCart > 0 ? (
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            const line = cart.find((c) => c.productId === product.id);
                            if (line) updateCartLineQty(line.lineId, -1);
                          }}
                          className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 cursor-pointer"
                        >
                          <Minus className="h-4 w-4" />
                        </button>
                        <span className="w-7 text-center font-mono text-sm font-bold text-emerald-700 tabular-nums">
                          {inCart}
                        </span>
                        <button
                          type="button"
                          disabled={remaining <= 0}
                          onClick={() => addProductToCart(product, 1)}
                          className="flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-700 text-white hover:bg-emerald-800 disabled:opacity-40 cursor-pointer"
                        >
                          <Plus className="h-4 w-4" />
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        disabled={isOut}
                        onClick={() => addProductToCart(product, 1)}
                        className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 text-xs font-semibold text-white transition-colors hover:bg-emerald-700 disabled:opacity-40 cursor-pointer"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        <span>Ajouter</span>
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Right Column: Active Invoice Checkout */}
      <aside className="xl:col-span-4 rounded-2xl border border-slate-200 bg-white overflow-hidden sticky top-6">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <div className="flex items-center gap-2">
            <ShoppingBag className="h-5 w-5 text-emerald-700" />
            <h2 className="text-base font-bold text-slate-900">Facture en cours</h2>
          </div>
          {cart.length > 0 && (
            <button
              type="button"
              onClick={() => setCart([])}
              className="text-xs font-medium text-slate-500 hover:text-red-700 cursor-pointer"
            >
              Vider ({totals.count})
            </button>
          )}
        </div>

        <div className="p-5 space-y-5">
          {/* Customer Selection */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-xs font-semibold text-slate-700">Client</label>
              <button
                type="button"
                onClick={() => setShowNewCustomerForm((v) => !v)}
                className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 hover:text-emerald-800 cursor-pointer"
              >
                <UserPlus className="h-3.5 w-3.5" />
                <span>{showNewCustomerForm ? 'Annuler' : 'Nouveau client'}</span>
              </button>
            </div>

            {showNewCustomerForm ? (
              <form
                onSubmit={handleCreateQuickCustomer}
                className="space-y-2 rounded-lg border border-slate-200 bg-slate-50 p-3"
              >
                <div className="flex items-center justify-between pb-1">
                  <span className="text-[11px] font-bold text-slate-700">
                    Nouveau client rapide
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowNewCustomerForm(false)}
                    className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] font-bold text-red-700 hover:bg-red-100 cursor-pointer"
                    aria-label="Fermer nouveau client"
                  >
                    <span>Fermer</span>
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
                <input
                  type="text"
                  required
                  value={newCustomerName}
                  onChange={(e) => setNewCustomerName(e.target.value)}
                  placeholder="Nom du client"
                  className="w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-xs focus:border-emerald-600 focus:outline-none"
                />
                <input
                  type="tel"
                  value={newCustomerPhone}
                  onChange={(e) => setNewCustomerPhone(e.target.value)}
                  placeholder="Téléphone WhatsApp / SMS"
                  className="w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-xs focus:border-emerald-600 focus:outline-none"
                />
                <input
                  type="text"
                  value={newCustomerAddress}
                  onChange={(e) => setNewCustomerAddress(e.target.value)}
                  placeholder="Adresse / Quartier"
                  className="w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-xs focus:border-emerald-600 focus:outline-none"
                />
                <button
                  type="submit"
                  className="w-full rounded-md bg-slate-900 py-2 text-xs font-semibold text-white hover:bg-slate-800 cursor-pointer"
                >
                  Enregistrer client
                </button>
              </form>
            ) : (
              <select
                value={selectedCustomerId}
                onChange={(e) => handleCustomerChange(e.target.value)}
                className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm text-slate-900 focus:border-emerald-600 focus:bg-white focus:outline-none"
              >
                <option value="">Client de passage (Comptoir)</option>
                {customers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} {c.phone ? `· ${c.phone}` : ''}
                  </option>
                ))}
              </select>
            )}
          </div>

          {/* Cart Items */}
          {cart.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/70 p-6 text-center">
              <ShoppingBag className="mx-auto h-8 w-8 text-slate-300" />
              <p className="mt-2 text-sm font-medium text-slate-700">
                Aucun article dans la facture
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Ajoutez un produit enregistré, scannez un code ou dictez votre commande.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100 max-h-64 overflow-y-auto pr-1">
              {cart.map((item, idx) => (
                <div key={item.lineId} className="py-2.5 space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <p className="truncate text-sm font-semibold text-slate-900">
                      <span className="mr-1.5 font-mono text-xs text-emerald-700 tabular-nums">
                        #{idx + 1}
                      </span>
                      {item.name}
                    </p>
                    <button
                      type="button"
                      onClick={() =>
                        setCart((prev) =>
                          prev.filter((c) => c.lineId !== item.lineId)
                        )
                      }
                      className="rounded p-1 text-slate-400 hover:text-red-600 cursor-pointer"
                      aria-label="Retirer ligne"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => updateCartLineQty(item.lineId, -1)}
                        className="flex h-7 w-7 items-center justify-center rounded border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 cursor-pointer"
                      >
                        <Minus className="h-3.5 w-3.5" />
                      </button>
                      <input
                        type="number"
                        min={0.1}
                        step="any"
                        value={item.quantity}
                        onChange={(e) =>
                          setCartLineExactQty(
                            item.lineId,
                            Number(e.target.value) || 1
                          )
                        }
                        className="w-12 rounded border border-slate-200 px-1 py-1 text-center font-mono text-xs font-bold tabular-nums"
                      />
                      <button
                        type="button"
                        onClick={() => updateCartLineQty(item.lineId, 1)}
                        className="flex h-7 w-7 items-center justify-center rounded border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 cursor-pointer"
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </button>
                      <span className="ml-1 text-[11px] text-slate-500">
                        {item.unit}
                      </span>
                    </div>

                    <span className="font-mono text-xs font-bold text-slate-900 tabular-nums">
                      {formatMoney(item.quantity * item.unitPrice, settings.currency)}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Delivery Mode Toggle */}
          <div className="space-y-2.5 border-t border-slate-200 pt-4">
            <label className="text-xs font-semibold text-slate-700">
              Remise / Livraison
            </label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setDeliveryMode('pickup')}
                className={`flex items-center justify-center gap-2 rounded-lg border px-3 py-2.5 text-xs font-semibold transition-colors cursor-pointer ${
                  deliveryMode === 'pickup'
                    ? 'border-slate-900 bg-slate-900 text-white'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                <Store className="h-4 w-4 shrink-0" />
                <span>Sur place</span>
              </button>
              <button
                type="button"
                onClick={() => setDeliveryMode('delivery')}
                className={`flex items-center justify-center gap-2 rounded-lg border px-3 py-2.5 text-xs font-semibold transition-colors cursor-pointer ${
                  deliveryMode === 'delivery'
                    ? 'border-emerald-700 bg-emerald-700 text-white'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                <Truck className="h-4 w-4 shrink-0" />
                <span>Livraison rapide</span>
              </button>
            </div>

            {deliveryMode === 'delivery' && (
              <div className="space-y-2 rounded-lg border border-slate-200 bg-slate-50 p-3">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold text-slate-700">
                    Détails livraison rapide
                  </span>
                  <button
                    type="button"
                    onClick={() => setDeliveryMode('pickup')}
                    className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] font-bold text-red-700 hover:bg-red-100 cursor-pointer"
                    aria-label="Annuler livraison"
                  >
                    <span>Fermer</span>
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
                <input
                  type="text"
                  value={deliveryAddress}
                  onChange={(e) => setDeliveryAddress(e.target.value)}
                  placeholder="Adresse ou repère de livraison"
                  className="w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-emerald-600 focus:outline-none"
                />
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={courierName}
                    onChange={(e) => setCourierName(e.target.value)}
                    placeholder="Nom du livreur"
                    className="w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-emerald-600 focus:outline-none"
                  />
                  <div className="flex items-center gap-1">
                    <input
                      type="number"
                      min={1}
                      value={targetMinutes}
                      onChange={(e) => setTargetMinutes(Number(e.target.value))}
                      className="w-full rounded-md border border-slate-200 bg-white px-2.5 py-2 text-xs font-mono text-slate-900 focus:border-emerald-600 focus:outline-none"
                      title="Délai objectif (minutes)"
                    />
                    <span className="text-[11px] font-semibold text-slate-500 shrink-0">
                      min
                    </span>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Payment Method (Default or Manual) */}
          <div className="space-y-2">
            <label className="text-xs font-semibold text-slate-700">
              Paiement (par défaut ou manuel)
            </label>
            <div className="grid grid-cols-4 gap-1.5">
              {[
                { id: 'cash' as PaymentMethod, label: 'Espèces', icon: Banknote },
                { id: 'mobile_money' as PaymentMethod, label: 'Mobile', icon: Smartphone },
                { id: 'card' as PaymentMethod, label: 'Carte', icon: CreditCard },
                { id: 'custom' as PaymentMethod, label: 'Manuel', icon: Plus },
              ].map((m) => {
                const Icon = m.icon;
                const active = paymentMethod === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setPaymentMethod(m.id)}
                    className={`flex flex-col items-center justify-center gap-1 rounded-lg border py-2.5 px-1.5 text-[11px] font-semibold transition-colors cursor-pointer ${
                      active
                        ? 'border-slate-900 bg-slate-900 text-white'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <Icon className="h-4 w-4" />
                    <span>{m.label}</span>
                  </button>
                );
              })}
            </div>
            {paymentMethod === 'custom' && (
              <input
                type="text"
                value={customPaymentLabel}
                onChange={(e) => setCustomPaymentLabel(e.target.value)}
                placeholder="Ex : M-Pesa, Airtel Money, Orange Money, Crédit client..."
                className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 focus:border-emerald-600 focus:bg-white focus:outline-none"
              />
            )}
          </div>

          {/* Total & Validate CTA */}
          <div className="border-t border-slate-200 pt-4 space-y-3">
            <div className="flex items-baseline justify-between">
              <span className="text-sm font-medium text-slate-600">
                Total facture
              </span>
              <span className="font-mono text-2xl font-bold text-slate-900 tabular-nums">
                {formatMoney(totals.amount, settings.currency)}
              </span>
            </div>
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>Marge nette estimée</span>
              <span className="font-mono font-semibold text-emerald-700 tabular-nums">
                +{formatMoney(totals.profit, settings.currency)}
              </span>
            </div>

            <button
              type="button"
              disabled={cart.length === 0}
              onClick={handleValidateSale}
              className="w-full rounded-xl bg-emerald-700 py-3.5 px-4 text-sm font-bold text-white transition-colors hover:bg-emerald-800 disabled:opacity-40 cursor-pointer"
            >
              Valider la facture · {formatMoney(totals.amount, settings.currency)}
            </button>
          </div>
        </div>
      </aside>

      <BarcodeScannerModal
        isOpen={isScannerOpen}
        onClose={() => setIsScannerOpen(false)}
        products={products}
        currency={settings.currency}
        onBarcodeDetected={handleBarcodeDetected}
      />
    </div>
  );
};
