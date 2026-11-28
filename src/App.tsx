import { onAuthStateChanged, signInWithPopup, signOut, User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  ArrowLeft,
  ArrowRight,
  BarChart3,
  BookOpen,
  Calculator,
  HandCoins,
  LogOut,
  PackagePlus,
  QrCode,
  Receipt,
  ScanBarcode,
  ShoppingBasket,
  UserPlus,
  X,
} from 'lucide-react';
import React, { useEffect, useMemo, useState } from 'react';
import { BottomNavBar } from './components/BottomNavBar';
import { EspoLogo } from './components/EspoLogo';
import { IntroSplashAnimation } from './components/IntroSplashAnimation';
import { InvoiceModal } from './components/InvoiceModal';
import { LegalAndGuideModal, LegalGuideTab } from './components/LegalAndGuideModal';
import { MarketFeatureVideo30s } from './components/MarketFeatureVideo30s';
import { OfflineBanner, PWAInstallButton } from './components/PWAInstallButton';
import { getSectorById } from './data/sectors';
import {
  auth,
  db as firestoreDb,
  googleProvider,
  handleFirestoreError,
  OperationType,
  testFirestoreConnection,
} from './firebase';
import { usePWAInstall } from './hooks/usePWAInstall';
import {
  formatInvoiceNumber,
  formatServeNumber,
  getEmptyDatabase,
  loadDatabase,
  LocalDatabase,
  saveDatabase,
} from './store/storage';
import type {
  BottomNavTab,
  CartItem,
  CashMovement,
  CollaboratorDevice,
  CollaboratorPermission,
  CollaboratorRole,
  CollaboratorSession,
  CompanySettings,
  Customer,
  DebtPayment,
  DebtRecord,
  DeliveryMode,
  DeliveryStatus,
  HomeFeatureMode,
  LicenseActivationState,
  PaymentMethod,
  Product,
  Sale,
  ServeDestination,
  ServeOrder,
  ServeOrderItem,
  ServeOrderStatus,
  StockMovement,
} from './types';
import { inferCashCurrency, normalizeAppCurrency } from './utils/invoiceUtils';
import { isOwnerAdminEmail } from './utils/licenseValidation';
import { AuthGateView } from './views/AuthGateView';
import { CalculAutoView } from './views/CalculAutoView';
import { CollaboratorPairingView } from './views/CollaboratorPairingView';
import { CollaboratorWorkspaceView } from './views/CollaboratorWorkspaceView';
import { CompanySetupView } from './views/CompanySetupView';
import { CustomersView } from './views/CustomersView';
import { DebtsView } from './views/DebtsView';
import { GestionCommercialeView } from './views/GestionCommercialeView';
import { LicenseActivationView } from './views/LicenseActivationView';
import { POSView } from './views/POSView';
import { ProductRegisterView } from './views/ProductRegisterView';
import { ProfileView } from './views/ProfileView';
import { QRScannerView } from './views/QRScannerView';
import { ScanAutoView } from './views/ScanAutoView';
import { ServirView } from './views/ServirView';

const HOME_FEATURES: {
  id: Exclude<HomeFeatureMode, 'launcher'>;
  title: string;
  subtitle: string;
  icon: React.ComponentType<{ className?: string }>;
  accentClass: string;
}[] = [
  {
    id: 'calcul_auto',
    title: 'Calcul Auto',
    subtitle: 'Calculateur vocal & écrit rapide sur les chiffres (+, -, ×, :) sans facturer',
    icon: Calculator,
    accentClass: 'bg-slate-900 text-white',
  },
  {
    id: 'scan_auto',
    title: 'Scan Auto',
    subtitle: 'Scanner codes-barres et reconnaître les produits par photo en temps réel',
    icon: ScanBarcode,
    accentClass: 'bg-emerald-700 text-white',
  },
  {
    id: 'calcul_facture',
    title: 'Calcul Facture',
    subtitle: 'Facture vocale basée sur vos produits enregistrés, stock & WhatsApp/SMS',
    icon: Receipt,
    accentClass: 'bg-emerald-800 text-white',
  },
  {
    id: 'servir',
    title: 'SERVIR',
    subtitle: 'Vendeur devant client → Chargeur rassemble le panier → Remis au Facturier ou Livreur',
    icon: ShoppingBasket,
    accentClass: 'bg-emerald-700 text-white',
  },
  {
    id: 'scan_qr',
    title: 'Scannage QR & Photo',
    subtitle: 'Scanner dédié aux codes QR, codes-barres, factures et photos de produits',
    icon: QrCode,
    accentClass: 'bg-slate-800 text-white',
  },
  {
    id: 'enregistrer_produit',
    title: 'Enregistrer Produit',
    subtitle: 'Ajouter ou modifier un article avec photo, unités, coût, marge et seuil',
    icon: PackagePlus,
    accentClass: 'bg-emerald-700 text-white',
  },
  {
    id: 'enregistrer_client',
    title: 'Enregistrer Client',
    subtitle: 'Créer des fiches clients et consulter tout leur historique de commandes',
    icon: UserPlus,
    accentClass: 'bg-slate-900 text-white',
  },
  {
    id: 'dettes',
    title: 'Dettes (À recevoir & À devoir)',
    subtitle: 'Créances clients, dettes fournisseurs en USD/CDF, versements & relances WhatsApp',
    icon: HandCoins,
    accentClass: 'bg-emerald-800 text-white',
  },
  {
    id: 'gestion_commerciale',
    title: 'Gestion Commerciale',
    subtitle: 'Caisse initiale USD & CDF, ventes/achats/dépenses app & hors-app, stocks & bilans',
    icon: BarChart3,
    accentClass: 'bg-slate-900 text-white',
  },
];

function sanitizeServeItems(items: ServeOrderItem[]): ServeOrderItem[] {
  return items.slice(0, 50).map((it) => {
    const clean: ServeOrderItem = {
      lineId: String(it.lineId),
      name: String(it.name).slice(0, 120),
      quantity: Number(it.quantity) || 1,
      unit: String(it.unit || 'pièce').slice(0, 40),
      gathered: Boolean(it.gathered),
    };
    if (it.productId) clean.productId = String(it.productId);
    if (typeof it.unitPrice === 'number' && !Number.isNaN(it.unitPrice)) {
      clean.unitPrice = it.unitPrice;
    }
    if (typeof it.costPrice === 'number' && !Number.isNaN(it.costPrice)) {
      clean.costPrice = it.costPrice;
    }
    return clean;
  });
}

function toIsoTimestamp(val: unknown): string {
  if (val instanceof Timestamp) return val.toDate().toISOString();
  if (typeof val === 'string' && val.length > 0) return val;
  return new Date().toISOString();
}

function getInitialPairingParams(): { pair: string; shop: string } | null {
  try {
    const params = new URLSearchParams(window.location.search);
    const pair = params.get('pair')?.trim() || '';
    const shop = params.get('shop')?.trim() || '';
    if (pair && shop) return { pair, shop };
  } catch {
    // Ignore URL parse error
  }
  return null;
}

