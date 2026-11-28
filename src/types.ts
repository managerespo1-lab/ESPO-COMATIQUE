export type ProductIconKey =
  | 'droplets'
  | 'cup-soda'
  | 'milk'
  | 'shopping-bag'
  | 'wheat'
  | 'sparkles'
  | 'package'
  | 'coffee';

export interface ProductUnitVariant {
  id: string;
  unit: string;
  price: number;
  costPrice: number;
  stockFactor: number;
}

export interface Product {
  id: string;
  name: string;
  barcode: string;
  category: string;
  iconKey: ProductIconKey;
  photoDataUrl?: string;
  initialStock: number;
  stock: number;
  minStock: number;
  costPrice: number;
  unitPrice: number;
  unit: string;
  unitVariants?: ProductUnitVariant[];
  aliases: string[];
  updatedAt: string;
}

export interface Customer {
  id: string;
  name: string;
  phone: string;
  address: string;
  notes: string;
  createdAt: string;
}

export interface CartItem {
  lineId: string;
  productId?: string;
  name: string;
  quantity: number;
  unitPrice: number;
  costPrice: number;
  unit: string;
  stockFactor?: number;
  iconKey?: ProductIconKey;
  photoDataUrl?: string;
}

export type PaymentMethod = 'cash' | 'mobile_money' | 'card' | 'custom';

export type DeliveryMode = 'pickup' | 'delivery';

export type DeliveryStatus = 'preparing' | 'en_route' | 'delivered';

export interface DeliveryInfo {
  mode: DeliveryMode;
  status: DeliveryStatus;
  address?: string;
  courierName?: string;
  targetMinutes: number;
  dispatchedAt: string;
  deliveredAt?: string;
}

export interface SaleItem {
  productId?: string;
  name: string;
  quantity: number;
  unitPrice: number;
  costPrice: number;
  unit: string;
  stockFactor?: number;
}

export type CashCurrency = 'CDF' | 'USD';

export type CashOperationNature =
  | 'vente_app'
  | 'vente_manuelle'
  | 'achat'
  | 'depense'
  | 'apport'
  | 'dette'
  | 'retrait'
  | 'autre';

export interface Sale {
  id: string;
  invoiceNumber: string;
  createdAt: string;
  items: SaleItem[];
  totalAmount: number;
  totalCost: number;
  totalProfit: number;
  currency?: CashCurrency;
  paymentMethod: PaymentMethod;
  paymentLabel?: string;
  customerId?: string;
  customerName: string;
  customerPhone?: string;
  voiceNote?: string;
  delivery: DeliveryInfo;
}

export interface StockMovement {
  id: string;
  productId: string;
  productName: string;
  type: 'in' | 'out';
  quantity: number;
  unit: string;
  reason: string;
  createdAt: string;
}

export interface CashMovement {
  id: string;
  type: 'in' | 'out';
  amount: number;
  currency?: CashCurrency;
  nature?: CashOperationNature;
  source?: 'app' | 'manual';
  category: string;
  note: string;
  createdAt: string;
}

export type DebtKind = 'receivable' | 'payable';

export interface DebtPayment {
  id: string;
  amount: number;
  note: string;
  recordedInCash: boolean;
  paidAt: string;
}

export interface DebtRecord {
  id: string;
  kind: DebtKind;
  personName: string;
  personPhone?: string;
  customerId?: string;
  currency: CashCurrency;
  totalAmount: number;
  paidAmount: number;
  dueDate?: string;
  description: string;
  payments: DebtPayment[];
  createdAt: string;
  updatedAt: string;
}

export type ServeDestination = 'facturier' | 'livreur';
export type ServeOrderStatus = 'pending' | 'claimed' | 'prepared' | 'delivered';

export interface ServeOrderItem {
  lineId: string;
  productId?: string;
  name: string;
  quantity: number;
  unit: string;
  unitPrice?: number;
  costPrice?: number;
  gathered: boolean;
}

export interface ServeOrder {
  id: string;
  orderNumber: string;
  senderName: string;
  customerLabel: string;
  destination: ServeDestination;
  courierOrCounterNote: string;
  rawRequestText: string;
  status: ServeOrderStatus;
  invoiceNumber?: string;
  saleId?: string;
  totalAmount?: number;
  currencyLabel?: string;
  claimedByDeviceId?: string;
  claimedByName?: string;
  preparedByName?: string;
  deliveredByName?: string;
  claimedAt?: string;
  preparedAt?: string;
  deliveredAt?: string;
  items: ServeOrderItem[];
  createdAt: string;
  updatedAt: string;
}

export type CollaboratorRole =
  | 'chargeur'
  | 'livreur'
  | 'facturier'
  | 'polyvalent';

export type CollaboratorPermission =
  | 'view_orders'
  | 'claim_order'
  | 'prepare_order'
  | 'deliver_order'
  | 'send_order'
  | 'view_invoices'
  | 'calcul_auto'
  | 'scan_qr';

export interface CollaboratorDevice {
  id: string;
  label: string;
  role: CollaboratorRole;
  permissions: CollaboratorPermission[];
  active: boolean;
  pairingId: string;
  pairedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface CollaboratorSession {
  token: string;
  shopId: string;
  companyName: string;
  sectorLabel: string;
  currency: string;
  deviceId: string;
  label: string;
  role: CollaboratorRole;
  permissions: CollaboratorPermission[];
}

export interface LicenseActivationState {
  activated: boolean;
  keyHash?: string;
  keyMasked?: string;
  boundEmail?: string;
  activatedAt?: string;
  provider?: 'whatsapp_manual' | 'mobile_money_api' | 'owner_admin';
  signedReceipt?: string;
}

export type CurrencyCode = 'CDF' | 'USD';

export interface CompanySettings {
  configured: boolean;
  companyName: string;
  sectorId: string;
  sectorLabel: string;
  activityLabel: string;
  customSectorPhotoDataUrl?: string;
  ownerName: string;
  phone: string;
  address: string;
  taxId: string;
  currency: CurrencyCode;
  receiptFooter: string;
  autoPrintReceipt: boolean;
}

export type HomeFeatureMode =
  | 'launcher'
  | 'calcul_auto'
  | 'calcul_facture'
  | 'servir'
  | 'dettes'
  | 'scan_auto'
  | 'scan_qr'
  | 'enregistrer_produit'
  | 'enregistrer_client'
  | 'gestion_commerciale';

export type BottomNavTab = 'accueil' | 'fonctions' | 'profil';

export type CommercialSubTab =
  | 'inventory'
  | 'cash'
  | 'deliveries'
  | 'analytics'
  | 'settings';
