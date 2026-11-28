import {
  MapPin,
  MessageCircle,
  Phone,
  Plus,
  Receipt,
  Search,
  ShoppingCart,
  User,
  X,
} from 'lucide-react';
import React, { useMemo, useState } from 'react';
import type { CompanySettings, Customer, Sale } from '../types';
import {
  buildWhatsAppLink,
  formatDateTime,
  formatMoney,
} from '../utils/invoiceUtils';

interface CustomersViewProps {
  customers: Customer[];
  sales: Sale[];
  settings: CompanySettings;
  onAddCustomer: (customer: Omit<Customer, 'id' | 'createdAt'>) => Customer;
  onStartSaleForCustomer: (customerId: string) => void;
  onOpenInvoice: (sale: Sale) => void;
}

export const CustomersView: React.FC<CustomersViewProps> = ({
  customers,
  sales,
  settings,
  onAddCustomer,
  onStartSaleForCustomer,
  onOpenInvoice,
}) => {
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState<string>(customers[0]?.id || '');
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [notes, setNotes] = useState('');

  const customerSummaries = useMemo(() => {
    const q = search.trim().toLowerCase();
    return customers
      .filter((c) => {
        if (!q) return true;
        return (
          c.name.toLowerCase().includes(q) ||
          c.phone.toLowerCase().includes(q) ||
          c.address.toLowerCase().includes(q)
        );
      })
      .map((c) => {
        const custSales = sales
          .filter(
            (s) =>
              s.customerId === c.id ||
              (c.phone && s.customerPhone === c.phone)
          )
          .sort(
            (a, b) =>
              new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
          );
        const totalSpent = custSales.reduce((acc, s) => acc + s.totalAmount, 0);
        return {
          customer: c,
          sales: custSales,
          totalSpent,
          orderCount: custSales.length,
        };
      });
  }, [customers, sales, search]);

  const activeEntry =
    customerSummaries.find((e) => e.customer.id === selectedId) ||
    customerSummaries[0];

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    const created = onAddCustomer({
      name: name.trim(),
      phone: phone.trim(),
      address: address.trim(),
      notes: notes.trim(),
    });
    setSelectedId(created.id);
    setName('');
    setPhone('');
    setAddress('');
    setNotes('');
    setIsAddOpen(false);
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Left: Customer Directory */}
      <div className="lg:col-span-5 rounded-xl border border-slate-200 bg-white overflow-hidden">
        <div className="border-b border-slate-200 p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-semibold text-slate-900">
              Clients ({customers.length})
            </h2>
            <button
              type="button"
              onClick={() => setIsAddOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-800 cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              <span>Ajouter</span>
            </button>
          </div>
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Nom, téléphone ou quartier..."
              className="w-full rounded-lg border border-slate-200 bg-slate-50 py-2.5 pl-9 pr-3 text-sm focus:border-emerald-600 focus:bg-white focus:outline-none"
            />
          </div>
        </div>

        <div className="divide-y divide-slate-100 max-h-[540px] overflow-y-auto">
          {customerSummaries.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">
              Aucun client trouvé.
            </div>
          ) : (
            customerSummaries.map(({ customer, orderCount, totalSpent }) => {
              const active = activeEntry?.customer.id === customer.id;
              return (
                <button
                  key={customer.id}
                  type="button"
                  onClick={() => setSelectedId(customer.id)}
                  className={`w-full flex items-center justify-between gap-3 p-4 text-left transition-colors cursor-pointer ${
                    active ? 'bg-emerald-50/70' : 'hover:bg-slate-50'
                  }`}
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-slate-900">
                      {customer.name}
                    </p>
                    <p className="text-xs text-slate-500 font-mono">
                      {customer.phone || 'Sans téléphone'}
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="font-mono text-xs font-bold text-slate-900 tabular-nums">
                      {formatMoney(totalSpent, settings.currency)}
                    </p>
                    <p className="text-[11px] text-slate-500">
                      {orderCount} cmd{orderCount > 1 ? 's' : ''}
                    </p>
                  </div>
                </button>
              );
            })
          )}
        </div>
      </div>

      {/* Right: Customer Detail & Order History */}
      <div className="lg:col-span-7 rounded-xl border border-slate-200 bg-white overflow-hidden">
        {!activeEntry ? (
          <div className="p-10 text-center">
            <User className="mx-auto h-10 w-10 text-slate-300" />
            <p className="mt-2 text-sm font-semibold text-slate-900">
              Sélectionnez un client
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Consultez son historique de commandes et relancez une vente en un clic.
            </p>
          </div>
        ) : (
          <div className="p-5 sm:p-6 space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-4">
              <div>
                <h3 className="text-lg font-bold text-slate-900">
                  {activeEntry.customer.name}
                </h3>
                <div className="mt-1.5 flex flex-wrap items-center gap-3 text-xs text-slate-600">
                  {activeEntry.customer.phone && (
                    <span className="inline-flex items-center gap-1 font-mono">
                      <Phone className="h-3.5 w-3.5 text-slate-400" />
                      {activeEntry.customer.phone}
                    </span>
                  )}
                  {activeEntry.customer.address && (
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="h-3.5 w-3.5 text-slate-400" />
                      {activeEntry.customer.address}
                    </span>
                  )}
                </div>
                {activeEntry.customer.notes && (
                  <p className="mt-2 text-xs text-slate-500">
                    {activeEntry.customer.notes}
                  </p>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {activeEntry.customer.phone && (
                  <a
                    href={buildWhatsAppLink(
                      activeEntry.customer.phone,
                      `Bonjour ${activeEntry.customer.name}, merci pour votre fidélité chez ${settings.companyName}.`
                    )}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-800 hover:bg-emerald-100"
                  >
                    <MessageCircle className="h-4 w-4" />
                    <span>WhatsApp</span>
                  </a>
                )}
                <button
                  type="button"
                  onClick={() => onStartSaleForCustomer(activeEntry.customer.id)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-800 cursor-pointer"
                >
                  <ShoppingCart className="h-4 w-4" />
                  <span>Nouvelle vente</span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5">
                <p className="text-xs text-slate-500">Total achats</p>
                <p className="mt-1 font-mono text-xl font-bold text-slate-900 tabular-nums">
                  {formatMoney(activeEntry.totalSpent, settings.currency)}
                </p>
              </div>
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5">
                <p className="text-xs text-slate-500">Commandes passées</p>
                <p className="mt-1 font-mono text-xl font-bold text-slate-900 tabular-nums">
                  {activeEntry.orderCount}
                </p>
              </div>
            </div>

            <div>
              <h4 className="text-sm font-semibold text-slate-900 mb-3">
                Historique des commandes
              </h4>
              {activeEntry.sales.length === 0 ? (
                <p className="text-xs text-slate-500 py-4">
                  Aucune commande enregistrée pour ce client pour le moment.
                </p>
              ) : (
                <div className="divide-y divide-slate-100">
                  {activeEntry.sales.map((sale) => (
                    <div
                      key={sale.id}
                      className="flex items-center justify-between gap-3 py-3"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 text-xs">
                          <span className="font-mono font-semibold text-slate-900">
                            {sale.invoiceNumber}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="text-slate-500">
                            {formatDateTime(sale.createdAt)}
                          </span>
                        </div>
                        <p className="mt-0.5 truncate text-xs text-slate-600">
                          {sale.items
                            .map((i) => `${i.quantity}× ${i.name}`)
                            .join(', ')}
                        </p>
                      </div>

                      <div className="flex items-center gap-3 shrink-0">
                        <span className="font-mono text-sm font-bold text-slate-900 tabular-nums">
                          {formatMoney(sale.totalAmount, settings.currency)}
                        </span>
                        <button
                          type="button"
                          onClick={() => onOpenInvoice(sale)}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                        >
                          <Receipt className="h-3.5 w-3.5" />
                          <span>Reçu</span>
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Add Customer Modal */}
      {isAddOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white overflow-hidden">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
              <h3 className="text-base font-semibold text-slate-900">Nouveau client</h3>
              <button
                type="button"
                onClick={() => setIsAddOpen(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleCreate} className="p-5 space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Nom complet ou boutique
                </label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm focus:border-emerald-600 focus:bg-white focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Téléphone (WhatsApp / SMS)
                </label>
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+22177..."
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm font-mono focus:border-emerald-600 focus:bg-white focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Adresse de livraison
                </label>
                <input
                  type="text"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm focus:border-emerald-600 focus:bg-white focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Notes
                </label>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm focus:border-emerald-600 focus:bg-white focus:outline-none"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsAddOpen(false)}
                  className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 cursor-pointer"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-emerald-700 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-800 cursor-pointer"
                >
                  Enregistrer
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
