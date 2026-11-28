import {
  Check,
  Copy,
  MessageCircle,
  MessageSquare,
  Printer,
  Send,
  Truck,
  X,
} from 'lucide-react';
import React, { useState } from 'react';
import type { CompanySettings, Sale } from '../types';
import {
  buildReceiptPlainText,
  buildSmsLink,
  buildWhatsAppLink,
  formatDateTime,
  formatMoney,
  formatPaymentLabel,
} from '../utils/invoiceUtils';

interface InvoiceModalProps {
  sale: Sale | null;
  settings: CompanySettings;
  onClose: () => void;
  onSendSaleToServir?: (sale: Sale) => Promise<void> | void;
}

export const InvoiceModal: React.FC<InvoiceModalProps> = ({
  sale,
  settings,
  onClose,
  onSendSaleToServir,
}) => {
  const [copied, setCopied] = useState(false);
  const [dispatchedServir, setDispatchedServir] = useState(false);

  if (!sale) return null;

  const receiptText = buildReceiptPlainText(sale, settings);
  const whatsappUrl = buildWhatsAppLink(sale.customerPhone, receiptText);
  const smsUrl = buildSmsLink(sale.customerPhone, receiptText);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(receiptText);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard fallback ignored
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 overflow-y-auto">
      <div className="w-full max-w-lg rounded-xl border border-slate-200 bg-white overflow-hidden">
        {/* Modal controls */}
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5 no-print">
          <h2 className="text-base font-semibold text-slate-900">
            Facture & Reçu · {sale.invoiceNumber}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
            aria-label="Fermer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Printable Invoice Area */}
        <div id="printable-invoice" className="p-6 space-y-5 bg-white">
          <div className="flex items-start justify-between gap-4 border-b border-slate-200 pb-4">
            <div>
              <h3 className="text-lg font-bold text-slate-900">
                {settings.companyName}
              </h3>
              <p className="text-xs text-slate-600 mt-0.5">{settings.address}</p>
              <p className="text-xs text-slate-600">Tél : {settings.phone}</p>
              {settings.taxId && (
                <p className="text-xs text-slate-500 font-mono mt-0.5">
                  ID : {settings.taxId}
                </p>
              )}
            </div>
            <div className="text-right">
              <p className="text-xs font-medium text-slate-500">FACTURE N°</p>
              <p className="font-mono text-base font-bold text-slate-900">
                {sale.invoiceNumber}
              </p>
              <p className="text-xs text-slate-500 mt-1">
                {formatDateTime(sale.createdAt)}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4 text-xs border-b border-slate-200 pb-4">
            <div>
              <p className="text-slate-500">Client</p>
              <p className="font-semibold text-slate-900 mt-0.5">{sale.customerName}</p>
              {sale.customerPhone && (
                <p className="text-slate-600 font-mono">{sale.customerPhone}</p>
              )}
            </div>
            <div className="text-right">
              <p className="text-slate-500">Mode & Livraison</p>
              <p className="font-semibold text-slate-900 mt-0.5">
                {formatPaymentLabel(sale.paymentMethod, sale.paymentLabel)}
              </p>
              <p className="text-slate-600 inline-flex items-center justify-end gap-1 mt-0.5">
                {sale.delivery.mode === 'delivery' ? (
                  <>
                    <Truck className="h-3.5 w-3.5 text-emerald-700" />
                    <span>
                      Livraison ({sale.delivery.targetMinutes} min)
                    </span>
                  </>
                ) : (
                  <span>Retrait comptoir</span>
                )}
              </p>
            </div>
          </div>

          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-xs text-slate-500">
                <th className="py-2 text-left font-medium">Article</th>
                <th className="py-2 text-right font-medium">Qté</th>
                <th className="py-2 text-right font-medium">P.U.</th>
                <th className="py-2 text-right font-medium">Total</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {sale.items.map((item, idx) => (
                <tr key={idx}>
                  <td className="py-2.5 pr-2 font-medium text-slate-900">
                    {item.name}
                  </td>
                  <td className="py-2.5 text-right font-mono tabular-nums text-slate-700">
                    {item.quantity} <span className="text-[11px] text-slate-500">{item.unit}</span>
                  </td>
                  <td className="py-2.5 text-right font-mono tabular-nums text-slate-600">
                    {formatMoney(item.unitPrice, settings.currency)}
                  </td>
                  <td className="py-2.5 text-right font-mono tabular-nums font-semibold text-slate-900">
                    {formatMoney(item.quantity * item.unitPrice, settings.currency)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          <div className="border-t border-slate-200 pt-4 space-y-1.5">
            <div className="flex items-center justify-between text-base font-bold text-slate-900">
              <span>TOTAL À PAYER</span>
              <span className="font-mono tabular-nums text-lg text-emerald-700">
                {formatMoney(sale.totalAmount, settings.currency)}
              </span>
            </div>
            <div className="flex items-center justify-between text-xs text-slate-500 no-print">
              <span>Marge bénéficiaire estimée</span>
              <span className="font-mono tabular-nums font-medium text-emerald-700">
                +{formatMoney(sale.totalProfit, settings.currency)}
              </span>
            </div>
          </div>

          {settings.receiptFooter && (
            <p className="border-t border-dashed border-slate-200 pt-3 text-center text-xs text-slate-500">
              {settings.receiptFooter}
            </p>
          )}
        </div>

        {/* Share & Print Actions */}
        <div className="border-t border-slate-200 bg-slate-50 px-5 py-4 space-y-2.5 no-print">
          <div className="grid grid-cols-2 gap-2.5">
            <a
              href={whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center justify-center gap-2 rounded-lg bg-emerald-700 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-emerald-800 whitespace-nowrap"
            >
              <MessageCircle className="h-4 w-4 shrink-0" />
              <span>Envoyer WhatsApp</span>
            </a>
            <a
              href={smsUrl}
              className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-800 transition-colors hover:bg-slate-100 whitespace-nowrap"
            >
              <MessageSquare className="h-4 w-4 shrink-0" />
              <span>Envoyer SMS</span>
            </a>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-100 cursor-pointer"
            >
              <Printer className="h-4 w-4 shrink-0" />
              <span>Imprimer facture</span>
            </button>
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-100 cursor-pointer"
            >
              {copied ? (
                <>
                  <Check className="h-4 w-4 text-emerald-700 shrink-0" />
                  <span className="text-emerald-700">Reçu copié</span>
                </>
              ) : (
                <>
                  <Copy className="h-4 w-4 shrink-0" />
                  <span>Copier le texte</span>
                </>
              )}
            </button>
          </div>

          {onSendSaleToServir && (
            <button
              type="button"
              disabled={dispatchedServir}
              onClick={async () => {
                await onSendSaleToServir(sale);
                setDispatchedServir(true);
              }}
              className={`w-full inline-flex items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-xs font-bold transition-colors cursor-pointer ${
                dispatchedServir
                  ? 'border border-emerald-200 bg-emerald-50 text-emerald-800'
                  : 'bg-slate-900 text-white hover:bg-emerald-700'
              }`}
            >
              {dispatchedServir ? (
                <>
                  <Check className="h-4 w-4" />
                  <span>Facture envoyée aux téléphones SERVIR !</span>
                </>
              ) : (
                <>
                  <Send className="h-4 w-4" />
                  <span>Envoyer cette facture aux téléphones SERVIR (Chargeur / Livreur)</span>
                </>
              )}
            </button>
          )}

          <button
            type="button"
            onClick={onClose}
            className="w-full inline-flex items-center justify-center gap-2 rounded-lg border border-red-200 bg-red-50 px-4 py-2.5 text-xs font-bold text-red-700 hover:bg-red-600 hover:text-white transition-colors cursor-pointer"
          >
            <X className="h-4 w-4" />
            <span>Fermer / Retour</span>
          </button>
        </div>
      </div>
    </div>
  );
};
