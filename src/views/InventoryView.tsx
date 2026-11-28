import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpRight,
  CheckCircle2,
  Download,
  Edit3,
  History,
  Minus,
  Package,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import React, { useMemo, useState } from 'react';
import { ProductIconBadge } from '../components/ProductIcon';
import {
  DEFAULT_STOCK_IN_REASONS,
  DEFAULT_STOCK_OUT_REASONS,
} from '../data/sectors';
import type { CompanySettings, Product, StockMovement } from '../types';
import {
  calculateMarginPercent,
  downloadCsv,
  formatDateTime,
  formatMoney,
} from '../utils/invoiceUtils';

interface InventoryViewProps {
  products: Product[];
  stockMovements: StockMovement[];
  settings: CompanySettings;
  onOpenProductRegister: (editProductId?: string) => void;
  onDeleteProduct: (id: string) => void;
  onStockMovement: (
    productId: string,
    type: 'in' | 'out',
    quantity: number,
    reason: string
  ) => void;
}

export const InventoryView: React.FC<InventoryViewProps> = ({
  products,
  stockMovements,
  settings,
  onOpenProductRegister,
  onDeleteProduct,
  onStockMovement,
}) => {
  const [filter, setFilter] = useState<'all' | 'low' | 'out'>('all');
  const [search, setSearch] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Stock Movement Modal State
  const [movementTarget, setMovementTarget] = useState<{
    product: Product;
    type: 'in' | 'out';
  } | null>(null);
  const [movementQty, setMovementQty] = useState<number>(1);
  const [movementReason, setMovementReason] = useState<string>(
    DEFAULT_STOCK_IN_REASONS[0]
  );
  const [manualReason, setManualReason] = useState<string>('');

  const openMovementModal = (product: Product, type: 'in' | 'out') => {
    setMovementTarget({ product, type });
    setMovementQty(1);
    setMovementReason(
      type === 'in' ? DEFAULT_STOCK_IN_REASONS[0] : DEFAULT_STOCK_OUT_REASONS[0]
    );
    setManualReason('');
  };

  const handleConfirmMovement = (e: React.FormEvent) => {
    e.preventDefault();
    if (!movementTarget || movementQty <= 0) return;
    const finalReason = manualReason.trim() || movementReason;
    onStockMovement(
      movementTarget.product.id,
      movementTarget.type,
      movementQty,
      finalReason
    );
    setMovementTarget(null);
  };

  const stats = useMemo(() => {
    let lowCount = 0;
    let outCount = 0;
    let totalCostValue = 0;
    let totalSaleValue = 0;

    for (const p of products) {
      if (p.stock <= 0) outCount += 1;
      else if (p.stock <= p.minStock) lowCount += 1;
      totalCostValue += p.stock * p.costPrice;
      totalSaleValue += p.stock * p.unitPrice;
    }

    return {
      totalSkus: products.length,
      lowCount,
      outCount,
      criticalTotal: lowCount + outCount,
      totalCostValue,
      totalSaleValue,
      potentialProfit: totalSaleValue - totalCostValue,
    };
  }, [products]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((p) => {
      if (filter === 'low' && !(p.stock > 0 && p.stock <= p.minStock)) return false;
      if (filter === 'out' && p.stock > 0) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.barcode.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q)
      );
    });
  }, [products, filter, search]);

  const handleExportCsv = () => {
    downloadCsv(
      `inventaire-${new Date().toISOString().slice(0, 10)}.csv`,
      [
        'Produit',
        'Code-barres',
        'Catégorie',
        'Unité',
        'Stock initial',
        'Stock actuel',
        'Seuil critique',
        "Coût d'achat",
        'Prix de vente',
        'Marge unitaire',
        'Marge %',
      ],
      products.map((p) => [
        p.name,
        p.barcode,
        p.category,
        p.unit,
        p.initialStock,
        p.stock,
        p.minStock,
        p.costPrice,
        p.unitPrice,
        p.unitPrice - p.costPrice,
        `${calculateMarginPercent(p.costPrice, p.unitPrice)}%`,
      ])
    );
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-medium text-slate-500">Produits enregistrés</p>
          <p className="mt-1.5 font-mono text-2xl font-bold text-slate-900 tabular-nums">
            {stats.totalSkus}
          </p>
          <p className="mt-1 text-xs text-slate-500">Références actives</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-medium text-slate-500">Alertes stock critique</p>
          <p
            className={`mt-1.5 font-mono text-2xl font-bold tabular-nums ${
              stats.criticalTotal > 0 ? 'text-amber-700' : 'text-emerald-700'
            }`}
          >
            {stats.criticalTotal}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {stats.outCount} en rupture · {stats.lowCount} bas
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-medium text-slate-500">Valeur achat (Stock)</p>
          <p className="mt-1.5 font-mono text-2xl font-bold text-slate-900 tabular-nums">
            {formatMoney(stats.totalCostValue, settings.currency)}
          </p>
          <p className="mt-1 text-xs text-slate-500">Capital immobilisé</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-medium text-slate-500">Marge potentielle</p>
          <p className="mt-1.5 font-mono text-2xl font-bold text-emerald-700 tabular-nums">
            +{formatMoney(stats.potentialProfit, settings.currency)}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Vente : {formatMoney(stats.totalSaleValue, settings.currency)}
          </p>
        </div>
      </div>

      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1 rounded-lg border border-slate-200 bg-white p-1">
            {[
              { id: 'all' as const, label: `Tous (${products.length})` },
              { id: 'low' as const, label: `Critique (${stats.lowCount})` },
              { id: 'out' as const, label: `Rupture (${stats.outCount})` },
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setFilter(t.id)}
                className={`rounded-md px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                  filter === t.id
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          <div className="relative w-full sm:w-64">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Rechercher nom ou code..."
              className="w-full rounded-lg border border-slate-200 bg-white py-2.5 pl-9 pr-3 text-sm focus:border-emerald-600 focus:outline-none"
            />
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap cursor-pointer"
          >
            <Download className="h-4 w-4" />
            <span>Exporter CSV</span>
          </button>
          <button
            type="button"
            onClick={() => onOpenProductRegister()}
            className="inline-flex items-center gap-2 rounded-lg bg-emerald-700 px-4 py-2.5 text-xs font-semibold text-white hover:bg-emerald-800 whitespace-nowrap cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            <span>Enregistrer produit</span>
          </button>
        </div>
      </div>

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        {filtered.length === 0 ? (
          <div className="p-10 text-center">
            <Package className="mx-auto h-10 w-10 text-slate-300" />
            <p className="mt-2 text-sm font-semibold text-slate-900">
              Aucun produit dans cette liste
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Cliquez sur « Enregistrer produit » pour ajouter votre premier article avec photo et prix.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                <tr>
                  <th className="py-3 pl-5 pr-3">Produit</th>
                  <th className="py-3 px-3 text-right">Coût achat</th>
                  <th className="py-3 px-3 text-right">Prix vente</th>
                  <th className="py-3 px-3 text-right">Marge</th>
                  <th className="py-3 px-3 text-right">Stock (Init.)</th>
                  <th className="py-3 px-3">État</th>
                  <th className="py-3 pl-3 pr-5 text-right">Mouvements & Édition</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((p) => {
                  const unitMargin = p.unitPrice - p.costPrice;
                  const marginPct = calculateMarginPercent(p.costPrice, p.unitPrice);
                  const isOut = p.stock <= 0;
                  const isLow = p.stock > 0 && p.stock <= p.minStock;

                  return (
                    <tr key={p.id} className="hover:bg-slate-50/70">
                      <td className="py-3 pl-5 pr-3">
                        <div className="flex items-center gap-3">
                          <ProductIconBadge
                            iconKey={p.iconKey}
                            photoDataUrl={p.photoDataUrl}
                            alt={p.name}
                            size="sm"
                          />
                          <div>
                            <p className="font-semibold text-slate-900">{p.name}</p>
                            <p className="text-[11px] text-slate-500">
                              {p.category} · {p.unit} ·{' '}
                              <span className="font-mono">{p.barcode}</span>
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-600">
                        {formatMoney(p.costPrice, settings.currency)}
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums font-semibold text-slate-900">
                        {formatMoney(p.unitPrice, settings.currency)}
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums">
                        <span className="font-semibold text-emerald-700">
                          +{formatMoney(unitMargin, settings.currency)}
                        </span>
                        <span className="block text-[11px] text-slate-500">
                          {marginPct}%
                        </span>
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums">
                        <span className="font-bold text-slate-900">{p.stock}</span>
                        <span className="text-xs text-slate-400">
                          {' '}
                          / {p.initialStock} {p.unit}
                        </span>
                      </td>
                      <td className="py-3 px-3">
                        {isOut ? (
                          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-red-700">
                            <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                            <span>Rupture</span>
                          </span>
                        ) : isLow ? (
                          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-700">
                            <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                            <span>Critique (≤{p.minStock})</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700">
                            <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                            <span>Normal</span>
                          </span>
                        )}
                      </td>
                      <td className="py-3 pl-3 pr-5">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => openMovementModal(p, 'in')}
                            className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 cursor-pointer"
                            title="Augmenter le stock"
                          >
                            <Plus className="h-3.5 w-3.5" />
                            <span>Entrée</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => openMovementModal(p, 'out')}
                            className="inline-flex items-center gap-1 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-xs font-semibold text-amber-800 hover:bg-amber-100 cursor-pointer"
                            title="Diminuer le stock"
                          >
                            <Minus className="h-3.5 w-3.5" />
                            <span>Sortie</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => onOpenProductRegister(p.id)}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
                            aria-label={`Modifier ${p.name}`}
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                            <span>Modifier</span>
                          </button>
                          {confirmDeleteId === p.id ? (
                            <button
                              type="button"
                              onClick={() => {
                                onDeleteProduct(p.id);
                                setConfirmDeleteId(null);
                              }}
                              className="rounded-lg bg-red-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-red-700 cursor-pointer"
                            >
                              Confirmer
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(p.id)}
                              className="rounded-lg border border-slate-200 bg-white p-2 text-slate-400 hover:border-red-200 hover:text-red-600 cursor-pointer"
                              aria-label={`Supprimer ${p.name}`}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Stock Movement Log */}
      <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <div className="border-b border-slate-200 px-5 py-4 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <History className="h-4 w-4 text-emerald-700" />
            <h3 className="text-base font-bold text-slate-900">
              Historique des mouvements de stock ({stockMovements.length})
            </h3>
          </div>
          <span className="text-xs text-slate-500">
            Augmentations (+) & Diminutions (-)
          </span>
        </div>

        {stockMovements.length === 0 ? (
          <p className="p-6 text-center text-xs text-slate-500">
            Aucun mouvement enregistré pour le moment. Utilisez « Entrée » ou « Sortie » sur un produit, ou validez une vente.
          </p>
        ) : (
          <div className="divide-y divide-slate-100 max-h-80 overflow-y-auto">
            {stockMovements.slice(0, 40).map((m) => (
              <div
                key={m.id}
                className="flex items-center justify-between gap-3 px-5 py-3 text-xs"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div
                    className={`flex h-8 w-8 items-center justify-center rounded-lg shrink-0 ${
                      m.type === 'in'
                        ? 'bg-emerald-50 text-emerald-700'
                        : 'bg-amber-50 text-amber-700'
                    }`}
                  >
                    {m.type === 'in' ? (
                      <ArrowDownLeft className="h-4 w-4" />
                    ) : (
                      <ArrowUpRight className="h-4 w-4" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <p className="font-semibold text-slate-900 truncate">
                      {m.productName}
                    </p>
                    <p className="text-slate-500 truncate">
                      {m.reason} · {formatDateTime(m.createdAt)}
                    </p>
                  </div>
                </div>

                <span
                  className={`font-mono text-sm font-bold tabular-nums shrink-0 ${
                    m.type === 'in' ? 'text-emerald-700' : 'text-amber-700'
                  }`}
                >
                  {m.type === 'in' ? '+' : '-'}
                  {m.quantity} {m.unit}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Stock Movement Modal */}
      {movementTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white overflow-hidden">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
              <h3 className="text-base font-bold text-slate-900">
                {movementTarget.type === 'in'
                  ? `Augmenter le stock · ${movementTarget.product.name}`
                  : `Diminuer le stock · ${movementTarget.product.name}`}
              </h3>
              <button
                type="button"
                onClick={() => setMovementTarget(null)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleConfirmMovement} className="p-5 space-y-4">
              <div className="rounded-lg bg-slate-50 border border-slate-200 p-3 flex items-center justify-between text-xs">
                <span className="text-slate-600">Stock actuel :</span>
                <span className="font-mono font-bold text-slate-900">
                  {movementTarget.product.stock} {movementTarget.product.unit}
                </span>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Quantité ({movementTarget.product.unit})
                </label>
                <input
                  type="number"
                  min={0.1}
                  step="any"
                  required
                  value={movementQty}
                  onChange={(e) => setMovementQty(Number(e.target.value))}
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-base font-mono font-bold focus:border-emerald-600 focus:bg-white focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Motif par défaut
                </label>
                <select
                  value={movementReason}
                  onChange={(e) => setMovementReason(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5 text-xs focus:border-emerald-600 focus:bg-white focus:outline-none"
                >
                  {(movementTarget.type === 'in'
                    ? DEFAULT_STOCK_IN_REASONS
                    : DEFAULT_STOCK_OUT_REASONS
                  ).map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Ou saisir un motif manuellement (optionnel)
                </label>
                <input
                  type="text"
                  value={manualReason}
                  onChange={(e) => setManualReason(e.target.value)}
                  placeholder="Ex : Arrivage fournisseur Matadi, casse dépôt..."
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs focus:border-emerald-600 focus:bg-white focus:outline-none"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setMovementTarget(null)}
                  className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 cursor-pointer"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  className={`rounded-lg px-5 py-2 text-xs font-bold text-white cursor-pointer ${
                    movementTarget.type === 'in'
                      ? 'bg-emerald-700 hover:bg-emerald-800'
                      : 'bg-amber-700 hover:bg-amber-800'
                  }`}
                >
                  {movementTarget.type === 'in'
                    ? 'Valider augmentation (+)'
                    : 'Valider diminution (-)'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
