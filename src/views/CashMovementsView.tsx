import {
  ArrowDownLeft,
  ArrowUpRight,
  CheckCircle2,
  Coins,
  Download,
  Plus,
  Save,
  Trash2,
  Wallet,
} from 'lucide-react';
import React, { useMemo, useState } from 'react';
import {
  DEFAULT_CASH_IN_CATEGORIES,
  DEFAULT_CASH_OUT_CATEGORIES,
} from '../data/sectors';
import type {
  CashCurrency,
  CashMovement,
  CashOperationNature,
  CompanySettings,
  Sale,
} from '../types';
import {
  downloadCsv,
  formatDateTime,
  formatDualCash,
  inferCashCurrency,
} from '../utils/invoiceUtils';

interface CashMovementsViewProps {
  sales: Sale[];
  cashMovements: CashMovement[];
  initialCashCDF: number;
  initialCashUSD: number;
  settings: CompanySettings;
  onSaveInitialCash: (cdf: number, usd: number) => void;
  onAddCashMovement: (movement: Omit<CashMovement, 'id' | 'createdAt'>) => void;
  onDeleteCashMovement: (id: string) => void;
}

interface UnifiedLedgerEntry {
  id: string;
  createdAt: string;
  source: 'app' | 'manual';
  type: 'in' | 'out';
  natureLabel: string;
  currency: CashCurrency;
  amount: number;
  category: string;
  note: string;
  deletable: boolean;
}

const NATURE_LABELS: Record<CashOperationNature, string> = {
  vente_app: 'Vente App',
  vente_manuelle: 'Vente hors-app',
  achat: 'Achat marchandise',
  depense: 'Dépense',
  apport: 'Apport caisse',
  dette: 'Dette / Créance',
  retrait: 'Retrait / Banque',
  autre: 'Autre',
};

