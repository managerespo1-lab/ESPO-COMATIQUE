import {
  AlertTriangle,
  Download,
  MessageCircle,
  Printer,
  TrendingUp,
} from 'lucide-react';
import React, { useMemo, useState } from 'react';
import type { CompanySettings, Product, Sale } from '../types';
import {
  buildWhatsAppLink,
  downloadCsv,
  formatMoney,
} from '../utils/invoiceUtils';

interface AnalyticsViewProps {
  sales: Sale[];
  products: Product[];
  settings: CompanySettings;
  onOpenInvoice: (sale: Sale) => void;
}

export const AnalyticsView: React.FC<AnalyticsViewProps> = ({
  sales,
  products,
  settings,
  onOpenInvoice,
}) => {
  const [period, setPeriod] = useState<'today' | '7d' | '30d'>('7d');

  const isSameDay = (d1: Date, d2: Date) =>
    d1.getFullYear() === d2.getFullYear() &&
    d1.getMonth() === d2.getMonth() &&
    d1.getDate() === d2.getDate();

  const filteredSales = useMemo(() => {
    const now = new Date();
    const cutoffDays = period === 'today' ? 0 : period === '7d' ? 6 : 29;
    const cutoff = new Date(now);
    cutoff.setHours(0, 0, 0, 0);
    cutoff.setDate(cutoff.getDate() - cutoffDays);

    return sales.filter((s) => new Date(s.createdAt) >= cutoff);
  }, [sales, period]);

  const todaySales = useMemo(() => {
    const now = new Date();
    return sales.filter((s) => isSameDay(new Date(s.createdAt), now));
  }, [sales]);

  const kpis = useMemo(() => {
    let revenue = 0;
    let cost = 0;
    let profit = 0;
    let deliveryMins = 0;
    let deliveryCompleted = 0;

    for (const s of filteredSales) {
      revenue += s.totalAmount;
      cost += s.totalCost;
      profit += s.totalProfit;
      if (s.delivery.mode === 'delivery' && s.delivery.deliveredAt) {
        deliveryMins += Math.max(
          1,
          Math.round(
            (new Date(s.delivery.deliveredAt).getTime() -
              new Date(s.delivery.dispatchedAt).getTime()) /
              60000
          )
        );
        deliveryCompleted += 1;
      }
    }

    const avgBasket = filteredSales.length > 0 ? revenue / filteredSales.length : 0;
    const marginPct = revenue > 0 ? Math.round((profit / revenue) * 1000) / 10 : 0;
    const avgDeliveryMin =
      deliveryCompleted > 0 ? Math.round(deliveryMins / deliveryCompleted) : 16;

    return {
      revenue,
      cost,
      profit,
      marginPct,
      orders: filteredSales.length,
      avgBasket,
      avgDeliveryMin,
    };
  }, [filteredSales]);

  // Daily series for crisp SVG chart (last 7 days)
  const dailySeries = useMemo(() => {
    const days: {
      label: string;
      dateKey: string;
      revenue: number;
      profit: number;
    }[] = [];
    const now = new Date();
    const count = period === '30d' ? 14 : 7;

    for (let i = count - 1; i >= 0; i--) {
      const d = new Date(now);
      d.setDate(d.getDate() - i);
      const label = new Intl.DateTimeFormat('fr-FR', {
        day: '2-digit',
        month: 'short',
      }).format(d);
      const key = d.toISOString().slice(0, 10);
      days.push({ label, dateKey: key, revenue: 0, profit: 0 });
    }

    for (const s of sales) {
      const key = new Date(s.createdAt).toISOString().slice(0, 10);
      const bucket = days.find((d) => d.dateKey === key);
      if (bucket) {
        bucket.revenue += s.totalAmount;
        bucket.profit += s.totalProfit;
      }
    }

    return days;
  }, [sales, period]);

  const maxChartVal = useMemo(
    () => Math.max(1000, ...dailySeries.map((d) => d.revenue)),
    [dailySeries]
  );

  // Top products
  const topProducts = useMemo(() => {
    const map = new Map<
      string,
      { name: string; qty: number; revenue: number; profit: number }
    >();
    for (const s of filteredSales) {
      for (const item of s.items) {
        const key = item.productId || item.name;
        const curr = map.get(key) || { name: item.name, qty: 0, revenue: 0, profit: 0 };
        curr.qty += item.quantity;
        curr.revenue += item.quantity * item.unitPrice;
        curr.profit += item.quantity * (item.unitPrice - item.costPrice);
        map.set(key, curr);
      }
    }
    return Array.from(map.values())
      .sort((a, b) => b.revenue - a.revenue)
      .slice(0, 5);
  }, [filteredSales]);

  // Today Z-Report summary
  const todayReport = useMemo(() => {
    let total = 0;
    let profit = 0;
    let cash = 0;
    let mobile = 0;
    let card = 0;
    let deliveries = 0;

    for (const s of todaySales) {
      total += s.totalAmount;
      profit += s.totalProfit;
      if (s.paymentMethod === 'cash') cash += s.totalAmount;
      if (s.paymentMethod === 'mobile_money') mobile += s.totalAmount;
      if (s.paymentMethod === 'card') card += s.totalAmount;
      if (s.delivery.mode === 'delivery') deliveries += 1;
    }

    const criticalItems = products.filter((p) => p.stock <= p.minStock);

    return {
      count: todaySales.length,
      total,
      profit,
      cash,
      mobile,
      card,
      deliveries,
      criticalItems,
    };
  }, [todaySales, products]);

  const dailySummaryWhatsAppText = [
    `*Rapport Quotidien — ${settings.companyName}*`,
    `Date: ${new Intl.DateTimeFormat('fr-FR').format(new Date())}`,
    `Ventes du jour: ${todayReport.count}`,
    `Chiffre d'affaires: ${formatMoney(todayReport.total, settings.currency)}`,
    `Bénéfice net: ${formatMoney(todayReport.profit, settings.currency)}`,
    `Espèces: ${formatMoney(todayReport.cash, settings.currency)}`,
    `Mobile Money: ${formatMoney(todayReport.mobile, settings.currency)}`,
    `Carte: ${formatMoney(todayReport.card, settings.currency)}`,
    `Livraisons: ${todayReport.deliveries}`,
    todayReport.criticalItems.length > 0
      ? `Alertes stock: ${todayReport.criticalItems
          .map((i) => `${i.name} (${i.stock})`)
          .join(', ')}`
      : 'Stocks: Tout est normal',
  ].join('\n');

  const handleExportSalesCsv = () => {
    downloadCsv(
      `ventes-${period}-${new Date().toISOString().slice(0, 10)}.csv`,
      ['Facture', 'Date', 'Client', 'Articles', 'Paiement', 'Livraison', 'Total', 'Bénéfice'],
      filteredSales.map((s) => [
        s.invoiceNumber,
        s.createdAt,
        s.customerName,
        s.items.map((i) => `${i.quantity}x ${i.name}`).join('; '),
        s.paymentMethod,
        s.delivery.mode === 'delivery' ? s.delivery.status : 'Comptoir',
        s.totalAmount,
        s.totalProfit,
      ])
    );
  };

  return (
    <div className="space-y-6">
      {/* Period Switcher + Export */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1 rounded-lg border border-slate-200 bg-white p-1">
          {[
            { id: 'today' as const, label: "Aujourd'hui" },
            { id: '7d' as const, label: '7 jours' },
            { id: '30d' as const, label: '30 jours' },
          ].map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => setPeriod(p.id)}
              className={`rounded-md px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                period === p.id
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={handleExportSalesCsv}
          className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
        >
          <Download className="h-4 w-4" />
          <span>Exporter ventes CSV</span>
        </button>
      </div>

      {/* 4 Primary KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-medium text-slate-500">Chiffre d’affaires</p>
          <p className="mt-1.5 font-mono text-2xl font-bold text-slate-900 tabular-nums">
            {formatMoney(kpis.revenue, settings.currency)}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {kpis.orders} vente{kpis.orders > 1 ? 's' : ''}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-medium text-slate-500">Bénéfice net (Marge)</p>
          <p className="mt-1.5 font-mono text-2xl font-bold text-emerald-700 tabular-nums">
            +{formatMoney(kpis.profit, settings.currency)}
          </p>
          <p className="mt-1 text-xs text-slate-500">Taux de marge : {kpis.marginPct}%</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-medium text-slate-500">Panier moyen</p>
          <p className="mt-1.5 font-mono text-2xl font-bold text-slate-900 tabular-nums">
            {formatMoney(kpis.avgBasket, settings.currency)}
          </p>
          <p className="mt-1 text-xs text-slate-500">Par commande validée</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-medium text-slate-500">Rapidité livraison</p>
          <p className="mt-1.5 font-mono text-2xl font-bold text-slate-900 tabular-nums">
            {kpis.avgDeliveryMin} min
          </p>
          <p className="mt-1 text-xs text-slate-500">Délai moyen mesuré</p>
        </div>
      </div>

      {/* Chart + Top Products */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-base font-semibold text-slate-900">
                Ventes & Bénéfices par jour
              </h3>
              <p className="text-xs text-slate-500">
                Comparatif chiffre d’affaires vs marge nette
              </p>
            </div>
            <div className="flex items-center gap-4 text-xs">
              <span className="inline-flex items-center gap-1.5 text-slate-600">
                <span className="h-2.5 w-2.5 rounded-sm bg-slate-800" />
                <span>CA</span>
              </span>
              <span className="inline-flex items-center gap-1.5 text-emerald-700">
                <span className="h-2.5 w-2.5 rounded-sm bg-emerald-600" />
                <span>Bénéfice</span>
              </span>
            </div>
          </div>

          <div className="h-56 flex items-end gap-2 pt-4 border-b border-slate-100">
            {dailySeries.map((day) => {
              const revH = Math.round((day.revenue / maxChartVal) * 100);
              const profH = Math.round((day.profit / maxChartVal) * 100);
              return (
                <div
                  key={day.dateKey}
                  className="group relative flex-1 flex flex-col items-center h-full justify-end"
                >
                  <div className="w-full max-w-[44px] flex items-end justify-center gap-1 h-44">
                    <div
                      style={{ height: `${Math.max(4, revH)}%` }}
                      className="w-1/2 rounded-t bg-slate-800 transition-all group-hover:bg-slate-900"
                      title={`CA : ${formatMoney(day.revenue, settings.currency)}`}
                    />
                    <div
                      style={{ height: `${Math.max(3, profH)}%` }}
                      className="w-1/2 rounded-t bg-emerald-600 transition-all group-hover:bg-emerald-700"
                      title={`Bénéfice : ${formatMoney(day.profit, settings.currency)}`}
                    />
                  </div>
                  <span className="mt-2 text-[11px] font-medium text-slate-500 whitespace-nowrap">
                    {day.label}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        <div className="lg:col-span-5 rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center gap-2 mb-4">
            <TrendingUp className="h-4 w-4 text-emerald-700" />
            <h3 className="text-base font-semibold text-slate-900">
              Meilleures ventes
            </h3>
          </div>

          {topProducts.length === 0 ? (
            <p className="text-sm text-slate-500 py-8 text-center">
              Aucune vente enregistrée sur cette période.
            </p>
          ) : (
            <div className="divide-y divide-slate-100">
              {topProducts.map((item, idx) => (
                <div key={idx} className="flex items-center justify-between py-3 text-sm">
                  <div className="min-w-0 pr-3">
                    <p className="truncate font-semibold text-slate-900">
                      {idx + 1}. {item.name}
                    </p>
                    <p className="text-xs text-slate-500 font-mono tabular-nums">
                      {item.qty} unités vendues · Marge +
                      {formatMoney(item.profit, settings.currency)}
                    </p>
                  </div>
                  <span className="font-mono font-bold text-slate-900 tabular-nums shrink-0">
                    {formatMoney(item.revenue, settings.currency)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Simplified Daily Report (Clôture du jour) */}
      <section
        id="printable-daily-report"
        className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6 space-y-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4">
          <div>
            <h3 className="text-base font-bold text-slate-900">
              Rapport Quotidien Simplifié — Clôture du jour
            </h3>
            <p className="text-xs text-slate-500">
              {settings.companyName} ·{' '}
              {new Intl.DateTimeFormat('fr-FR', {
                weekday: 'long',
                day: 'numeric',
                month: 'long',
                year: 'numeric',
              }).format(new Date())}
            </p>
          </div>

          <div className="flex items-center gap-2 no-print">
            <a
              href={buildWhatsAppLink(settings.phone, dailySummaryWhatsAppText)}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-800"
            >
              <MessageCircle className="h-4 w-4" />
              <span>Envoyer résumé WhatsApp</span>
            </a>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              <Printer className="h-4 w-4" />
              <span>Imprimer</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-5 gap-4">
          <div>
            <p className="text-xs text-slate-500">Ventes du jour</p>
            <p className="mt-1 font-mono text-lg font-bold text-slate-900 tabular-nums">
              {todayReport.count}
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-500">Recette totale</p>
            <p className="mt-1 font-mono text-lg font-bold text-slate-900 tabular-nums">
              {formatMoney(todayReport.total, settings.currency)}
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-500">Bénéfice net</p>
            <p className="mt-1 font-mono text-lg font-bold text-emerald-700 tabular-nums">
              +{formatMoney(todayReport.profit, settings.currency)}
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-500">Espèces / Mobile</p>
            <p className="mt-1 font-mono text-sm font-semibold text-slate-800 tabular-nums">
              {formatMoney(todayReport.cash, settings.currency)} /{' '}
              {formatMoney(todayReport.mobile, settings.currency)}
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-500">Livraisons du jour</p>
            <p className="mt-1 font-mono text-lg font-bold text-slate-900 tabular-nums">
              {todayReport.deliveries}
            </p>
          </div>
        </div>

        {todayReport.criticalItems.length > 0 && (
          <div className="rounded-lg border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-950">
            <div className="flex items-center gap-2 font-semibold">
              <AlertTriangle className="h-4 w-4 text-amber-700 shrink-0" />
              <span>Produits à réapprovisionner ({todayReport.criticalItems.length}) :</span>
            </div>
            <p className="mt-1 text-amber-900">
              {todayReport.criticalItems
                .map((i) => `${i.name} (${i.stock} restants)`)
                .join(' · ')}
            </p>
          </div>
        )}

        {/* Recent Today Invoices */}
        {todaySales.length > 0 && (
          <div className="border-t border-slate-100 pt-4">
            <p className="text-xs font-semibold text-slate-600 mb-2">
              Dernières transactions du jour
            </p>
            <div className="divide-y divide-slate-100">
              {todaySales.slice(0, 5).map((sale) => (
                <div
                  key={sale.id}
                  className="flex items-center justify-between py-2 text-xs"
                >
                  <div className="flex items-center gap-3">
                    <span className="font-mono font-semibold text-slate-900">
                      {sale.invoiceNumber}
                    </span>
                    <span className="text-slate-600">{sale.customerName}</span>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="font-mono font-semibold text-slate-900 tabular-nums">
                      {formatMoney(sale.totalAmount, settings.currency)}
                    </span>
                    <button
                      type="button"
                      onClick={() => onOpenInvoice(sale)}
                      className="font-medium text-emerald-700 hover:underline no-print cursor-pointer"
                    >
                      Voir reçu
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>
    </div>
  );
};
