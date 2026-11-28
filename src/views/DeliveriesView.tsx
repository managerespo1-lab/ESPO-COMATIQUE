import {
  CheckCircle2,
  Clock,
  MapPin,
  MessageCircle,
  Navigation,
  PackageCheck,
  Phone,
  Receipt,
  Truck,
} from 'lucide-react';
import React, { useMemo, useState } from 'react';
import type { CompanySettings, DeliveryStatus, Sale } from '../types';
import {
  buildWhatsAppLink,
  formatDateTime,
  formatMoney,
} from '../utils/invoiceUtils';

interface DeliveriesViewProps {
  sales: Sale[];
  settings: CompanySettings;
  onUpdateDeliveryStatus: (saleId: string, status: DeliveryStatus) => void;
  onOpenInvoice: (sale: Sale) => void;
}

export const DeliveriesView: React.FC<DeliveriesViewProps> = ({
  sales,
  settings,
  onUpdateDeliveryStatus,
  onOpenInvoice,
}) => {
  const [filter, setFilter] = useState<'active' | 'delivered' | 'all'>('active');

  const deliverySales = useMemo(
    () =>
      sales
        .filter((s) => s.delivery.mode === 'delivery')
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()),
    [sales]
  );

  const metrics = useMemo(() => {
    const active = deliverySales.filter((s) => s.delivery.status !== 'delivered');
    const delivered = deliverySales.filter((s) => s.delivery.status === 'delivered');

    let totalDurationMin = 0;
    let durationCount = 0;
    let onTimeCount = 0;

    for (const s of delivered) {
      if (s.delivery.deliveredAt && s.delivery.dispatchedAt) {
        const mins = Math.max(
          1,
          Math.round(
            (new Date(s.delivery.deliveredAt).getTime() -
              new Date(s.delivery.dispatchedAt).getTime()) /
              60000
          )
        );
        totalDurationMin += mins;
        durationCount += 1;
        if (s.delivery.targetMinutes <= 0 || mins <= s.delivery.targetMinutes) {
          onTimeCount += 1;
        }
      }
    }

    return {
      activeCount: active.length,
      deliveredCount: delivered.length,
      avgMinutes: durationCount > 0 ? Math.round(totalDurationMin / durationCount) : 16,
      onTimeRate:
        durationCount > 0 ? Math.round((onTimeCount / durationCount) * 100) : 100,
    };
  }, [deliverySales]);

  const filtered = useMemo(() => {
    if (filter === 'active') {
      return deliverySales.filter((s) => s.delivery.status !== 'delivered');
    }
    if (filter === 'delivered') {
      return deliverySales.filter((s) => s.delivery.status === 'delivered');
    }
    return deliverySales;
  }, [deliverySales, filter]);

  const getElapsedMinutes = (sale: Sale) => {
    const end = sale.delivery.deliveredAt
      ? new Date(sale.delivery.deliveredAt).getTime()
      : Date.now();
    return Math.max(
      1,
      Math.round((end - new Date(sale.delivery.dispatchedAt).getTime()) / 60000)
    );
  };

  return (
    <div className="space-y-6">
      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-medium text-slate-500">Livraisons en cours</p>
          <p className="mt-1.5 font-mono text-2xl font-bold text-slate-900 tabular-nums">
            {metrics.activeCount}
          </p>
          <p className="mt-1 text-xs text-slate-500">À préparer ou en route</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-medium text-slate-500">Livrées avec succès</p>
          <p className="mt-1.5 font-mono text-2xl font-bold text-emerald-700 tabular-nums">
            {metrics.deliveredCount}
          </p>
          <p className="mt-1 text-xs text-slate-500">Historique complet</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-medium text-slate-500">Rapidité moyenne</p>
          <p className="mt-1.5 font-mono text-2xl font-bold text-slate-900 tabular-nums">
            {metrics.avgMinutes} min
          </p>
          <p className="mt-1 text-xs text-slate-500">De la caisse au client</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-medium text-slate-500">Ponctualité</p>
          <p className="mt-1.5 font-mono text-2xl font-bold text-slate-900 tabular-nums">
            {metrics.onTimeRate}%
          </p>
          <p className="mt-1 text-xs text-slate-500">Dans le délai promis</p>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1 rounded-lg border border-slate-200 bg-white p-1">
          {[
            { id: 'active' as const, label: `En cours (${metrics.activeCount})` },
            { id: 'delivered' as const, label: `Livrées (${metrics.deliveredCount})` },
            { id: 'all' as const, label: `Toutes (${deliverySales.length})` },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={`rounded-md px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                filter === tab.id
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Delivery Cards */}
      {filtered.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-10 text-center">
          <Truck className="mx-auto h-10 w-10 text-slate-300" />
          <h3 className="mt-3 text-base font-semibold text-slate-900">
            Aucune livraison dans cette vue
          </h3>
          <p className="mt-1 text-sm text-slate-500">
            Lors d’une vente en caisse, sélectionnez « Livraison rapide » pour suivre le colis ici.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {filtered.map((sale) => {
            const elapsed = getElapsedMinutes(sale);
            const isDelivered = sale.delivery.status === 'delivered';
            const isLate = !isDelivered && elapsed > sale.delivery.targetMinutes;

            const statusLabel =
              sale.delivery.status === 'preparing'
                ? 'En préparation'
                : sale.delivery.status === 'en_route'
                  ? 'En route'
                  : 'Livré';

            const statusStyle =
              sale.delivery.status === 'delivered'
                ? 'text-emerald-700 bg-emerald-50 border-emerald-200'
                : sale.delivery.status === 'en_route'
                  ? 'text-amber-800 bg-amber-50 border-amber-200'
                  : 'text-slate-700 bg-slate-100 border-slate-200';

            const whatsAppNotifyUrl = buildWhatsAppLink(
              sale.customerPhone,
              `Bonjour ${sale.customerName}, votre commande ${sale.invoiceNumber} (${formatMoney(
                sale.totalAmount,
                settings.currency
              )}) est ${
                sale.delivery.status === 'en_route'
                  ? 'en route avec notre livreur'
                  : sale.delivery.status === 'delivered'
                    ? 'bien livrée. Merci'
                    : 'en préparation'
              }. — ${settings.companyName}`
            );

            return (
              <div
                key={sale.id}
                className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 space-y-4"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2 text-xs text-slate-500">
                      <span className="font-mono font-semibold text-slate-900">
                        {sale.invoiceNumber}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{formatDateTime(sale.createdAt)}</span>
                    </div>
                    <h3 className="mt-1 text-base font-bold text-slate-900">
                      {sale.customerName}
                    </h3>
                  </div>

                  <span
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-semibold ${statusStyle}`}
                  >
                    {sale.delivery.status === 'delivered' ? (
                      <CheckCircle2 className="h-3.5 w-3.5" />
                    ) : sale.delivery.status === 'en_route' ? (
                      <Navigation className="h-3.5 w-3.5" />
                    ) : (
                      <Clock className="h-3.5 w-3.5" />
                    )}
                    <span>{statusLabel}</span>
                  </span>
                </div>

                <div className="space-y-1.5 text-sm text-slate-600">
                  <div className="flex items-start gap-2">
                    <MapPin className="h-4 w-4 text-slate-400 mt-0.5 shrink-0" />
                    <span>{sale.delivery.address || 'Adresse non renseignée'}</span>
                  </div>
                  <div className="flex flex-wrap items-center gap-4 text-xs text-slate-500">
                    <span className="inline-flex items-center gap-1.5">
                      <Truck className="h-3.5 w-3.5" />
                      <span>Livreur : {sale.delivery.courierName || 'Assigné comptoir'}</span>
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 font-mono tabular-nums font-medium ${
                        isLate ? 'text-red-700' : 'text-slate-600'
                      }`}
                    >
                      <Clock className="h-3.5 w-3.5" />
                      <span>
                        {elapsed} min / obj. {sale.delivery.targetMinutes} min
                      </span>
                    </span>
                  </div>
                </div>

                <div className="border-t border-slate-100 pt-3 flex items-center justify-between text-xs">
                  <span className="text-slate-600 truncate pr-3">
                    {sale.items.map((i) => `${i.quantity}× ${i.name}`).join(', ')}
                  </span>
                  <span className="font-mono text-sm font-bold text-slate-900 tabular-nums shrink-0">
                    {formatMoney(sale.totalAmount, settings.currency)}
                  </span>
                </div>

                {/* One-tap intuitive icon actions */}
                <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3">
                  {sale.delivery.status === 'preparing' && (
                    <button
                      type="button"
                      onClick={() => onUpdateDeliveryStatus(sale.id, 'en_route')}
                      className="inline-flex flex-1 items-center justify-center gap-2 rounded-lg bg-slate-900 px-3.5 py-2.5 text-xs font-semibold text-white hover:bg-slate-800 cursor-pointer"
                    >
                      <Truck className="h-4 w-4" />
                      <span>Partir livrer</span>
                    </button>
                  )}

                  {sale.delivery.status === 'en_route' && (
                    <button
                      type="button"
                      onClick={() => onUpdateDeliveryStatus(sale.id, 'delivered')}
                      className="inline-flex flex-1 items-center justify-center gap-2 rounded-lg bg-emerald-700 px-3.5 py-2.5 text-xs font-semibold text-white hover:bg-emerald-800 cursor-pointer"
                    >
                      <PackageCheck className="h-4 w-4" />
                      <span>Marquer livré</span>
                    </button>
                  )}

                  {sale.customerPhone && (
                    <a
                      href={`tel:${sale.customerPhone}`}
                      className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      <Phone className="h-4 w-4" />
                      <span>Appeler</span>
                    </a>
                  )}

                  <a
                    href={whatsAppNotifyUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-100"
                  >
                    <MessageCircle className="h-4 w-4" />
                    <span>WhatsApp</span>
                  </a>

                  <button
                    type="button"
                    onClick={() => onOpenInvoice(sale)}
                    className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                  >
                    <Receipt className="h-4 w-4" />
                    <span>Facture</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