export const CashMovementsView: React.FC<CashMovementsViewProps> = ({
  sales,
  cashMovements,
  initialCashCDF,
  initialCashUSD,
  settings,
  onSaveInitialCash,
  onAddCashMovement,
  onDeleteCashMovement,
}) => {
  const defaultCurrency = inferCashCurrency(settings.currency);

  const [initCdfInput, setInitCdfInput] = useState(String(initialCashCDF));
  const [initUsdInput, setInitUsdInput] = useState(String(initialCashUSD));
  const [initSavedBanner, setInitSavedBanner] = useState(false);

  const [type, setType] = useState<'in' | 'out'>('in');
  const [nature, setNature] = useState<CashOperationNature>('vente_manuelle');
  const [opCurrency, setOpCurrency] = useState<CashCurrency>(defaultCurrency);
  const [amount, setAmount] = useState<string>('');
  const [category, setCategory] = useState<string>(DEFAULT_CASH_IN_CATEGORIES[0]);
  const [manualCategory, setManualCategory] = useState<string>('');
  const [note, setNote] = useState<string>('');

  const [ledgerFilter, setLedgerFilter] = useState<
    'all' | 'app' | 'manual' | 'CDF' | 'USD'
  >('all');

  const summary = useMemo(() => {
    let appSalesCDF = 0;
    let appSalesUSD = 0;
    for (const s of sales) {
      const cur = s.currency || defaultCurrency;
      if (cur === 'USD') appSalesUSD += s.totalAmount;
      else appSalesCDF += s.totalAmount;
    }

    let inCDF = 0;
    let inUSD = 0;
    let outCDF = 0;
    let outUSD = 0;
    let manualSalesCDF = 0;
    let manualSalesUSD = 0;

    for (const m of cashMovements) {
      const cur = m.currency || defaultCurrency;
      if (m.type === 'in') {
        if (cur === 'USD') {
          inUSD += m.amount;
          if (m.nature === 'vente_manuelle') manualSalesUSD += m.amount;
        } else {
          inCDF += m.amount;
          if (m.nature === 'vente_manuelle') manualSalesCDF += m.amount;
        }
      } else {
        if (cur === 'USD') outUSD += m.amount;
        else outCDF += m.amount;
      }
    }

    const balanceCDF = initialCashCDF + appSalesCDF + inCDF - outCDF;
    const balanceUSD = initialCashUSD + appSalesUSD + inUSD - outUSD;

    return {
      appSalesCDF,
      appSalesUSD,
      manualSalesCDF,
      manualSalesUSD,
      inCDF,
      inUSD,
      outCDF,
      outUSD,
      balanceCDF,
      balanceUSD,
    };
  }, [sales, cashMovements, initialCashCDF, initialCashUSD, defaultCurrency]);

  const unifiedLedger = useMemo(() => {
    const entries: UnifiedLedgerEntry[] = [];

    for (const s of sales) {
      const cur = s.currency || defaultCurrency;
      entries.push({
        id: `sale-entry-${s.id}`,
        createdAt: s.createdAt,
        source: 'app',
        type: 'in',
        natureLabel: 'Vente App',
        currency: cur,
        amount: s.totalAmount,
        category: `Facture ${s.invoiceNumber} · ${s.customerName}`,
        note: `${s.items.length} article(s) · ${
          s.paymentLabel || s.paymentMethod
        }`,
        deletable: false,
      });
    }

    for (const m of cashMovements) {
      const cur = m.currency || defaultCurrency;
      const resolvedNature: CashOperationNature =
        m.nature || (m.type === 'in' ? 'apport' : 'depense');
      entries.push({
        id: m.id,
        createdAt: m.createdAt,
        source: m.source || 'manual',
        type: m.type,
        natureLabel: NATURE_LABELS[resolvedNature] || 'Opération',
        currency: cur,
        amount: m.amount,
        category: m.category,
        note: m.note,
        deletable: true,
      });
    }

    entries.sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );

    return entries.filter((e) => {
      if (ledgerFilter === 'app') return e.source === 'app';
      if (ledgerFilter === 'manual') return e.source === 'manual';
      if (ledgerFilter === 'CDF') return e.currency === 'CDF';
      if (ledgerFilter === 'USD') return e.currency === 'USD';
      return true;
    });
  }, [sales, cashMovements, defaultCurrency, ledgerFilter]);

  const handleSaveOpening = (e: React.FormEvent) => {
    e.preventDefault();
    const cdf = Math.max(0, parseFloat((initCdfInput || '0').replace(',', '.')) || 0);
    const usd = Math.max(0, parseFloat((initUsdInput || '0').replace(',', '.')) || 0);
    onSaveInitialCash(cdf, usd);
    setInitSavedBanner(true);
    window.setTimeout(() => setInitSavedBanner(false), 2500);
  };

  const handleSwitchType = (nextType: 'in' | 'out') => {
    setType(nextType);
    if (nextType === 'in') {
      setNature('vente_manuelle');
      setCategory(DEFAULT_CASH_IN_CATEGORIES[0]);
    } else {
      setNature('achat');
      setCategory(DEFAULT_CASH_OUT_CATEGORIES[0]);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const numericAmount = parseFloat(amount.replace(',', '.'));
    if (Number.isNaN(numericAmount) || numericAmount <= 0) return;

    onAddCashMovement({
      type,
      amount: numericAmount,
      currency: opCurrency,
      nature,
      source: 'manual',
      category: manualCategory.trim() || category,
      note: note.trim(),
    });

    setAmount('');
    setManualCategory('');
    setNote('');
  };

  const handleExportCsv = () => {
    downloadCsv(
      `caisse-complete-${new Date().toISOString().slice(0, 10)}.csv`,
      ['Date', 'Source', 'Nature', 'Type', 'Devise', 'Montant', 'Catégorie', 'Note'],
      unifiedLedger.map((e) => [
        e.createdAt,
        e.source === 'app' ? 'App automatique' : 'Manuel hors-app',
        e.natureLabel,
        e.type === 'in' ? 'Entrée (+)' : 'Sortie (-)',
        e.currency,
        e.type === 'in' ? e.amount : -e.amount,
        e.category,
        e.note,
      ])
    );
  };

  return (
    <div className="space-y-6">
      {/* Opening Cash Initial Balance (USD & CDF) */}
      <form
        onSubmit={handleSaveOpening}
        className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5 flex flex-col lg:flex-row lg:items-end justify-between gap-4"
      >
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Coins className="h-4 w-4 text-emerald-700" />
            <h2 className="text-sm font-bold text-slate-900">
              Montant initial de la caisse (Ouverture en CDF &amp; USD)
            </h2>
          </div>
          <p className="text-xs text-slate-500">
            Définissez le fonds de caisse de départ en Francs Congolais et en Dollars Américains.
          </p>
        </div>

        <div className="flex flex-wrap items-end gap-3">
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">
              Initial CDF (FC)
            </label>
            <input
              type="number"
              min={0}
              step="any"
              value={initCdfInput}
              onChange={(e) => setInitCdfInput(e.target.value)}
              className="w-36 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-mono font-bold text-slate-900 focus:border-emerald-600 focus:bg-white focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">
              Initial USD ($)
            </label>
            <input
              type="number"
              min={0}
              step="any"
              value={initUsdInput}
              onChange={(e) => setInitUsdInput(e.target.value)}
              className="w-32 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-mono font-bold text-slate-900 focus:border-emerald-600 focus:bg-white focus:outline-none"
            />
          </div>
          <button
            type="submit"
            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-700 cursor-pointer"
          >
            <Save className="h-3.5 w-3.5" />
            <span>
              {initSavedBanner ? 'Ouverture enregistrée' : 'Enregistrer ouverture'}
            </span>
          </button>
        </div>
      </form>

      {/* Dual Currency KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-medium text-slate-500">Solde Caisse CDF</p>
          <p
            className={`mt-1.5 font-mono text-2xl font-bold tabular-nums ${
              summary.balanceCDF >= 0 ? 'text-emerald-700' : 'text-red-700'
            }`}
          >
            {formatDualCash(summary.balanceCDF, 'CDF')}
          </p>
          <p className="mt-1 text-[11px] text-slate-500 font-mono tabular-nums">
            Init {formatDualCash(initialCashCDF, 'CDF')}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-medium text-slate-500">Solde Caisse USD</p>
          <p
            className={`mt-1.5 font-mono text-2xl font-bold tabular-nums ${
              summary.balanceUSD >= 0 ? 'text-emerald-700' : 'text-red-700'
            }`}
          >
            {formatDualCash(summary.balanceUSD, 'USD')}
          </p>
          <p className="mt-1 text-[11px] text-slate-500 font-mono tabular-nums">
            Init {formatDualCash(initialCashUSD, 'USD')}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-medium text-slate-500">
            Total Ventes &amp; Entrées (+)
          </p>
          <p className="mt-1.5 font-mono text-base font-bold text-slate-900 tabular-nums">
            +{formatDualCash(summary.appSalesCDF + summary.inCDF, 'CDF')}
          </p>
          <p className="mt-0.5 font-mono text-sm font-bold text-emerald-700 tabular-nums">
            +{formatDualCash(summary.appSalesUSD + summary.inUSD, 'USD')}
          </p>
          <p className="mt-1 text-[11px] text-slate-500">
            App ({sales.length}) + Saisies manuelles
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-medium text-slate-500">
            Achats &amp; Dépenses (-)
          </p>
          <p className="mt-1.5 font-mono text-base font-bold text-red-700 tabular-nums">
            -{formatDualCash(summary.outCDF, 'CDF')}
          </p>
          <p className="mt-0.5 font-mono text-sm font-bold text-red-800 tabular-nums">
            -{formatDualCash(summary.outUSD, 'USD')}
          </p>
          <p className="mt-1 text-[11px] text-slate-500">
            Approvisionnements &amp; charges
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Form: New Manual Sale (Off-App), Purchase, Expense, or Cash Movement */}
        <form
          onSubmit={handleSubmit}
          className="lg:col-span-5 rounded-xl border border-slate-200 bg-white p-5 space-y-4"
        >
          <div className="flex items-center gap-2 border-b border-slate-200 pb-3">
            <Wallet className="h-5 w-5 text-emerald-700" />
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Opération manuelle (Hors-application)
              </h2>
              <p className="text-xs text-slate-500">
                Enregistrez une vente sans facture app, un achat ou une dépense
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => handleSwitchType('in')}
              className={`inline-flex items-center justify-center gap-1.5 rounded-lg border py-2.5 text-xs font-bold transition-colors cursor-pointer ${
                type === 'in'
                  ? 'border-emerald-700 bg-emerald-700 text-white'
                  : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
              }`}
            >
              <ArrowDownLeft className="h-4 w-4" />
              <span>Entrée / Vente (+)</span>
            </button>
            <button
              type="button"
              onClick={() => handleSwitchType('out')}
              className={`inline-flex items-center justify-center gap-1.5 rounded-lg border py-2.5 text-xs font-bold transition-colors cursor-pointer ${
                type === 'out'
                  ? 'border-red-600 bg-red-600 text-white'
                  : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
              }`}
            >
              <ArrowUpRight className="h-4 w-4" />
              <span>Achat / Dépense (-)</span>
            </button>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Nature de l’opération
              </label>
              <select
                value={nature}
                onChange={(e) => setNature(e.target.value as CashOperationNature)}
                className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2.5 text-xs font-semibold text-slate-900 focus:border-emerald-600 focus:bg-white focus:outline-none"
              >
                {type === 'in' ? (
                  <>
                    <option value="vente_manuelle">Vente hors-app</option>
                    <option value="dette">Encaissement dette</option>
                    <option value="apport">Apport / Renfort</option>
                    <option value="autre">Autre entrée</option>
                  </>
                ) : (
                  <>
                    <option value="achat">Achat marchandise</option>
                    <option value="depense">Dépense / Charge</option>
                    <option value="dette">Paiement fournisseur</option>
                    <option value="retrait">Retrait / Banque</option>
                    <option value="autre">Autre sortie</option>
                  </>
                )}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Devise
              </label>
              <select
                value={opCurrency}
                onChange={(e) => setOpCurrency(e.target.value as CashCurrency)}
                className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2.5 text-xs font-mono font-bold text-slate-900 focus:border-emerald-600 focus:bg-white focus:outline-none"
              >
                <option value="CDF">CDF (FC)</option>
                <option value="USD">USD ($)</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Montant ({opCurrency}) *
            </label>
            <input
              type="number"
              min={0.01}
              step="any"
              required
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder={opCurrency === 'USD' ? 'Ex : 150' : 'Ex : 45000'}
              className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-base font-mono font-bold text-slate-900 focus:border-emerald-600 focus:bg-white focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Catégorie par défaut
            </label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5 text-xs focus:border-emerald-600 focus:bg-white focus:outline-none"
            >
              {(type === 'in'
                ? DEFAULT_CASH_IN_CATEGORIES
                : DEFAULT_CASH_OUT_CATEGORIES
              ).map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Ou libellé personnalisé
            </label>
            <input
              type="text"
              value={manualCategory}
              onChange={(e) => setManualCategory(e.target.value)}
              placeholder="Ex : Facture papier #42, Achat 5 sacs sucre, Carburant..."
              className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs focus:border-emerald-600 focus:bg-white focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Détail / Note (optionnel)
            </label>
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Client, fournisseur ou justification..."
              className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs focus:border-emerald-600 focus:bg-white focus:outline-none"
            />
          </div>

          <button
            type="submit"
            className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-slate-900 py-3 px-4 text-sm font-bold text-white hover:bg-emerald-700 transition-colors cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            <span>
              {type === 'in'
                ? `Enregistrer entrée (${opCurrency})`
                : `Enregistrer sortie (${opCurrency})`}
            </span>
          </button>
        </form>

        {/* Unified Ledger (Auto App Operations + Manual Entries) */}
        <section className="lg:col-span-7 rounded-xl border border-slate-200 bg-white overflow-hidden">
          <div className="border-b border-slate-200 p-4 sm:px-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-base font-bold text-slate-900">
                Journal complet Ventes, Achats &amp; Dépenses ({unifiedLedger.length})
              </h3>
              {unifiedLedger.length > 0 && (
                <button
                  type="button"
                  onClick={handleExportCsv}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>Exporter CSV</span>
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 p-1">
              {(
                [
                  { id: 'all', label: 'Tout' },
                  { id: 'app', label: 'Factures App' },
                  { id: 'manual', label: 'Manuel Hors-App' },
                  { id: 'CDF', label: 'CDF' },
                  { id: 'USD', label: 'USD' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setLedgerFilter(tab.id)}
                  className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                    ledgerFilter === tab.id
                      ? 'bg-slate-900 text-white'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {unifiedLedger.length === 0 ? (
            <div className="p-10 text-center text-xs text-slate-500">
              Aucune opération sur ce filtre. Vos ventes réalisées dans l’application s’ajoutent automatiquement et vous pouvez saisir vos opérations hors-application à gauche.
            </div>
          ) : (
            <div className="divide-y divide-slate-100 max-h-[560px] overflow-y-auto">
              {unifiedLedger.map((entry) => (
                <div
                  key={entry.id}
                  className="flex items-center justify-between gap-3 px-5 py-3.5 hover:bg-slate-50"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className={`flex h-9 w-9 items-center justify-center rounded-lg shrink-0 ${
                        entry.type === 'in'
                          ? 'bg-emerald-50 text-emerald-700'
                          : 'bg-red-50 text-red-700'
                      }`}
                    >
                      {entry.type === 'in' ? (
                        <ArrowDownLeft className="h-4 w-4" />
                      ) : (
                        <ArrowUpRight className="h-4 w-4" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-semibold">
                        <span
                          className={
                            entry.source === 'app'
                              ? 'text-emerald-700'
                              : 'text-slate-600'
                          }
                        >
                          {entry.natureLabel}
                        </span>
                        <span className="text-slate-300" aria-hidden="true">·</span>
                        <span className="text-slate-500">
                          {entry.source === 'app' ? 'Auto App' : 'Manuel'}
                        </span>
                        <span className="text-slate-300" aria-hidden="true">·</span>
                        <span className="font-mono text-slate-500">{entry.currency}</span>
                      </div>
                      <p className="text-sm font-semibold text-slate-900 truncate">
                        {entry.category}
                      </p>
                      <p className="text-xs text-slate-500 truncate">
                        {entry.note ? `${entry.note} · ` : ''}
                        {formatDateTime(entry.createdAt)}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2.5 shrink-0">
                    <span
                      className={`font-mono text-sm font-bold tabular-nums ${
                        entry.type === 'in' ? 'text-emerald-700' : 'text-red-700'
                      }`}
                    >
                      {entry.type === 'in' ? '+' : '-'}
                      {formatDualCash(entry.amount, entry.currency)}
                    </span>
                    {entry.deletable && (
                      <button
                        type="button"
                        onClick={() => onDeleteCashMovement(entry.id)}
                        className="rounded p-1.5 text-slate-400 hover:text-red-600 cursor-pointer"
                        aria-label="Supprimer mouvement"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
