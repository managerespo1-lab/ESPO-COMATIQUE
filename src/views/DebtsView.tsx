import {
  ArrowDownLeft,
  ArrowUpRight,
  Calendar,
  CheckCircle2,
  HandCoins,
  MessageCircle,
  Plus,
  Search,
  Trash2,
  UserCheck,
  X,
} from 'lucide-react';
import React, { useMemo, useState } from 'react';
import type {
  CashCurrency,
  CompanySettings,
  Customer,
  DebtKind,
  DebtRecord,
} from '../types';
import {
  buildWhatsAppLink,
  formatDateTime,
  formatDualCash,
  inferCashCurrency,
} from '../utils/invoiceUtils';

interface DebtsViewProps {
  debts: DebtRecord[];
  customers: Customer[];
  settings: CompanySettings;
  onAddDebt: (
    debt: Omit<DebtRecord, 'id' | 'payments' | 'createdAt' | 'updatedAt'>,
    recordInitialCash: boolean
  ) => void;
  onRecordDebtPayment: (
    debtId: string,
    amount: number,
    note: string,
    recordInCash: boolean
  ) => void;
  onDeleteDebt: (id: string) => void;
}

export const DebtsView: React.FC<DebtsViewProps> = ({
  debts,
  customers,
  settings,
  onAddDebt,
  onRecordDebtPayment,
  onDeleteDebt,
}) => {
  const defaultCurrency = inferCashCurrency(settings.currency);

  const [kind, setKind] = useState<DebtKind>('receivable');
  const [selectedCustomerId, setSelectedCustomerId] = useState('');
  const [personName, setPersonName] = useState('');
  const [personPhone, setPersonPhone] = useState('');
  const [currency, setCurrency] = useState<CashCurrency>(defaultCurrency);
  const [totalAmount, setTotalAmount] = useState('');
  const [initialPaid, setInitialPaid] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [description, setDescription] = useState('');
  const [recordInitialInCash, setRecordInitialInCash] = useState(true);

  const [filterTab, setFilterTab] = useState<'all' | 'receivable' | 'payable' | 'settled'>('all');
  const [search, setSearch] = useState('');

  // Inline payment drawer per debt ID
  const [payingDebtId, setPayingDebtId] = useState<string | null>(null);
  const [payAmount, setPayAmount] = useState('');
  const [payNote, setPayNote] = useState('');
  const [payInCash, setPayInCash] = useState(true);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const totals = useMemo(() => {
    let recCDF = 0;
    let recUSD = 0;
    let payCDF = 0;
    let payUSD = 0;
    let openCount = 0;
    let overdueCount = 0;
    const todayStr = new Date().toISOString().slice(0, 10);

    for (const d of debts) {
      const rem = Math.max(0, d.totalAmount - d.paidAmount);
      if (rem > 0) {
        openCount += 1;
        if (d.dueDate && d.dueDate < todayStr) overdueCount += 1;
      }
      if (d.kind === 'receivable') {
        if (d.currency === 'USD') recUSD += rem;
        else recCDF += rem;
      } else {
        if (d.currency === 'USD') payUSD += rem;
        else payCDF += rem;
      }
    }

    return { recCDF, recUSD, payCDF, payUSD, openCount, overdueCount };
  }, [debts]);

  const filteredDebts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return debts.filter((d) => {
      const rem = Math.max(0, d.totalAmount - d.paidAmount);
      if (filterTab === 'receivable' && (d.kind !== 'receivable' || rem <= 0)) return false;
      if (filterTab === 'payable' && (d.kind !== 'payable' || rem <= 0)) return false;
      if (filterTab === 'settled' && rem > 0) return false;
      if (!q) return true;
      return (
        d.personName.toLowerCase().includes(q) ||
        (d.personPhone || '').toLowerCase().includes(q) ||
        d.description.toLowerCase().includes(q)
      );
    });
  }, [debts, filterTab, search]);

  const handleSelectCustomer = (custId: string) => {
    setSelectedCustomerId(custId);
    const found = customers.find((c) => c.id === custId);
    if (found) {
      setPersonName(found.name);
      setPersonPhone(found.phone || '');
    }
  };

  const handleCreateDebt = (e: React.FormEvent) => {
    e.preventDefault();
    const total = parseFloat(totalAmount.replace(',', '.'));
    const paid = parseFloat((initialPaid || '0').replace(',', '.')) || 0;
    if (!personName.trim() || Number.isNaN(total) || total <= 0) return;

    onAddDebt(
      {
        kind,
        personName: personName.trim(),
        personPhone: personPhone.trim() || undefined,
        customerId: selectedCustomerId || undefined,
        currency,
        totalAmount: total,
        paidAmount: Math.min(total, Math.max(0, paid)),
        dueDate: dueDate || undefined,
        description: description.trim() || (kind === 'receivable' ? 'Vente à crédit' : 'Achat fournisseur à crédit'),
      },
      recordInitialInCash && paid > 0
    );

    setSelectedCustomerId('');
    setPersonName('');
    setPersonPhone('');
    setTotalAmount('');
    setInitialPaid('');
    setDueDate('');
    setDescription('');
  };

  const handleOpenPayment = (d: DebtRecord) => {
    const rem = Math.max(0, d.totalAmount - d.paidAmount);
    setPayingDebtId(d.id);
    setPayAmount(String(rem));
    setPayNote('');
    setPayInCash(true);
  };

  const handleSubmitPayment = (e: React.FormEvent, debtId: string) => {
    e.preventDefault();
    const val = parseFloat(payAmount.replace(',', '.'));
    if (Number.isNaN(val) || val <= 0) return;
    onRecordDebtPayment(debtId, val, payNote.trim(), payInCash);
    setPayingDebtId(null);
    setPayAmount('');
    setPayNote('');
  };

  return (
    <div className="space-y-6">
      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-medium text-slate-500">À recevoir (Clients)</p>
          <p className="mt-1.5 font-mono text-xl font-bold text-emerald-700 tabular-nums">
            +{formatDualCash(totals.recCDF, 'CDF')}
          </p>
          <p className="mt-0.5 font-mono text-sm font-bold text-emerald-800 tabular-nums">
            +{formatDualCash(totals.recUSD, 'USD')}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-medium text-slate-500">À devoir (Fournisseurs / Tiers)</p>
          <p className="mt-1.5 font-mono text-xl font-bold text-red-700 tabular-nums">
            -{formatDualCash(totals.payCDF, 'CDF')}
          </p>
          <p className="mt-0.5 font-mono text-sm font-bold text-red-800 tabular-nums">
            -{formatDualCash(totals.payUSD, 'USD')}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-medium text-slate-500">Position nette (Recevoir - Devoir)</p>
          <p className="mt-1.5 font-mono text-lg font-bold text-slate-900 tabular-nums">
            {formatDualCash(totals.recCDF - totals.payCDF, 'CDF')}
          </p>
          <p className="mt-0.5 font-mono text-sm font-bold text-slate-700 tabular-nums">
            {formatDualCash(totals.recUSD - totals.payUSD, 'USD')}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-medium text-slate-500">Dossiers ouverts</p>
          <p className="mt-1.5 font-mono text-2xl font-bold text-slate-900 tabular-nums">
            {totals.openCount}
          </p>
          <p
            className={`mt-0.5 text-xs font-semibold ${
              totals.overdueCount > 0 ? 'text-red-700' : 'text-slate-500'
            }`}
          >
            {totals.overdueCount > 0
              ? `${totals.overdueCount} échéance(s) dépassée(s)`
              : 'Aucune échéance dépassée'}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Add Debt Form */}
        <form
          onSubmit={handleCreateDebt}
          className="lg:col-span-5 rounded-2xl border border-slate-200 bg-white p-5 space-y-4"
        >
          <div className="flex items-center gap-2 border-b border-slate-200 pb-3">
            <HandCoins className="h-5 w-5 text-emerald-700" />
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Nouvelle dette / créance
              </h2>
              <p className="text-xs text-slate-500">
                Suivez ce qu’on vous doit et ce que vous devez en CDF ou USD
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setKind('receivable')}
              className={`inline-flex items-center justify-center gap-1.5 rounded-lg border py-2.5 px-2 text-xs font-bold transition-colors cursor-pointer ${
                kind === 'receivable'
                  ? 'border-emerald-700 bg-emerald-700 text-white'
                  : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
              }`}
            >
              <ArrowDownLeft className="h-4 w-4 shrink-0" />
              <span>À recevoir</span>
            </button>
            <button
              type="button"
              onClick={() => setKind('payable')}
              className={`inline-flex items-center justify-center gap-1.5 rounded-lg border py-2.5 px-2 text-xs font-bold transition-colors cursor-pointer ${
                kind === 'payable'
                  ? 'border-red-600 bg-red-600 text-white'
                  : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
              }`}
            >
              <ArrowUpRight className="h-4 w-4 shrink-0" />
              <span>À devoir</span>
            </button>
          </div>

          {kind === 'receivable' && customers.length > 0 && (
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Choisir un client enregistré (optionnel)
              </label>
              <select
                value={selectedCustomerId}
                onChange={(e) => handleSelectCustomer(e.target.value)}
                className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 focus:border-emerald-600 focus:bg-white focus:outline-none"
              >
                <option value="">-- Saisir un nom manuellement --</option>
                {customers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} {c.phone ? `(${c.phone})` : ''}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                {kind === 'receivable' ? 'Nom du débiteur / Client *' : 'Nom du créancier / Fournisseur *'}
              </label>
              <input
                type="text"
                required
                value={personName}
                onChange={(e) => setPersonName(e.target.value)}
                placeholder={kind === 'receivable' ? 'Ex : Mama Grace' : 'Ex : Dépôt Central'}
                className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm text-slate-900 focus:border-emerald-600 focus:bg-white focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Téléphone WhatsApp
              </label>
              <input
                type="tel"
                value={personPhone}
                onChange={(e) => setPersonPhone(e.target.value)}
                placeholder="+243..."
                className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm font-mono text-slate-900 focus:border-emerald-600 focus:bg-white focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2.5">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Devise
              </label>
              <select
                value={currency}
                onChange={(e) => setCurrency(e.target.value as CashCurrency)}
                className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2.5 text-sm font-mono font-bold text-slate-900 focus:border-emerald-600 focus:bg-white focus:outline-none"
              >
                <option value="CDF">CDF</option>
                <option value="USD">USD ($)</option>
              </select>
            </div>

            <div className="col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Montant total ({currency}) *
              </label>
              <input
                type="number"
                min={0.01}
                step="any"
                required
                value={totalAmount}
                onChange={(e) => setTotalAmount(e.target.value)}
                placeholder="Ex : 50000"
                className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm font-mono font-bold text-slate-900 focus:border-emerald-600 focus:bg-white focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Acompte déjà payé ({currency})
              </label>
              <input
                type="number"
                min={0}
                step="any"
                value={initialPaid}
                onChange={(e) => setInitialPaid(e.target.value)}
                placeholder="0"
                className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm font-mono text-slate-900 focus:border-emerald-600 focus:bg-white focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Date d’échéance
              </label>
              <input
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5 text-xs font-mono text-slate-900 focus:border-emerald-600 focus:bg-white focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Motif / Articles concernés
            </label>
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Ex : 2 cartons sardine + 1 sac riz pris à crédit..."
              className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5 text-xs text-slate-900 focus:border-emerald-600 focus:bg-white focus:outline-none"
            />
          </div>

          {parseFloat((initialPaid || '0').replace(',', '.')) > 0 && (
            <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={recordInitialInCash}
                onChange={(e) => setRecordInitialInCash(e.target.checked)}
                className="h-4 w-4 accent-emerald-700"
              />
              <span>
                Enregistrer cet acompte initial directement dans la Caisse ({currency})
              </span>
            </label>
          )}

          <button
            type="submit"
            className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-slate-900 py-3 px-4 text-sm font-bold text-white hover:bg-emerald-700 transition-colors cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            <span>
              {kind === 'receivable'
                ? 'Enregistrer dette à recevoir'
                : 'Enregistrer dette à devoir'}
            </span>
          </button>
        </form>

        {/* Right: Debts List */}
        <section className="lg:col-span-7 rounded-2xl border border-slate-200 bg-white overflow-hidden">
          <div className="border-b border-slate-200 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-base font-bold text-slate-900">
                Registre des dettes ({filteredDebts.length})
              </h3>
              <div className="flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 p-1">
                {(
                  [
                    { id: 'all', label: 'Tout' },
                    { id: 'receivable', label: 'À recevoir' },
                    { id: 'payable', label: 'À devoir' },
                    { id: 'settled', label: 'Soldées' },
                  ] as const
                ).map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setFilterTab(t.id)}
                    className={`rounded-md px-2.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                      filterTab === t.id
                        ? 'bg-slate-900 text-white'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Rechercher par nom, téléphone ou motif..."
                className="w-full rounded-lg border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-xs text-slate-900 focus:border-emerald-600 focus:bg-white focus:outline-none"
              />
            </div>
          </div>

          {filteredDebts.length === 0 ? (
            <div className="p-10 text-center space-y-2">
              <HandCoins className="mx-auto h-9 w-9 text-slate-300" />
              <p className="text-sm font-semibold text-slate-800">
                Aucune dette dans cette vue
              </p>
              <p className="text-xs text-slate-500">
                Enregistrez une créance client (« À recevoir ») ou une dette fournisseur (« À devoir ») à gauche.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100 max-h-[680px] overflow-y-auto">
              {filteredDebts.map((d) => {
                const remaining = Math.max(0, d.totalAmount - d.paidAmount);
                const isSettled = remaining <= 0;
                const progressPct =
                  d.totalAmount > 0
                    ? Math.min(100, Math.round((d.paidAmount / d.totalAmount) * 100))
                    : 100;
                const todayStr = new Date().toISOString().slice(0, 10);
                const isOverdue = !isSettled && Boolean(d.dueDate && d.dueDate < todayStr);

                const whatsappMsg = [
                  `Bonjour ${d.personName},`,
                  `Rappel amical de *${settings.companyName}* concernant votre solde en cours :`,
                  `• Motif : ${d.description}`,
                  `• Montant total : ${formatDualCash(d.totalAmount, d.currency)}`,
                  `• Déjà payé : ${formatDualCash(d.paidAmount, d.currency)}`,
                  `*Reste à payer : ${formatDualCash(remaining, d.currency)}*`,
                  d.dueDate ? `Échéance prévue : ${d.dueDate}` : '',
                  'Merci de votre confiance.',
                ]
                  .filter(Boolean)
                  .join('\n');

                return (
                  <div key={d.id} className="p-4 sm:p-5 space-y-3">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          <span
                            className={`font-bold ${
                              d.kind === 'receivable' ? 'text-emerald-700' : 'text-red-700'
                            }`}
                          >
                            {d.kind === 'receivable' ? 'À RECEVOIR' : 'À DEVOIR'}
                          </span>
                          <span className="text-slate-300" aria-hidden="true">·</span>
                          <span className="font-mono text-slate-500">
                            {formatDateTime(d.createdAt)}
                          </span>
                          {d.dueDate && (
                            <>
                              <span className="text-slate-300" aria-hidden="true">·</span>
                              <span
                                className={`inline-flex items-center gap-1 font-mono ${
                                  isOverdue ? 'font-bold text-red-700' : 'text-slate-500'
                                }`}
                              >
                                <Calendar className="h-3 w-3" />
                                Échéance {d.dueDate}
                              </span>
                            </>
                          )}
                        </div>

                        <p className="text-sm font-bold text-slate-900">
                          {d.personName}
                          {d.personPhone && (
                            <span className="ml-2 font-mono text-xs font-normal text-slate-500">
                              {d.personPhone}
                            </span>
                          )}
                        </p>
                        <p className="text-xs text-slate-600">{d.description}</p>
                      </div>

                      <div className="text-right shrink-0">
                        <p className="text-[11px] text-slate-500">
                          {isSettled ? 'Statut' : 'Reste'}
                        </p>
                        <p
                          className={`font-mono text-base font-extrabold tabular-nums ${
                            isSettled
                              ? 'text-emerald-700'
                              : d.kind === 'receivable'
                                ? 'text-emerald-700'
                                : 'text-red-700'
                          }`}
                        >
                          {isSettled ? 'Soldée' : formatDualCash(remaining, d.currency)}
                        </p>
                        <p className="font-mono text-[11px] text-slate-500 tabular-nums">
                          Payé {formatDualCash(d.paidAmount, d.currency)} /{' '}
                          {formatDualCash(d.totalAmount, d.currency)}
                        </p>
                      </div>
                    </div>

                    {/* Progress Bar */}
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                      <div
                        style={{ width: `${progressPct}%` }}
                        className={`h-full transition-all ${
                          isSettled
                            ? 'bg-emerald-600'
                            : d.kind === 'receivable'
                              ? 'bg-emerald-600'
                              : 'bg-red-500'
                        }`}
                      />
                    </div>

                    {/* Action Row */}
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      <div className="flex flex-wrap items-center gap-2">
                        {!isSettled && (
                          <button
                            type="button"
                            onClick={() =>
                              payingDebtId === d.id
                                ? setPayingDebtId(null)
                                : handleOpenPayment(d)
                            }
                            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-700 cursor-pointer"
                          >
                            <UserCheck className="h-3.5 w-3.5" />
                            <span>
                              {d.kind === 'receivable'
                                ? 'Encaisser versement'
                                : 'Payer versement'}
                            </span>
                          </button>
                        )}
                        {isSettled && (
                          <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
                            <CheckCircle2 className="h-4 w-4" />
                            <span>Entièrement réglée ({d.payments.length} versement(s))</span>
                          </span>
                        )}
                        {d.kind === 'receivable' && !isSettled && (
                          <a
                            href={buildWhatsAppLink(d.personPhone, whatsappMsg)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-100"
                          >
                            <MessageCircle className="h-3.5 w-3.5" />
                            <span>Relance WhatsApp</span>
                          </a>
                        )}
                      </div>

                      {confirmDeleteId === d.id ? (
                        <button
                          type="button"
                          onClick={() => {
                            onDeleteDebt(d.id);
                            setConfirmDeleteId(null);
                          }}
                          className="rounded-lg bg-red-600 px-3 py-1.5 text-xs font-semibold text-white cursor-pointer"
                        >
                          Confirmer suppression
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(d.id)}
                          className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-400 hover:text-red-600 cursor-pointer"
                          aria-label="Supprimer cette dette"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      )}
                    </div>

                    {/* Inline Payment Form */}
                    {payingDebtId === d.id && (
                      <form
                        onSubmit={(e) => handleSubmitPayment(e, d.id)}
                        className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 space-y-2.5"
                      >
                        <div className="flex items-center justify-between border-b border-slate-200 pb-2">
                          <span className="text-xs font-bold text-slate-900">
                            {d.kind === 'receivable'
                              ? 'Encaisser un versement'
                              : 'Enregistrer un paiement'}
                          </span>
                          <button
                            type="button"
                            onClick={() => setPayingDebtId(null)}
                            className="inline-flex items-center gap-1 rounded-md border border-red-200 bg-red-50 px-2 py-1 text-[11px] font-bold text-red-700 hover:bg-red-600 hover:text-white cursor-pointer"
                          >
                            <span>Fermer</span>
                            <X className="h-3.5 w-3.5" />
                          </button>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                          <div>
                            <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                              Montant versé ({d.currency})
                            </label>
                            <input
                              type="number"
                              min={0.01}
                              max={remaining}
                              step="any"
                              required
                              value={payAmount}
                              onChange={(e) => setPayAmount(e.target.value)}
                              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-mono font-bold focus:border-emerald-600 focus:outline-none"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                              Note / Référence
                            </label>
                            <input
                              type="text"
                              value={payNote}
                              onChange={(e) => setPayNote(e.target.value)}
                              placeholder="Ex : Versement espèces..."
                              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs focus:border-emerald-600 focus:outline-none"
                            />
                          </div>
                        </div>

                        <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={payInCash}
                            onChange={(e) => setPayInCash(e.target.checked)}
                            className="h-4 w-4 accent-emerald-700"
                          />
                          <span>
                            {d.kind === 'receivable'
                              ? `Ajouter automatiquement en entrée de caisse (${d.currency})`
                              : `Déduire automatiquement en sortie de caisse (${d.currency})`}
                          </span>
                        </label>

                        <div className="flex justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setPayingDebtId(null)}
                            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 cursor-pointer"
                          >
                            Annuler
                          </button>
                          <button
                            type="submit"
                            className="rounded-lg bg-emerald-700 px-4 py-1.5 text-xs font-bold text-white hover:bg-emerald-800 cursor-pointer"
                          >
                            Valider le versement
                          </button>
                        </div>
                      </form>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
