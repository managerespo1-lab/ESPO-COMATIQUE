import type {
  CashMovement,
  CollaboratorDevice,
  CompanySettings,
  Customer,
  DebtRecord,
  LicenseActivationState,
  Product,
  Sale,
  ServeOrder,
  ServeOrderStatus,
  StockMovement,
} from '../types';
import { normalizeAppCurrency } from '../utils/invoiceUtils';

export interface LocalDatabase {
  products: Product[];
  customers: Customer[];
  sales: Sale[];
  stockMovements: StockMovement[];
  cashMovements: CashMovement[];
  debts: DebtRecord[];
  serveOrders: ServeOrder[];
  collaborators: CollaboratorDevice[];
  initialCashCDF: number;
  initialCashUSD: number;
  settings: CompanySettings;
  license?: LicenseActivationState;
  nextInvoiceSeq: number;
  nextServeSeq: number;
  lastSavedAt: string;
}

function normalizeServeStatus(status: string | undefined): ServeOrderStatus {
  if (status === 'gathering' || status === 'claimed') return 'claimed';
  if (status === 'ready' || status === 'prepared') return 'prepared';
  if (status === 'handed_over' || status === 'delivered') return 'delivered';
  return 'pending';
}

export function getStorageKey(uid: string): string {
  return `espocomatique_db_${uid}_v1`;
}

export function getEmptySettings(ownerName = ''): CompanySettings {
  return {
    configured: false,
    companyName: '',
    sectorId: 'aliment',
    sectorLabel: 'Alimentation & Boissons',
    activityLabel: 'Épicerie générale / Alimentation',
    customSectorPhotoDataUrl: undefined,
    ownerName,
    phone: '',
    address: '',
    taxId: '',
    currency: 'CDF',
    receiptFooter: 'Merci pour votre confiance · ESPO COMATIQUE.',
    autoPrintReceipt: false,
  };
}

export function getEmptyDatabase(ownerName = ''): LocalDatabase {
  return {
    products: [],
    customers: [],
    sales: [],
    stockMovements: [],
    cashMovements: [],
    debts: [],
    serveOrders: [],
    collaborators: [],
    initialCashCDF: 0,
    initialCashUSD: 0,
    settings: getEmptySettings(ownerName),
    license: undefined,
    nextInvoiceSeq: 1001,
    nextServeSeq: 101,
    lastSavedAt: new Date().toISOString(),
  };
}

export function loadDatabase(uid: string, fallbackOwnerName = ''): LocalDatabase {
  const key = getStorageKey(uid);
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) {
      return getEmptyDatabase(fallbackOwnerName);
    }
    const parsed = JSON.parse(raw) as Partial<LocalDatabase>;
    return {
      products: Array.isArray(parsed.products) ? parsed.products : [],
      customers: Array.isArray(parsed.customers) ? parsed.customers : [],
      sales: Array.isArray(parsed.sales) ? parsed.sales : [],
      stockMovements: Array.isArray(parsed.stockMovements)
        ? parsed.stockMovements
        : [],
      cashMovements: Array.isArray(parsed.cashMovements)
        ? parsed.cashMovements
        : [],
      debts: Array.isArray(parsed.debts) ? parsed.debts : [],
      serveOrders: Array.isArray(parsed.serveOrders)
        ? parsed.serveOrders.map((o) => ({
            ...o,
            status: normalizeServeStatus(o.status),
          }))
        : [],
      collaborators: Array.isArray(parsed.collaborators)
        ? parsed.collaborators
        : [],
      initialCashCDF:
        typeof parsed.initialCashCDF === 'number' && !Number.isNaN(parsed.initialCashCDF)
          ? parsed.initialCashCDF
          : 0,
      initialCashUSD:
        typeof parsed.initialCashUSD === 'number' && !Number.isNaN(parsed.initialCashUSD)
          ? parsed.initialCashUSD
          : 0,
      settings: parsed.settings
        ? {
            ...getEmptySettings(fallbackOwnerName),
            ...parsed.settings,
            currency: normalizeAppCurrency(parsed.settings.currency),
          }
        : getEmptySettings(fallbackOwnerName),
      license:
        parsed.license && typeof parsed.license === 'object'
          ? {
              activated: Boolean(parsed.license.activated),
              keyMasked: parsed.license.keyMasked,
              activatedAt: parsed.license.activatedAt,
              provider: parsed.license.provider,
              signedReceipt: parsed.license.signedReceipt,
            }
          : undefined,
      nextInvoiceSeq:
        typeof parsed.nextInvoiceSeq === 'number' && parsed.nextInvoiceSeq > 0
          ? parsed.nextInvoiceSeq
          : 1001,
      nextServeSeq:
        typeof parsed.nextServeSeq === 'number' && parsed.nextServeSeq > 0
          ? parsed.nextServeSeq
          : 101,
      lastSavedAt: parsed.lastSavedAt || new Date().toISOString(),
    };
  } catch {
    return getEmptyDatabase(fallbackOwnerName);
  }
}

export function saveDatabase(uid: string, db: LocalDatabase): void {
  const key = getStorageKey(uid);
  try {
    const payload: LocalDatabase = {
      ...db,
      lastSavedAt: new Date().toISOString(),
    };
    window.localStorage.setItem(key, JSON.stringify(payload));
  } catch (err) {
    console.error('Erreur de sauvegarde locale:', err);
  }
}

export function formatInvoiceNumber(seq: number): string {
  return `FAC-${seq}`;
}

export function formatServeNumber(seq: number): string {
  return `SRV-${seq}`;
}

export function getStorageSizeKB(uid: string): number {
  try {
    const raw = window.localStorage.getItem(getStorageKey(uid)) ?? '';
    return Math.round((new Blob([raw]).size / 1024) * 10) / 10;
  } catch {
    return 0;
  }
}
