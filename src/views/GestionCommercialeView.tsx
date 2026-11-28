import { BarChart3, Boxes, Settings, Truck, Wallet } from 'lucide-react';
import React, { useState } from 'react';
import type { LocalDatabase } from '../store/storage';
import type {
  CashMovement,
  CommercialSubTab,
  CompanySettings,
  DeliveryStatus,
  Product,
  Sale,
} from '../types';
import { AnalyticsView } from './AnalyticsView';
import { CashMovementsView } from './CashMovementsView';
import { DeliveriesView } from './DeliveriesView';
import { InventoryView } from './InventoryView';
import { SettingsView } from './SettingsView';

interface GestionCommercialeViewProps {
  uid: string;
  db: LocalDatabase;
  onUpdateDeliveryStatus: (saleId: string, status: DeliveryStatus) => void;
  onOpenInvoice: (sale: Sale) => void;
  onOpenProductRegister: (editProductId?: string) => void;
  onDeleteProduct: (id: string) => void;
  onStockMovement: (
    productId: string,
    type: 'in' | 'out',
    quantity: number,
    reason: string
  ) => void;
  onAddCashMovement: (movement: Omit<CashMovement, 'id' | 'createdAt'>) => void;
  onDeleteCashMovement: (id: string) => void;
  onSaveInitialCash: (cdf: number, usd: number) => void;
  onSaveSettings: (next: CompanySettings) => Promise<void>;
  onImportDatabase: (next: LocalDatabase) => void;
  onReconfigureSector: () => void;
}

export const GestionCommercialeView: React.FC<GestionCommercialeViewProps> = ({
  uid,
  db,
  onUpdateDeliveryStatus,
  onOpenInvoice,
  onOpenProductRegister,
  onDeleteProduct,
  onStockMovement,
  onAddCashMovement,
  onDeleteCashMovement,
  onSaveInitialCash,
  onSaveSettings,
  onImportDatabase,
  onReconfigureSector,
}) => {
  const [subTab, setSubTab] = useState<CommercialSubTab>('inventory');

  const tabs: {
    id: CommercialSubTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }[] = [
    { id: 'inventory', label: 'Stocks & Mouvements', icon: Boxes },
    { id: 'cash', label: 'Caisse & Mouvements', icon: Wallet },
    { id: 'deliveries', label: 'Livraisons Rapides', icon: Truck },
    { id: 'analytics', label: 'Bilans & Rapports', icon: BarChart3 },
    { id: 'settings', label: 'Entreprise & Données', icon: Settings },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-slate-200 bg-white p-1.5">
        {tabs.map((t) => {
          const Icon = t.icon;
          const active = subTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setSubTab(t.id)}
              className={`inline-flex items-center gap-2 rounded-lg px-4 py-2.5 text-sm font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                active
                  ? 'bg-emerald-700 text-white'
                  : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span>{t.label}</span>
            </button>
          );
        })}
      </div>

      {subTab === 'inventory' && (
        <InventoryView
          products={db.products as Product[]}
          stockMovements={db.stockMovements || []}
          settings={db.settings}
          onOpenProductRegister={onOpenProductRegister}
          onDeleteProduct={onDeleteProduct}
          onStockMovement={onStockMovement}
        />
      )}

      {subTab === 'cash' && (
        <CashMovementsView
          sales={db.sales}
          cashMovements={db.cashMovements || []}
          initialCashCDF={db.initialCashCDF || 0}
          initialCashUSD={db.initialCashUSD || 0}
          settings={db.settings}
          onSaveInitialCash={onSaveInitialCash}
          onAddCashMovement={onAddCashMovement}
          onDeleteCashMovement={onDeleteCashMovement}
        />
      )}

      {subTab === 'deliveries' && (
        <DeliveriesView
          sales={db.sales}
          settings={db.settings}
          onUpdateDeliveryStatus={onUpdateDeliveryStatus}
          onOpenInvoice={onOpenInvoice}
        />
      )}

      {subTab === 'analytics' && (
        <AnalyticsView
          sales={db.sales}
          products={db.products}
          settings={db.settings}
          onOpenInvoice={onOpenInvoice}
        />
      )}

      {subTab === 'settings' && (
        <SettingsView
          uid={uid}
          settings={db.settings}
          db={db}
          onSaveSettings={onSaveSettings}
          onImportDatabase={onImportDatabase}
          onReconfigureSector={onReconfigureSector}
        />
      )}
    </div>
  );
};