export default function App() {
  const [collabPairingParams, setCollabPairingParams] = useState<{
    pair: string;
    shop: string;
  } | null>(() => getInitialPairingParams());
  const [collabSession, setCollabSession] =
    useState<CollaboratorSession | null>(null);
  const [showIntro, setShowIntro] = useState(
    () => getInitialPairingParams() === null
  );
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [workspaceReady, setWorkspaceReady] = useState(false);
  const [licenseChecked, setLicenseChecked] = useState(false);
  const [reconfiguringSector, setReconfiguringSector] = useState(false);

  const [db, setDb] = useState<LocalDatabase>(() => getEmptyDatabase());
  const [bottomTab, setBottomTab] = useState<BottomNavTab>('accueil');
  const [activeMode, setActiveMode] = useState<HomeFeatureMode>('launcher');
  const [activeInvoice, setActiveInvoice] = useState<Sale | null>(null);
  const [pendingInvoiceItems, setPendingInvoiceItems] = useState<CartItem[] | undefined>();
  const [preselectedCustomerId, setPreselectedCustomerId] = useState<string | undefined>();
  const [editingProductId, setEditingProductId] = useState<string | undefined>();
  const [legalModalTab, setLegalModalTab] = useState<LegalGuideTab | null>(null);
  const { isInstalled: isPWAInstalled } = usePWAInstall();

  // Test Firestore connection once on boot
  useEffect(() => {
    testFirestoreConnection();
  }, []);

  // Listen to Firebase Google Auth state
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (firebaseUser) => {
      setUser(firebaseUser);
      setAuthReady(true);

      if (!firebaseUser) {
        setWorkspaceReady(false);
        setLicenseChecked(false);
        return;
      }

      const localDb = loadDatabase(
        firebaseUser.uid,
        firebaseUser.displayName || ''
      );
      setDb(localDb);

      const isOwner =
        isOwnerAdminEmail(firebaseUser.email) &&
        firebaseUser.emailVerified !== false;

      const ownerBypassState: LicenseActivationState | undefined = isOwner
        ? {
            activated: true,
            provider: 'owner_admin',
            keyMasked: 'PROPRIÉTAIRE (Sans clé)',
            boundEmail: firebaseUser.email || '',
            activatedAt: new Date().toISOString(),
          }
        : undefined;

      let resolvedLicense: LicenseActivationState | undefined =
        ownerBypassState ?? localDb.license;
      const userDocPath = `users/${firebaseUser.uid}`;
      try {
        const snap = await getDoc(doc(firestoreDb, 'users', firebaseUser.uid));
        if (snap.exists()) {
          const data = snap.data() as Partial<CompanySettings> & {
            licenseActivated?: boolean;
            licenseKeyMasked?: string;
            licenseActivatedAt?: string;
            licenseProvider?: 'whatsapp_manual' | 'mobile_money_api' | 'owner_admin';
            licenseReceipt?: string;
          };
          if (!isOwner && data.licenseActivated && data.licenseReceipt) {
            resolvedLicense = {
              activated: true,
              keyMasked: data.licenseKeyMasked,
              activatedAt: data.licenseActivatedAt,
              provider: data.licenseProvider || 'whatsapp_manual',
              signedReceipt: data.licenseReceipt,
            };
          }
          setDb((prev) => {
            const merged: LocalDatabase = {
              ...prev,
              license: resolvedLicense ?? prev.license,
              settings: {
                ...prev.settings,
                configured: true,
                companyName: data.companyName || prev.settings.companyName,
                sectorId: data.sectorId || prev.settings.sectorId,
                sectorLabel: data.sectorLabel || prev.settings.sectorLabel,
                activityLabel: data.activityLabel || prev.settings.activityLabel,
                ownerName: data.ownerName ?? prev.settings.ownerName,
                phone: data.phone ?? prev.settings.phone,
                address: data.address ?? prev.settings.address,
                taxId: data.taxId ?? prev.settings.taxId,
                currency: normalizeAppCurrency(
                  data.currency || prev.settings.currency
                ),
                receiptFooter: data.receiptFooter ?? prev.settings.receiptFooter,
              },
            };
            saveDatabase(firebaseUser.uid, merged);
            return merged;
          });
        } else if (ownerBypassState) {
          setDb((prev) => {
            const updated = { ...prev, license: ownerBypassState };
            saveDatabase(firebaseUser.uid, updated);
            return updated;
          });
        }
      } catch (err) {
        if (navigator.onLine) {
          const msg = err instanceof Error ? err.message : String(err);
          if (msg.includes('Missing or insufficient permissions')) {
            handleFirestoreError(err, OperationType.GET, userDocPath);
          }
        }
      }

      // Authoritative server verification of license status when online
      if (navigator.onLine) {
        try {
          const idToken = await firebaseUser.getIdToken();
          const headers: Record<string, string> = {
            Authorization: `Bearer ${idToken}`,
          };
          if (resolvedLicense?.signedReceipt) {
            headers['x-license-receipt'] = resolvedLicense.signedReceipt;
          }
          const licRes = await fetch('/api/license/status', { headers });
          if (licRes.ok) {
            const licData = (await licRes.json()) as {
              activated?: boolean;
              keyHash?: string;
              keyMasked?: string;
              boundEmail?: string;
              activatedAt?: string;
              provider?: 'whatsapp_manual' | 'mobile_money_api' | 'owner_admin';
              signedReceipt?: string;
            };
            const verifiedState: LicenseActivationState =
              licData.activated || isOwner
                ? {
                    activated: true,
                    keyHash: licData.keyHash,
                    keyMasked:
                      licData.keyMasked ||
                      (isOwner ? 'PROPRIÉTAIRE (Sans clé)' : undefined),
                    boundEmail: licData.boundEmail || firebaseUser.email || '',
                    activatedAt:
                      licData.activatedAt || new Date().toISOString(),
                    provider:
                      licData.provider ||
                      (isOwner ? 'owner_admin' : 'whatsapp_manual'),
                    signedReceipt: licData.signedReceipt,
                  }
                : { activated: false };
            setDb((prev) => {
              const updated = { ...prev, license: verifiedState };
              saveDatabase(firebaseUser.uid, updated);
              return updated;
            });
          }
        } catch {
          // Keep cached state if transient error
        }
      }

      setLicenseChecked(true);
      setWorkspaceReady(true);
    });

    return () => unsub();
  }, []);

  // Persist operational data locally per authenticated Google UID
  useEffect(() => {
    if (user && workspaceReady) {
      saveDatabase(user.uid, db);
    }
  }, [db, user, workspaceReady]);

  // Real-time Firestore & Relay sync for SERVIR orders and collaborator devices
  useEffect(() => {
    if (!user || !workspaceReady) return;
    const serveCollectionPath = `users/${user.uid}/serveOrders`;
    const q = query(
      collection(firestoreDb, 'users', user.uid, 'serveOrders'),
      where('uid', '==', user.uid)
    );

    const unsubOrders = onSnapshot(
      q,
      (snapshot) => {
        if (!navigator.onLine && snapshot.empty) return;
        if (snapshot.empty) return;
        const remoteOrders: ServeOrder[] = snapshot.docs.map((d) => {
          const data = d.data() as Record<string, unknown>;
          const rawStatus = String(data.status || 'pending');
          const mappedStatus: ServeOrderStatus =
            rawStatus === 'claimed' || rawStatus === 'gathering'
              ? 'claimed'
              : rawStatus === 'prepared' || rawStatus === 'ready'
                ? 'prepared'
                : rawStatus === 'delivered' || rawStatus === 'handed_over'
                  ? 'delivered'
                  : 'pending';
          return {
            id: d.id,
            orderNumber: String(data.orderNumber || d.id),
            senderName: String(data.senderName || 'Vendeur'),
            customerLabel: String(data.customerLabel || 'Client comptoir'),
            destination:
              data.destination === 'livreur' ? 'livreur' : 'facturier',
            courierOrCounterNote: String(data.courierOrCounterNote || ''),
            rawRequestText: String(data.rawRequestText || ''),
            status: mappedStatus,
            invoiceNumber:
              typeof data.invoiceNumber === 'string'
                ? data.invoiceNumber
                : undefined,
            saleId: typeof data.saleId === 'string' ? data.saleId : undefined,
            totalAmount:
              typeof data.totalAmount === 'number'
                ? data.totalAmount
                : undefined,
            currencyLabel:
              typeof data.currencyLabel === 'string'
                ? normalizeAppCurrency(data.currencyLabel)
                : undefined,
            claimedByDeviceId:
              typeof data.claimedByDeviceId === 'string'
                ? data.claimedByDeviceId
                : undefined,
            claimedByName:
              typeof data.claimedByName === 'string'
                ? data.claimedByName
                : undefined,
            preparedByName:
              typeof data.preparedByName === 'string'
                ? data.preparedByName
                : undefined,
            deliveredByName:
              typeof data.deliveredByName === 'string'
                ? data.deliveredByName
                : undefined,
            claimedAt:
              typeof data.claimedAt === 'string' ? data.claimedAt : undefined,
            preparedAt:
              typeof data.preparedAt === 'string' ? data.preparedAt : undefined,
            deliveredAt:
              typeof data.deliveredAt === 'string'
                ? data.deliveredAt
                : undefined,
            items: Array.isArray(data.items)
              ? (data.items as ServeOrderItem[])
              : [],
            createdAt: toIsoTimestamp(data.createdAt),
            updatedAt: toIsoTimestamp(data.updatedAt),
          };
        });
        remoteOrders.sort((a, b) => b.createdAt.localeCompare(a.createdAt));

        setDb((prev) => {
          const map = new Map<string, ServeOrder>();
          for (const o of prev.serveOrders || []) map.set(o.id, o);
          for (const ro of remoteOrders) {
            const existing = map.get(ro.id);
            if (!existing || ro.updatedAt >= existing.updatedAt) {
              map.set(ro.id, ro);
            }
          }
          const merged = Array.from(map.values()).sort((a, b) =>
            b.createdAt.localeCompare(a.createdAt)
          );
          return { ...prev, serveOrders: merged };
        });
      },
      (error) => {
        if (navigator.onLine) {
          const msg = error instanceof Error ? error.message : String(error);
          if (msg.includes('Missing or insufficient permissions')) {
            handleFirestoreError(error, OperationType.LIST, serveCollectionPath);
          }
        }
      }
    );

    const collabPath = `users/${user.uid}/collaborators`;
    const qCollab = query(
      collection(firestoreDb, 'users', user.uid, 'collaborators'),
      where('uid', '==', user.uid)
    );
    const unsubCollab = onSnapshot(
      qCollab,
      (snapshot) => {
        if (!navigator.onLine && snapshot.empty) return;
        if (snapshot.empty) return;
        const remoteCollabs: CollaboratorDevice[] = snapshot.docs.map((d) => {
          const data = d.data() as Record<string, unknown>;
          return {
            id: d.id,
            label: String(data.label || 'Téléphone'),
            role: (data.role as CollaboratorRole) || 'chargeur',
            permissions: Array.isArray(data.permissions)
              ? (data.permissions as CollaboratorPermission[])
              : [],
            active: data.active !== false,
            pairingId: String(data.pairingId || ''),
            pairedAt:
              typeof data.pairedAt === 'string' ? data.pairedAt : undefined,
            createdAt: toIsoTimestamp(data.createdAt),
            updatedAt: toIsoTimestamp(data.updatedAt),
          };
        });
        setDb((prev) => ({
          ...prev,
          collaborators: remoteCollabs.sort((a, b) =>
            b.createdAt.localeCompare(a.createdAt)
          ),
        }));
      },
      (error) => {
        if (navigator.onLine) {
          const msg = error instanceof Error ? error.message : String(error);
          if (msg.includes('Missing or insufficient permissions')) {
            handleFirestoreError(error, OperationType.LIST, collabPath);
          }
        }
      }
    );

    return () => {
      unsubOrders();
      unsubCollab();
    };
  }, [user, workspaceReady]);

  // Real-time SSE stream on serverRelay for instant collaborator updates (Reçu / Préparé / Livré)
  useEffect(() => {
    if (!user || !workspaceReady || !db.settings.configured) return;
    let closed = false;
    let es: EventSource | null = null;

    const applyRelayOrder = (order: ServeOrder) => {
      setDb((prev) => {
        const exists = (prev.serveOrders || []).some((o) => o.id === order.id);
        const nextOrders = exists
          ? (prev.serveOrders || []).map((o) =>
              o.id === order.id ? order : o
            )
          : [order, ...(prev.serveOrders || [])];

        let nextSales = prev.sales;
        if (order.status === 'delivered' && order.saleId) {
          nextSales = prev.sales.map((s) =>
            s.id === order.saleId
              ? {
                  ...s,
                  delivery: {
                    ...s.delivery,
                    status: 'delivered',
                    deliveredAt: order.deliveredAt || new Date().toISOString(),
                  },
                }
              : s
          );
        }
        return {
          ...prev,
          serveOrders: nextOrders.sort((a, b) =>
            b.createdAt.localeCompare(a.createdAt)
          ),
          sales: nextSales,
        };
      });
    };

    const syncAndConnect = async () => {
      if (!navigator.onLine) return;
      try {
        const idToken = await user.getIdToken();
        if (closed) return;

        const syncHeaders: Record<string, string> = {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        };
        if (db.license?.signedReceipt) {
          syncHeaders['x-license-receipt'] = db.license.signedReceipt;
        }
        const syncRes = await fetch('/api/collab/sync-shop', {
          method: 'POST',
          headers: syncHeaders,
          body: JSON.stringify({
            companyName: db.settings.companyName,
            sectorLabel: db.settings.sectorLabel,
            currency: normalizeAppCurrency(db.settings.currency),
            orders: db.serveOrders || [],
          }),
        });
        if (syncRes.ok) {
          const synced = (await syncRes.json()) as {
            devices?: CollaboratorDevice[];
            orders?: ServeOrder[];
          };
          if (!closed) {
            setDb((prev) => ({
              ...prev,
              collaborators:
                Array.isArray(synced.devices) && synced.devices.length > 0
                  ? synced.devices
                  : prev.collaborators,
              serveOrders:
                Array.isArray(synced.orders) && synced.orders.length > 0
                  ? synced.orders
                  : prev.serveOrders,
            }));
          }
        }

        const tRes = await fetch('/api/serve/sse-ticket', {
          method: 'POST',
          headers: { Authorization: `Bearer ${idToken}` },
        });
        if (!tRes.ok || closed) return;
        const { ticket } = (await tRes.json()) as { ticket?: string };
        if (!ticket || closed) return;

        es = new EventSource(
          `/api/serve/stream?ticket=${encodeURIComponent(ticket)}`
        );

        es.addEventListener('order_created', (evt) => {
          const d = JSON.parse((evt as MessageEvent).data) as {
            order?: ServeOrder;
          };
          if (d.order) applyRelayOrder(d.order);
        });
        es.addEventListener('order_updated', (evt) => {
          const d = JSON.parse((evt as MessageEvent).data) as {
            order?: ServeOrder;
          };
          if (d.order) applyRelayOrder(d.order);
        });
        es.addEventListener('order_deleted', (evt) => {
          const d = JSON.parse((evt as MessageEvent).data) as {
            orderId?: string;
          };
          if (d.orderId) {
            setDb((prev) => ({
              ...prev,
              serveOrders: (prev.serveOrders || []).filter(
                (o) => o.id !== d.orderId
              ),
            }));
          }
        });
        es.addEventListener('device_updated', (evt) => {
          const d = JSON.parse((evt as MessageEvent).data) as {
            device?: CollaboratorDevice;
          };
          if (d.device) {
            setDb((prev) => ({
              ...prev,
              collaborators: (prev.collaborators || []).map((c) =>
                c.id === d.device!.id ? d.device! : c
              ),
            }));
          }
        });
      } catch {
        // Offline / transient network skip
      }
    };

    void syncAndConnect();
    return () => {
      closed = true;
      es?.close();
    };
  }, [
    user,
    workspaceReady,
    db.settings.configured,
    db.settings.companyName,
    db.settings.sectorLabel,
    db.settings.currency,
  ]);

  const persistSettingsToFirestore = async (nextSettings: CompanySettings) => {
    if (!user) return;
    const userDocRef = doc(firestoreDb, 'users', user.uid);
    const userDocPath = `users/${user.uid}`;

    const basePayload: Record<string, unknown> = {
      uid: user.uid,
      email: user.email || '',
      displayName: user.displayName || '',
      companyName: nextSettings.companyName.slice(0, 150),
      sectorId: nextSettings.sectorId.slice(0, 60),
      sectorLabel: nextSettings.sectorLabel.slice(0, 120),
      activityLabel: nextSettings.activityLabel.slice(0, 120),
      ownerName: nextSettings.ownerName.slice(0, 120),
      phone: nextSettings.phone.slice(0, 40),
      address: nextSettings.address.slice(0, 250),
      taxId: nextSettings.taxId.slice(0, 80),
      currency: normalizeAppCurrency(nextSettings.currency),
      receiptFooter: nextSettings.receiptFooter.slice(0, 250),
    };

    if (db.license?.activated) {
      basePayload.licenseActivated = true;
      if (db.license.keyMasked) {
        basePayload.licenseKeyMasked = db.license.keyMasked.slice(0, 40);
      }
      if (db.license.activatedAt) {
        basePayload.licenseActivatedAt = db.license.activatedAt.slice(0, 40);
      }
      if (db.license.provider) {
        basePayload.licenseProvider = db.license.provider;
      }
      if (db.license.signedReceipt) {
        basePayload.licenseReceipt = db.license.signedReceipt.slice(0, 500);
      }
    }

    if (navigator.onLine) {
      try {
        const existingSnap = await getDoc(userDocRef);
        if (existingSnap.exists()) {
          await updateDoc(userDocRef, {
            ...basePayload,
            updatedAt: serverTimestamp(),
          });
        } else {
          await setDoc(userDocRef, {
            ...basePayload,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, userDocPath);
      }
    }

    setDb((prev) => {
      const updated = { ...prev, settings: nextSettings };
      saveDatabase(user.uid, updated);
      return updated;
    });
  };

  const handleLicenseActivated = async (license: LicenseActivationState) => {
    if (!user) return;
    setDb((prev) => {
      const updated = { ...prev, license };
      saveDatabase(user.uid, updated);
      return updated;
    });

    if (navigator.onLine) {
      const userDocRef = doc(firestoreDb, 'users', user.uid);
      try {
        const snap = await getDoc(userDocRef);
        if (snap.exists()) {
          const patch: Record<string, unknown> = {
            licenseActivated: true,
            updatedAt: serverTimestamp(),
          };
          if (license.keyMasked) {
            patch.licenseKeyMasked = license.keyMasked.slice(0, 40);
          }
          if (license.activatedAt) {
            patch.licenseActivatedAt = license.activatedAt.slice(0, 40);
          }
          if (license.provider) patch.licenseProvider = license.provider;
          if (license.signedReceipt) {
            patch.licenseReceipt = license.signedReceipt.slice(0, 500);
          }
          await updateDoc(userDocRef, patch);
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        if (msg.includes('Missing or insufficient permissions')) {
          handleFirestoreError(err, OperationType.UPDATE, `users/${user.uid}`);
        }
      }
    }
  };

  const handleCompleteSetup = async (nextSettings: CompanySettings) => {
    await persistSettingsToFirestore(nextSettings);
    setReconfiguringSector(false);
    setBottomTab('accueil');
    setActiveMode('launcher');
  };

  const handleSwitchGoogleAccount = async () => {
    await signOut(auth);
    setBottomTab('accueil');
    setActiveMode('launcher');
    try {
      await signInWithPopup(auth, googleProvider);
    } catch {
      // User can also click Google login on AuthGateView if popup closed
    }
  };

  const handleSignOut = async () => {
    await signOut(auth);
    setBottomTab('accueil');
    setActiveMode('launcher');
  };

  const handleCompleteSale = (payload: {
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
  }) => {
    const nowIso = new Date().toISOString();
    const saleItems = payload.items.map((item) => ({
      productId: item.productId,
      name: item.name,
      quantity: item.quantity,
      unitPrice: item.unitPrice,
      costPrice: item.costPrice,
      unit: item.unit,
      stockFactor: item.stockFactor || 1,
    }));

    const totalAmount = saleItems.reduce(
      (sum, i) => sum + i.quantity * i.unitPrice,
      0
    );
    const totalCost = saleItems.reduce(
      (sum, i) => sum + i.quantity * i.costPrice,
      0
    );

    const invoiceNum = formatInvoiceNumber(db.nextInvoiceSeq);
    const newSale: Sale = {
      id: `sale-${Date.now()}`,
      invoiceNumber: invoiceNum,
      createdAt: nowIso,
      items: saleItems,
      totalAmount,
      totalCost,
      totalProfit: totalAmount - totalCost,
      currency: inferCashCurrency(db.settings.currency),
      paymentMethod: payload.paymentMethod,
      paymentLabel: payload.paymentLabel,
      customerId: payload.customerId,
      customerName: payload.customerName,
      customerPhone: payload.customerPhone,
      voiceNote: payload.voiceNote,
      delivery: {
        mode: payload.deliveryMode,
        status: payload.deliveryMode === 'delivery' ? 'preparing' : 'delivered',
        address: payload.deliveryAddress,
        courierName: payload.courierName,
        targetMinutes: payload.targetMinutes,
        dispatchedAt: nowIso,
        deliveredAt: payload.deliveryMode === 'pickup' ? nowIso : undefined,
      },
    };

    const qtyByProduct = new Map<string, number>();
    const autoMovements: StockMovement[] = [];

    for (const item of saleItems) {
      if (item.productId) {
        const deducted = item.quantity * (item.stockFactor || 1);
        qtyByProduct.set(
          item.productId,
          (qtyByProduct.get(item.productId) || 0) + deducted
        );
        autoMovements.push({
          id: `stk-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          productId: item.productId,
          productName: item.name,
          type: 'out',
          quantity: item.quantity,
          unit: item.unit,
          reason: `Vente ${invoiceNum}`,
          createdAt: nowIso,
        });
      }
    }

    setDb((prev) => ({
      ...prev,
      products: prev.products.map((p) => {
        const sold = qtyByProduct.get(p.id);
        if (!sold) return p;
        return {
          ...p,
          stock: Math.max(0, p.stock - sold),
          updatedAt: nowIso,
        };
      }),
      sales: [newSale, ...prev.sales],
      stockMovements: [...autoMovements, ...(prev.stockMovements || [])],
      nextInvoiceSeq: prev.nextInvoiceSeq + 1,
    }));

    setActiveInvoice(newSale);
  };

  const handleUpdateDeliveryStatus = (saleId: string, status: DeliveryStatus) => {
    const nowIso = new Date().toISOString();
    setDb((prev) => ({
      ...prev,
      sales: prev.sales.map((s) => {
        if (s.id !== saleId) return s;
        return {
          ...s,
          delivery: {
            ...s.delivery,
            status,
            deliveredAt: status === 'delivered' ? nowIso : undefined,
          },
        };
      }),
    }));
  };

  const handleAddProduct = (
    product: Omit<Product, 'id' | 'updatedAt'>
  ): Product => {
    const nowIso = new Date().toISOString();
    const uidSuffix = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const created: Product = {
      ...product,
      id: `prod-${uidSuffix}`,
      updatedAt: nowIso,
    };
    const initialMove: StockMovement | null =
      created.stock > 0
        ? {
            id: `stk-${uidSuffix}`,
            productId: created.id,
            productName: created.name,
            type: 'in',
            quantity: created.stock,
            unit: created.unit,
            reason: 'Stock initial à la création',
            createdAt: nowIso,
          }
        : null;

    setDb((prev) => ({
      ...prev,
      products: [created, ...prev.products],
      stockMovements: initialMove
        ? [initialMove, ...(prev.stockMovements || [])]
        : prev.stockMovements || [],
    }));
    return created;
  };

  const handleUpdateProduct = (id: string, patch: Partial<Product>) => {
    setDb((prev) => ({
      ...prev,
      products: prev.products.map((p) =>
        p.id === id ? { ...p, ...patch, updatedAt: new Date().toISOString() } : p
      ),
    }));
  };

  const handleDeleteProduct = (id: string) => {
    setDb((prev) => ({
      ...prev,
      products: prev.products.filter((p) => p.id !== id),
    }));
  };

  const handleRecordStockMovement = (
    productId: string,
    type: 'in' | 'out',
    quantity: number,
    reason: string
  ) => {
    const nowIso = new Date().toISOString();
    const delta = type === 'in' ? Math.abs(quantity) : -Math.abs(quantity);
    setDb((prev) => {
      const target = prev.products.find((p) => p.id === productId);
      if (!target) return prev;
      const movement: StockMovement = {
        id: `stk-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        productId,
        productName: target.name,
        type,
        quantity: Math.abs(quantity),
        unit: target.unit,
        reason,
        createdAt: nowIso,
      };
      return {
        ...prev,
        products: prev.products.map((p) =>
          p.id === productId
            ? {
                ...p,
                stock: Math.max(0, p.stock + delta),
                updatedAt: nowIso,
              }
            : p
        ),
        stockMovements: [movement, ...(prev.stockMovements || [])],
      };
    });
  };

  const handleRestockProduct = (id: string, delta: number, reason?: string) => {
    handleRecordStockMovement(
      id,
      delta >= 0 ? 'in' : 'out',
      Math.abs(delta),
      reason || (delta >= 0 ? 'Augmentation stock' : 'Diminution stock')
    );
  };

  const handleAddCashMovement = (
    movement: Omit<CashMovement, 'id' | 'createdAt'>
  ) => {
    const created: CashMovement = {
      ...movement,
      id: `cash-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      createdAt: new Date().toISOString(),
    };
    setDb((prev) => ({
      ...prev,
      cashMovements: [created, ...(prev.cashMovements || [])],
    }));
  };

  const handleDeleteCashMovement = (id: string) => {
    setDb((prev) => ({
      ...prev,
      cashMovements: (prev.cashMovements || []).filter((c) => c.id !== id),
    }));
  };

  const handleSaveInitialCash = (cdf: number, usd: number) => {
    setDb((prev) => ({
      ...prev,
      initialCashCDF: Math.max(0, cdf),
      initialCashUSD: Math.max(0, usd),
    }));
  };

  const handleAddDebt = (
    debtData: Omit<DebtRecord, 'id' | 'payments' | 'createdAt' | 'updatedAt'>,
    recordInitialCash: boolean
  ) => {
    const nowIso = new Date().toISOString();
    const debtId = `debt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const initialPayments: DebtPayment[] =
      debtData.paidAmount > 0
        ? [
            {
              id: `dpay-${Date.now()}`,
              amount: debtData.paidAmount,
              note: 'Acompte initial',
              recordedInCash: recordInitialCash,
              paidAt: nowIso,
            },
          ]
        : [];

    const created: DebtRecord = {
      ...debtData,
      id: debtId,
      payments: initialPayments,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    const cashEntry: CashMovement | null =
      recordInitialCash && debtData.paidAmount > 0
        ? {
            id: `cash-debt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            type: debtData.kind === 'receivable' ? 'in' : 'out',
            amount: debtData.paidAmount,
            currency: debtData.currency,
            nature: 'dette',
            source: 'app',
            category:
              debtData.kind === 'receivable'
                ? 'Remboursement dette client'
                : 'Paiement dette fournisseur',
            note: `Acompte dette (${debtData.personName}) — ${debtData.description}`,
            createdAt: nowIso,
          }
        : null;

    setDb((prev) => ({
      ...prev,
      debts: [created, ...(prev.debts || [])],
      cashMovements: cashEntry
        ? [cashEntry, ...(prev.cashMovements || [])]
        : prev.cashMovements || [],
    }));
  };

  const handleRecordDebtPayment = (
    debtId: string,
    amount: number,
    note: string,
    recordInCash: boolean
  ) => {
    const nowIso = new Date().toISOString();
    setDb((prev) => {
      const target = (prev.debts || []).find((d) => d.id === debtId);
      if (!target) return prev;
      const remaining = Math.max(0, target.totalAmount - target.paidAmount);
      const applied = Math.min(remaining, Math.max(0, amount));
      if (applied <= 0) return prev;

      const payment: DebtPayment = {
        id: `dpay-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        amount: applied,
        note: note || 'Versement',
        recordedInCash: recordInCash,
        paidAt: nowIso,
      };

      const cashEntry: CashMovement | null = recordInCash
        ? {
            id: `cash-dpay-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
            type: target.kind === 'receivable' ? 'in' : 'out',
            amount: applied,
            currency: target.currency,
            nature: 'dette',
            source: 'app',
            category:
              target.kind === 'receivable'
                ? 'Remboursement dette client'
                : 'Paiement dette fournisseur',
            note: `${
              target.kind === 'receivable' ? 'Encaissement' : 'Paiement'
            } dette ${target.personName}${note ? ` — ${note}` : ''}`,
            createdAt: nowIso,
          }
        : null;

      return {
        ...prev,
        debts: (prev.debts || []).map((d) =>
          d.id === debtId
            ? {
                ...d,
                paidAmount: d.paidAmount + applied,
                payments: [payment, ...d.payments],
                updatedAt: nowIso,
              }
            : d
        ),
        cashMovements: cashEntry
          ? [cashEntry, ...(prev.cashMovements || [])]
          : prev.cashMovements || [],
      };
    });
  };

  const handleDeleteDebt = (id: string) => {
    setDb((prev) => ({
      ...prev,
      debts: (prev.debts || []).filter((d) => d.id !== id),
    }));
  };

  const ensureUserWorkspaceDocExists = async () => {
    if (!user || !navigator.onLine) return;
    const userDocRef = doc(firestoreDb, 'users', user.uid);
    const snap = await getDoc(userDocRef);
    if (!snap.exists()) {
      await setDoc(userDocRef, {
        uid: user.uid,
        email: user.email || '',
        displayName: user.displayName || '',
        companyName: (db.settings.companyName || 'Ma Boutique').slice(0, 150),
        sectorId: (db.settings.sectorId || 'aliment').slice(0, 60),
        sectorLabel: (db.settings.sectorLabel || 'Commerce').slice(0, 120),
        activityLabel: (db.settings.activityLabel || 'Vente').slice(0, 120),
        ownerName: (db.settings.ownerName || '').slice(0, 120),
        phone: (db.settings.phone || '').slice(0, 40),
        address: (db.settings.address || '').slice(0, 250),
        taxId: (db.settings.taxId || '').slice(0, 80),
        currency: normalizeAppCurrency(db.settings.currency),
        receiptFooter: (db.settings.receiptFooter || '').slice(0, 250),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  };

  const callManagerRelay = async <T,>(
    path: string,
    method: 'POST' | 'PATCH' | 'DELETE',
    body?: unknown
  ): Promise<T> => {
    if (!user) throw new Error('Session Google requise.');
    const idToken = await user.getIdToken();
    const relayHeaders: Record<string, string> = {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    };
    if (db.license?.signedReceipt) {
      relayHeaders['x-license-receipt'] = db.license.signedReceipt;
    }
    const res = await fetch(path, {
      method,
      headers: relayHeaders,
      body: body ? JSON.stringify(body) : undefined,
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || 'Erreur serveur.');
    }
    return data as T;
  };

  const handleCreateCollaborator = async (payload: {
    label: string;
    role: CollaboratorRole;
    permissions: CollaboratorPermission[];
  }) => {
    if (!user) throw new Error('Connexion requise.');
    const res = await callManagerRelay<{
      device: CollaboratorDevice;
      accessCode: string;
    }>('/api/collab/devices', 'POST', {
      ...payload,
      companyName: db.settings.companyName,
      sectorLabel: db.settings.sectorLabel,
      currency: normalizeAppCurrency(db.settings.currency),
    });

    setDb((prev) => ({
      ...prev,
      collaborators: [res.device, ...(prev.collaborators || [])],
    }));

    if (navigator.onLine) {
      const collabPath = `users/${user.uid}/collaborators/${res.device.id}`;
      try {
        await ensureUserWorkspaceDocExists();
        await setDoc(
          doc(firestoreDb, 'users', user.uid, 'collaborators', res.device.id),
          {
            uid: user.uid,
            label: res.device.label,
            role: res.device.role,
            permissions: res.device.permissions,
            active: res.device.active,
            pairingId: res.device.pairingId,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          }
        );
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        if (msg.includes('Missing or insufficient permissions')) {
          handleFirestoreError(err, OperationType.CREATE, collabPath);
        }
      }
    }

    return res;
  };

  const handleUpdateCollaborator = async (
    deviceId: string,
    patch: {
      label?: string;
      role?: CollaboratorRole;
      permissions?: CollaboratorPermission[];
      active?: boolean;
    }
  ) => {
    if (!user) return;
    const res = await callManagerRelay<{ device: CollaboratorDevice }>(
      `/api/collab/devices/${deviceId}`,
      'PATCH',
      patch
    );

    setDb((prev) => ({
      ...prev,
      collaborators: (prev.collaborators || []).map((c) =>
        c.id === deviceId ? res.device : c
      ),
    }));

    if (navigator.onLine) {
      const collabRef = doc(
        firestoreDb,
        'users',
        user.uid,
        'collaborators',
        deviceId
      );
      try {
        await updateDoc(collabRef, {
          label: res.device.label,
          role: res.device.role,
          permissions: res.device.permissions,
          active: res.device.active,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        if (msg.includes('Missing or insufficient permissions')) {
          handleFirestoreError(
            err,
            OperationType.UPDATE,
            `users/${user.uid}/collaborators/${deviceId}`
          );
        }
      }
    }
  };

  const handleRegenerateCollaboratorCode = async (deviceId: string) => {
    const res = await callManagerRelay<{
      device: CollaboratorDevice;
      accessCode: string;
    }>(`/api/collab/devices/${deviceId}/regenerate-code`, 'POST');
    setDb((prev) => ({
      ...prev,
      collaborators: (prev.collaborators || []).map((c) =>
        c.id === deviceId ? res.device : c
      ),
    }));
    return res;
  };

  const handleDeleteCollaborator = async (deviceId: string) => {
    if (!user) return;
    await callManagerRelay(`/api/collab/devices/${deviceId}`, 'DELETE');
    setDb((prev) => ({
      ...prev,
      collaborators: (prev.collaborators || []).filter(
        (c) => c.id !== deviceId
      ),
    }));
    if (navigator.onLine) {
      try {
        await deleteDoc(
          doc(firestoreDb, 'users', user.uid, 'collaborators', deviceId)
        );
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        if (msg.includes('Missing or insufficient permissions')) {
          handleFirestoreError(
            err,
            OperationType.DELETE,
            `users/${user.uid}/collaborators/${deviceId}`
          );
        }
      }
    }
  };

  const buildServeFirestoreDoc = (uid: string, ord: ServeOrder) => {
    const payload: Record<string, unknown> = {
      uid,
      orderNumber: ord.orderNumber.slice(0, 40),
      senderName: ord.senderName.slice(0, 100),
      customerLabel: ord.customerLabel.slice(0, 120),
      destination: ord.destination,
      courierOrCounterNote: ord.courierOrCounterNote.slice(0, 250),
      rawRequestText: ord.rawRequestText.slice(0, 1000),
      status: ord.status,
      items: sanitizeServeItems(ord.items),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (ord.invoiceNumber) payload.invoiceNumber = ord.invoiceNumber.slice(0, 40);
    if (ord.saleId) payload.saleId = ord.saleId.slice(0, 80);
    if (typeof ord.totalAmount === 'number') payload.totalAmount = ord.totalAmount;
    if (ord.currencyLabel) {
      payload.currencyLabel = normalizeAppCurrency(ord.currencyLabel);
    }
    return payload;
  };

  const dispatchServeOrder = async (newOrder: ServeOrder) => {
    setDb((prev) => ({
      ...prev,
      serveOrders: [newOrder, ...(prev.serveOrders || [])],
      nextServeSeq: (prev.nextServeSeq || 101) + 1,
    }));

    if (!user || !navigator.onLine) {
      throw new Error(
        'Connexion internet requise pour envoyer vers les téléphones SERVIR.'
      );
    }

    await callManagerRelay('/api/serve/orders', 'POST', newOrder);

    const orderPath = `users/${user.uid}/serveOrders/${newOrder.id}`;
    try {
      await ensureUserWorkspaceDocExists();
      await setDoc(
        doc(firestoreDb, 'users', user.uid, 'serveOrders', newOrder.id),
        buildServeFirestoreDoc(user.uid, newOrder)
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.includes('Missing or insufficient permissions')) {
        handleFirestoreError(err, OperationType.CREATE, orderPath);
      }
    }
  };

  const handleCreateServeOrder = async (payload: {
    senderName: string;
    customerLabel: string;
    destination: ServeDestination;
    courierOrCounterNote: string;
    rawRequestText: string;
    items: ServeOrderItem[];
  }) => {
    const nowIso = new Date().toISOString();
    const orderId = `srv-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const newOrder: ServeOrder = {
      id: orderId,
      orderNumber: formatServeNumber(db.nextServeSeq || 101),
      senderName: payload.senderName.slice(0, 100),
      customerLabel: payload.customerLabel.slice(0, 120),
      destination: payload.destination,
      courierOrCounterNote: payload.courierOrCounterNote.slice(0, 250),
      rawRequestText: payload.rawRequestText.slice(0, 1000),
      status: 'pending',
      items: sanitizeServeItems(payload.items),
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    await dispatchServeOrder(newOrder);
  };

  const handleSendSaleToServir = async (sale: Sale) => {
    const nowIso = new Date().toISOString();
    const orderId = `srv-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const items: ServeOrderItem[] = sale.items.map((it, idx) => ({
      lineId: `sale-srv-${idx}-${Date.now()}`,
      productId: it.productId,
      name: it.name,
      quantity: it.quantity,
      unit: it.unit,
      unitPrice: it.unitPrice,
      costPrice: it.costPrice,
      gathered: false,
    }));

    const newOrder: ServeOrder = {
      id: orderId,
      orderNumber: formatServeNumber(db.nextServeSeq || 101),
      senderName:
        db.settings.ownerName || user?.displayName || 'Facturier',
      customerLabel: sale.customerName || 'Client comptoir',
      destination:
        sale.delivery.mode === 'delivery' ? 'livreur' : 'facturier',
      courierOrCounterNote: [
        sale.delivery.courierName,
        sale.delivery.address,
      ]
        .filter(Boolean)
        .join(' · '),
      rawRequestText: `Facture ${sale.invoiceNumber}`,
      status: 'pending',
      invoiceNumber: sale.invoiceNumber,
      saleId: sale.id,
      totalAmount: sale.totalAmount,
      currencyLabel: normalizeAppCurrency(db.settings.currency),
      items: sanitizeServeItems(items),
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    await dispatchServeOrder(newOrder);
  };

  const syncOrderUpdateToFirestore = async (updated: ServeOrder) => {
    if (!user || !navigator.onLine) return;
    const orderRef = doc(
      firestoreDb,
      'users',
      user.uid,
      'serveOrders',
      updated.id
    );
    const patch: Record<string, unknown> = {
      items: sanitizeServeItems(updated.items),
      status: updated.status,
      updatedAt: serverTimestamp(),
    };
    if (updated.claimedByDeviceId) {
      patch.claimedByDeviceId = updated.claimedByDeviceId;
    }
    if (updated.claimedByName) patch.claimedByName = updated.claimedByName;
    if (updated.preparedByName) patch.preparedByName = updated.preparedByName;
    if (updated.deliveredByName) patch.deliveredByName = updated.deliveredByName;
    if (updated.claimedAt) patch.claimedAt = updated.claimedAt;
    if (updated.preparedAt) patch.preparedAt = updated.preparedAt;
    if (updated.deliveredAt) patch.deliveredAt = updated.deliveredAt;

    try {
      await updateDoc(orderRef, patch);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.includes('No document to update')) {
        await ensureUserWorkspaceDocExists();
        await setDoc(orderRef, buildServeFirestoreDoc(user.uid, updated));
      } else if (msg.includes('Missing or insufficient permissions')) {
        handleFirestoreError(
          err,
          OperationType.UPDATE,
          `users/${user.uid}/serveOrders/${updated.id}`
        );
      }
    }
  };

  const handleClaimServeOrder = async (orderId: string) => {
    const res = await callManagerRelay<{ order: ServeOrder }>(
      `/api/serve/orders/${orderId}/claim`,
      'POST'
    );
    setDb((prev) => ({
      ...prev,
      serveOrders: (prev.serveOrders || []).map((o) =>
        o.id === orderId ? res.order : o
      ),
    }));
    await syncOrderUpdateToFirestore(res.order);
  };

  const handleToggleServeItemGathered = async (
    orderId: string,
    lineId: string
  ) => {
    const res = await callManagerRelay<{ order: ServeOrder }>(
      `/api/serve/orders/${orderId}/toggle-item`,
      'POST',
      { lineId }
    );
    setDb((prev) => ({
      ...prev,
      serveOrders: (prev.serveOrders || []).map((o) =>
        o.id === orderId ? res.order : o
      ),
    }));
    await syncOrderUpdateToFirestore(res.order);
  };

  const handlePrepareServeOrder = async (orderId: string) => {
    const res = await callManagerRelay<{ order: ServeOrder }>(
      `/api/serve/orders/${orderId}/prepare`,
      'POST'
    );
    setDb((prev) => ({
      ...prev,
      serveOrders: (prev.serveOrders || []).map((o) =>
        o.id === orderId ? res.order : o
      ),
    }));
    await syncOrderUpdateToFirestore(res.order);
  };

  const handleDeliverServeOrder = async (orderId: string) => {
    const res = await callManagerRelay<{ order: ServeOrder }>(
      `/api/serve/orders/${orderId}/deliver`,
      'POST'
    );
    setDb((prev) => ({
      ...prev,
      serveOrders: (prev.serveOrders || []).map((o) =>
        o.id === orderId ? res.order : o
      ),
      sales: res.order.saleId
        ? prev.sales.map((s) =>
            s.id === res.order.saleId
              ? {
                  ...s,
                  delivery: {
                    ...s.delivery,
                    status: 'delivered',
                    deliveredAt:
                      res.order.deliveredAt || new Date().toISOString(),
                  },
                }
              : s
          )
        : prev.sales,
    }));
    await syncOrderUpdateToFirestore(res.order);
  };

  const handleDeleteServeOrder = async (orderId: string) => {
    if (user && navigator.onLine) {
      try {
        await callManagerRelay(`/api/serve/orders/${orderId}`, 'DELETE');
      } catch {
        // Ignore if not on relay
      }
    }
    setDb((prev) => ({
      ...prev,
      serveOrders: (prev.serveOrders || []).filter((o) => o.id !== orderId),
    }));

    if (user && navigator.onLine) {
      const orderPath = `users/${user.uid}/serveOrders/${orderId}`;
      try {
        await deleteDoc(
          doc(firestoreDb, 'users', user.uid, 'serveOrders', orderId)
        );
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        if (msg.includes('Missing or insufficient permissions')) {
          handleFirestoreError(err, OperationType.DELETE, orderPath);
        }
      }
    }
  };

  const handleConvertServeToInvoice = (
    order: ServeOrder,
    cartItems: CartItem[]
  ) => {
    if (order.status !== 'delivered') {
      void handleDeliverServeOrder(order.id).catch(() => {});
    }
    setPendingInvoiceItems(cartItems);
    setActiveMode('calcul_facture');
  };

  const handleAddCustomer = (
    customerData: Omit<Customer, 'id' | 'createdAt'>
  ): Customer => {
    const created: Customer = {
      ...customerData,
      id: `cust-${Date.now()}`,
      createdAt: new Date().toISOString(),
    };
    setDb((prev) => ({
      ...prev,
      customers: [created, ...prev.customers],
    }));
    return created;
  };

  const sectorInfo = getSectorById(db.settings.sectorId);
  const heroSectorPhoto =
    db.settings.customSectorPhotoDataUrl || sectorInfo.imageUrl;

  const summaryCounts = useMemo(() => {
    const criticalStock = db.products.filter((p) => p.stock <= p.minStock).length;
    const today = new Date().toISOString().slice(0, 10);
    const todaySales = db.sales.filter((s) => s.createdAt.slice(0, 10) === today).length;
    return { criticalStock, todaySales };
  }, [db.products, db.sales]);

  if (collabSession) {
    return (
      <>
        <CollaboratorWorkspaceView
          session={collabSession}
          onUpdateSessionPermissions={(perms) =>
            setCollabSession((prev) =>
              prev ? { ...prev, permissions: perms } : prev
            )
          }
          onSignOut={() => {
            setCollabSession(null);
            setCollabPairingParams(null);
            if (window.location.search.includes('pair=')) {
              window.history.replaceState({}, '', window.location.pathname);
            }
          }}
        />
        <OfflineBanner />
      </>
    );
  }

  if (collabPairingParams) {
    return (
      <>
        <CollaboratorPairingView
          initialPairId={collabPairingParams.pair}
          initialShopId={collabPairingParams.shop}
          onPairedSuccess={(session) => {
            setCollabSession(session);
            setCollabPairingParams(null);
          }}
          onBackToLogin={() => {
            setCollabPairingParams(null);
            if (window.location.search.includes('pair=')) {
              window.history.replaceState({}, '', window.location.pathname);
            }
          }}
        />
        <OfflineBanner />
      </>
    );
  }

  // Always run the pro logo animation before entering the app
  if (showIntro) {
    return (
      <>
        <IntroSplashAnimation
          isAuthenticated={Boolean(user)}
          onContinue={() => setShowIntro(false)}
        />
        <OfflineBanner />
      </>
    );
  }

  if (!authReady) {
    return (
      <div className="min-h-screen bg-slate-950 text-white flex items-center justify-center">
        <div className="text-center space-y-3">
          <EspoLogo size="lg" lightText />
          <p className="text-sm text-slate-400">Chargement de votre espace...</p>
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <>
        <AuthGateView
          onReplayIntro={() => setShowIntro(true)}
          onOpenCollaboratorPairing={() =>
            setCollabPairingParams({ pair: '', shop: '' })
          }
        />
        <OfflineBanner />
      </>
    );
  }

  if (!workspaceReady || !licenseChecked) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center">
        <div className="text-center space-y-3">
          <EspoLogo size="md" />
          <p className="text-sm text-slate-500">
            Vérification de votre licence et ouverture de l’espace...
          </p>
        </div>
      </div>
    );
  }

  if (!db.license?.activated && !isOwnerAdminEmail(user.email)) {
    return (
      <>
        <LicenseActivationView
          userUid={user.uid}
          userEmail={user.email || ''}
          userName={user.displayName || ''}
          getIdToken={() => user.getIdToken()}
          onActivated={handleLicenseActivated}
          onSwitchGoogleAccount={handleSwitchGoogleAccount}
          onSignOut={handleSignOut}
        />
        <OfflineBanner />
      </>
    );
  }

  if (!db.settings.configured || reconfiguringSector) {
    return (
      <>
        <CompanySetupView
          userEmail={user.email || ''}
          userName={user.displayName || ''}
          initialSettings={db.settings}
          onCompleteSetup={handleCompleteSetup}
          onCancel={
            reconfiguringSector ? () => setReconfiguringSector(false) : undefined
          }
          onSignOut={handleSignOut}
        />
        <OfflineBanner />
      </>
    );
  }

  const activeFeatureMeta = HOME_FEATURES.find((f) => f.id === activeMode);

  const launchFeature = (mode: Exclude<HomeFeatureMode, 'launcher'>) => {
    setBottomTab('fonctions');
    setActiveMode(mode);
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
      {/* Enterprise Top Ribbon */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-md shadow-xs no-print">
        <div className="h-0.5 sm:h-1 w-full flex" aria-hidden="true">
          <div className="flex-1 bg-sky-500" />
          <div className="w-1/6 bg-amber-400" />
          <div className="flex-1 bg-red-600" />
        </div>
        <div className="mx-auto flex h-11 sm:h-16 max-w-6xl items-center justify-between gap-4 sm:gap-6 px-4 sm:px-6">
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
            {activeMode !== 'launcher' && (
              <button
                type="button"
                onClick={() => setActiveMode('launcher')}
                className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 sm:py-2 text-xs font-semibold text-white hover:bg-emerald-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <ArrowLeft className="h-4 w-4" />
                <span>Accueil</span>
              </button>
            )}
            <EspoLogo size="sm" />
            {activeFeatureMeta && (
              <>
                <span className="text-slate-300 hidden sm:inline" aria-hidden="true">
                  /
                </span>
                <span className="hidden sm:inline truncate text-sm font-semibold text-emerald-800">
                  {activeFeatureMeta.title}
                </span>
              </>
            )}
          </div>

          <div className="hidden lg:flex items-center gap-2 text-xs text-slate-500 truncate max-w-xs">
            <span className="font-semibold text-slate-700 truncate">
              {db.settings.companyName}
            </span>
            <span aria-hidden="true">·</span>
            <span className="truncate">{db.settings.sectorLabel}</span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setLegalModalTab('guide')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 sm:px-3 py-1.5 sm:py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
              title="Guide complet, confidentialité et conditions"
            >
              <BookOpen className="h-3.5 w-3.5 text-emerald-700" />
              <span className="hidden sm:inline">Guide</span>
            </button>
            <PWAInstallButton compact />
            <span className="hidden md:inline text-xs font-mono text-slate-500 max-w-[170px] truncate">
              {user.email}
            </span>
            <button
              type="button"
              onClick={handleSignOut}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 sm:px-3 py-1.5 sm:py-2 text-xs font-semibold text-slate-700 hover:bg-red-50 hover:text-red-700 hover:border-red-200 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              title="Se déconnecter"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Déconnexion</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 mx-auto w-full max-w-6xl px-4 sm:px-6 pt-5 pb-24 sm:pt-7 sm:pb-28">
        {activeMode === 'launcher' ? (
          bottomTab === 'profil' ? (
            <ProfileView
              userEmail={user.email || ''}
              userName={user.displayName || ''}
              userPhotoUrl={user.photoURL}
              settings={db.settings}
              license={db.license}
              productCount={db.products.length}
              salesCount={db.sales.length}
              onOpenSettings={() => launchFeature('gestion_commerciale')}
              onReconfigureSector={() => setReconfiguringSector(true)}
              onOpenLegalModal={(tab) => setLegalModalTab(tab)}
              onReplayIntro={() => setShowIntro(true)}
              onSwitchGoogleAccount={handleSwitchGoogleAccount}
              onSignOut={handleSignOut}
            />
          ) : bottomTab === 'fonctions' ? (
            <div className="space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
                <div>
                  <p className="text-xs font-semibold text-emerald-700">
                    {db.settings.companyName} · {db.settings.currency}
                  </p>
                  <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-slate-900">
                    Toutes les fonctions commerciales
                  </h1>
                </div>
                <p className="text-xs sm:text-sm text-slate-500">
                  Touchez une fonction pour l’ouvrir immédiatement
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
                {HOME_FEATURES.map((feat) => {
                  const Icon = feat.icon;
                  return (
                    <button
                      key={feat.id}
                      type="button"
                      onClick={() => launchFeature(feat.id)}
                      className="group flex items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-5 text-left transition-all hover:border-emerald-600 hover:bg-emerald-50/40 cursor-pointer min-h-[96px]"
                    >
                      <div className="flex items-start gap-4 min-w-0">
                        <div
                          className={`flex h-12 w-12 items-center justify-center rounded-xl shrink-0 transition-transform group-hover:scale-105 ${feat.accentClass}`}
                        >
                          <Icon className="h-6 w-6" />
                        </div>
                        <div className="min-w-0">
                          <span className="block font-display text-lg font-extrabold tracking-tight text-slate-900">
                            {feat.title}
                          </span>
                          <span className="mt-1 block text-xs text-slate-500 leading-relaxed">
                            {feat.subtitle}
                          </span>
                        </div>
                      </div>
                      <ArrowRight className="h-5 w-5 text-slate-400 transition-transform group-hover:translate-x-1 group-hover:text-emerald-700 shrink-0" />
                    </button>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="space-y-6">
              {/* 1. 30-Second Feature Demo Video with User's Photo ABOVE the Function Icons */}
              <MarketFeatureVideo30s
                companyName={db.settings.companyName}
                currency={db.settings.currency}
                onLaunchFeature={launchFeature}
              />

              {/* 2. Web App Home-Screen Install Strip when not yet installed */}
              {!isPWAInstalled && (
                <section
                  aria-label="Installation sur l'écran d'accueil"
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-emerald-200 bg-emerald-50/70 px-4 py-3.5 sm:px-6"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-slate-900">
                      Installer ESPO COMATIQUE sur votre écran d’accueil
                    </p>
                    <p className="text-xs text-slate-600">
                      Accédez en un clic comme une application mobile ou PC et travaillez même hors ligne.
                    </p>
                  </div>
                  <div className="shrink-0">
                    <PWAInstallButton showFallbackGuide />
                  </div>
                </section>
              )}

              {/* 3. Function Icons directly below the 30s Video */}
              <section aria-label="Icônes des fonctions principales" className="space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <h2 className="font-display text-lg sm:text-xl font-extrabold text-slate-900">
                    Fonctions rapides
                  </h2>
                  <button
                    type="button"
                    onClick={() => setBottomTab('fonctions')}
                    className="text-xs font-bold text-emerald-700 hover:text-emerald-800 whitespace-nowrap cursor-pointer"
                  >
                    Tout voir →
                  </button>
                </div>

                <div className="grid grid-cols-3 sm:grid-cols-3 lg:grid-cols-5 gap-3">
                  {HOME_FEATURES.map((feat) => {
                    const Icon = feat.icon;
                    return (
                      <button
                        key={feat.id}
                        type="button"
                        onClick={() => launchFeature(feat.id)}
                        className="group flex flex-col items-center justify-center gap-2.5 rounded-2xl border border-slate-200 bg-white px-3 py-4 sm:py-5 text-center transition-all hover:border-emerald-600 hover:bg-emerald-50/40 cursor-pointer min-h-[108px]"
                      >
                        <div
                          className={`flex h-12 w-12 sm:h-14 sm:w-14 items-center justify-center rounded-2xl shrink-0 transition-transform group-hover:scale-105 ${feat.accentClass}`}
                        >
                          <Icon className="h-6 w-6 sm:h-7 sm:w-7" />
                        </div>
                        <span className="font-display text-xs sm:text-sm font-extrabold leading-tight text-slate-900 line-clamp-2">
                          {feat.title}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </section>

              {/* 4. Commercial Sector Photo Summary Card */}
              <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white grid grid-cols-1 md:grid-cols-12 items-stretch">
                <div className="md:col-span-5 aspect-[16/10] md:aspect-auto bg-slate-100 overflow-hidden">
                  <img
                    src={heroSectorPhoto}
                    alt={db.settings.sectorLabel}
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover"
                  />
                </div>
                <div className="md:col-span-7 p-5 sm:p-7 flex flex-col justify-between gap-4">
                  <div>
                    <p className="text-xs font-semibold text-emerald-700">
                      {db.settings.sectorLabel} · {db.settings.activityLabel}
                    </p>
                    <h1 className="mt-1 font-display text-2xl sm:text-3xl font-extrabold text-slate-900">
                      {db.settings.companyName}
                    </h1>
                    <p className="mt-1.5 text-sm text-slate-600">
                      Votre activité du jour en {db.settings.currency} et vos indicateurs de stock.
                    </p>
                  </div>

                  <div className="grid grid-cols-3 gap-3 border-t border-slate-100 pt-4">
                    <div>
                      <p className="text-xs text-slate-500">Produits</p>
                      <p className="font-mono text-xl font-bold text-slate-900 tabular-nums">
                        {db.products.length}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs text-slate-500">Ventes du jour</p>
                      <p className="font-mono text-xl font-bold text-emerald-700 tabular-nums">
                        {summaryCounts.todaySales}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs text-slate-500">Alertes stock</p>
                      <p
                        className={`font-mono text-xl font-bold tabular-nums ${
                          summaryCounts.criticalStock > 0
                            ? 'text-amber-700'
                            : 'text-slate-900'
                        }`}
                      >
                        {summaryCounts.criticalStock}
                      </p>
                    </div>
                  </div>
                </div>
              </section>
            </div>
          )
        ) : (
          <div className="space-y-5">
            {activeFeatureMeta && (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3 sm:px-5">
                <div className="flex items-center gap-3 min-w-0">
                  <div
                    className={`flex h-10 w-10 items-center justify-center rounded-xl shrink-0 ${activeFeatureMeta.accentClass}`}
                  >
                    <activeFeatureMeta.icon className="h-5 w-5" />
                  </div>
                  <div className="min-w-0">
                    <h1 className="font-display text-base sm:text-lg font-extrabold text-slate-900 truncate">
                      {activeFeatureMeta.title}
                    </h1>
                    <p className="text-xs text-slate-500 truncate">
                      {activeFeatureMeta.subtitle}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveMode('launcher')}
                  className="inline-flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-2 text-xs sm:text-sm font-bold text-red-700 hover:bg-red-600 hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  aria-label="Retour à l'accueil"
                >
                  <ArrowLeft className="h-4 w-4" />
                  <span>Retour</span>
                  <X className="h-4 w-4" />
                </button>
              </div>
            )}

            {activeMode === 'calcul_auto' && (
              <CalculAutoView settings={db.settings} />
            )}

            {activeMode === 'scan_auto' && (
              <ScanAutoView
                products={db.products}
                settings={db.settings}
                onSendToInvoice={(items) => {
                  setPendingInvoiceItems(items);
                  setActiveMode('calcul_facture');
                }}
                onBack={() => setActiveMode('launcher')}
              />
            )}

            {activeMode === 'calcul_facture' && (
              <POSView
                products={db.products}
                customers={db.customers}
                settings={db.settings}
                initialCartItems={pendingInvoiceItems}
                onClearInitialCart={() => setPendingInvoiceItems(undefined)}
                preselectedCustomerId={preselectedCustomerId}
                onClearPreselectedCustomer={() => setPreselectedCustomerId(undefined)}
                onCompleteSale={handleCompleteSale}
                onQuickAddCustomer={handleAddCustomer}
                onQuickRestockProduct={handleRestockProduct}
                onOpenRegisterProduct={() => setActiveMode('enregistrer_produit')}
              />
            )}

            {activeMode === 'scan_qr' && (
              <QRScannerView
                products={db.products}
                sales={db.sales}
                settings={db.settings}
                onAddProductToInvoice={(product) => {
                  setPendingInvoiceItems([
                    {
                      lineId: `qr-${product.id}-${Date.now()}`,
                      productId: product.id,
                      name: product.name,
                      quantity: 1,
                      unitPrice: product.unitPrice,
                      costPrice: product.costPrice,
                      unit: product.unit,
                      stockFactor: 1,
                      iconKey: product.iconKey,
                      photoDataUrl: product.photoDataUrl,
                    },
                  ]);
                  setActiveMode('calcul_facture');
                }}
                onOpenInvoice={(sale) => setActiveInvoice(sale)}
                onPairCollaboratorQr={(pair, shop) =>
                  setCollabPairingParams({ pair, shop })
                }
                onBack={() => setActiveMode('launcher')}
              />
            )}

            {activeMode === 'enregistrer_produit' && (
              <ProductRegisterView
                products={db.products}
                settings={db.settings}
                initialEditProductId={editingProductId}
                onClearInitialEdit={() => setEditingProductId(undefined)}
                onAddProduct={handleAddProduct}
                onUpdateProduct={handleUpdateProduct}
                onDeleteProduct={handleDeleteProduct}
                onRestockProduct={handleRestockProduct}
              />
            )}

            {activeMode === 'enregistrer_client' && (
              <CustomersView
                customers={db.customers}
                sales={db.sales}
                settings={db.settings}
                onAddCustomer={handleAddCustomer}
                onStartSaleForCustomer={(custId) => {
                  setPreselectedCustomerId(custId);
                  setActiveMode('calcul_facture');
                }}
                onOpenInvoice={(sale) => setActiveInvoice(sale)}
              />
            )}

            {activeMode === 'servir' && (
              <ServirView
                isManager
                shopId={user.uid}
                actorId={user.uid}
                actorName={db.settings.ownerName || user.displayName || 'Gestionnaire'}
                permissions={[
                  'view_orders',
                  'claim_order',
                  'prepare_order',
                  'deliver_order',
                  'send_order',
                  'view_invoices',
                  'calcul_auto',
                  'scan_qr',
                ]}
                products={db.products}
                customers={db.customers}
                settings={db.settings}
                serveOrders={db.serveOrders || []}
                collaborators={db.collaborators || []}
                onCreateServeOrder={handleCreateServeOrder}
                onClaimServeOrder={handleClaimServeOrder}
                onToggleServeItemGathered={handleToggleServeItemGathered}
                onPrepareServeOrder={handlePrepareServeOrder}
                onDeliverServeOrder={handleDeliverServeOrder}
                onDeleteServeOrder={handleDeleteServeOrder}
                onConvertServeToInvoice={handleConvertServeToInvoice}
                onCreateCollaborator={handleCreateCollaborator}
                onUpdateCollaborator={handleUpdateCollaborator}
                onRegenerateCollaboratorCode={handleRegenerateCollaboratorCode}
                onDeleteCollaborator={handleDeleteCollaborator}
              />
            )}

            {activeMode === 'dettes' && (
              <DebtsView
                debts={db.debts || []}
                customers={db.customers}
                settings={db.settings}
                onAddDebt={handleAddDebt}
                onRecordDebtPayment={handleRecordDebtPayment}
                onDeleteDebt={handleDeleteDebt}
              />
            )}

            {activeMode === 'gestion_commerciale' && (
              <GestionCommercialeView
                uid={user.uid}
                db={db}
                onUpdateDeliveryStatus={handleUpdateDeliveryStatus}
                onOpenInvoice={(sale) => setActiveInvoice(sale)}
                onOpenProductRegister={(editId) => {
                  setEditingProductId(editId);
                  setActiveMode('enregistrer_produit');
                }}
                onDeleteProduct={handleDeleteProduct}
                onStockMovement={handleRecordStockMovement}
                onAddCashMovement={handleAddCashMovement}
                onDeleteCashMovement={handleDeleteCashMovement}
                onSaveInitialCash={handleSaveInitialCash}
                onSaveSettings={persistSettingsToFirestore}
                onImportDatabase={(nextDb) => setDb(nextDb)}
                onReconfigureSector={() => setReconfiguringSector(true)}
              />
            )}
          </div>
        )}
      </main>

      {/* Legal & Complete Guide Footer */}
      <footer className="border-t border-slate-200 bg-white pt-4 pb-20 sm:pb-24 px-4 sm:px-6 no-print">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 text-xs text-slate-500">
          <span>ESPO COMATIQUE · Gestion commerciale</span>
          <div className="flex flex-wrap items-center gap-4 font-semibold text-slate-700">
            <button
              type="button"
              onClick={() => setLegalModalTab('privacy')}
              className="hover:text-emerald-700 cursor-pointer"
            >
              Politique de confidentialité
            </button>
            <button
              type="button"
              onClick={() => setLegalModalTab('terms')}
              className="hover:text-emerald-700 cursor-pointer"
            >
              Conditions d’utilisation
            </button>
            <button
              type="button"
              onClick={() => setLegalModalTab('guide')}
              className="hover:text-emerald-700 cursor-pointer"
            >
              Guide complet
            </button>
            <button
              type="button"
              onClick={() => setShowIntro(true)}
              className="hover:text-emerald-700 cursor-pointer"
            >
              Animation logo
            </button>
          </div>
        </div>
      </footer>

      <BottomNavBar
        activeTab={bottomTab}
        hasActiveFeature={activeMode !== 'launcher'}
        onSelectTab={(tab) => {
          setBottomTab(tab);
          setActiveMode('launcher');
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }}
      />

      <OfflineBanner />

      <InvoiceModal
        key={activeInvoice?.id || 'closed'}
        sale={activeInvoice}
        settings={db.settings}
        onClose={() => setActiveInvoice(null)}
        onSendSaleToServir={handleSendSaleToServir}
      />

      <LegalAndGuideModal
        isOpen={legalModalTab !== null}
        initialTab={legalModalTab || 'guide'}
        onClose={() => setLegalModalTab(null)}
      />
    </div>
  );
}
