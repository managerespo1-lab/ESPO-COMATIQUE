import type {
  CashCurrency,
  CompanySettings,
  CurrencyCode,
  PaymentMethod,
  Sale,
} from '../types';

export function normalizeAppCurrency(currencyCode?: string): CashCurrency {
  const norm = (currencyCode || '').trim().toUpperCase();
  if (norm === '$' || norm === 'USD') return 'USD';
  return 'CDF';
}

export function inferCashCurrency(currencyCode?: string): CashCurrency {
  return normalizeAppCurrency(currencyCode);
}

export function formatDualCash(amount: number, cashCurrency: CashCurrency): string {
  const noDecimals = cashCurrency === 'CDF';
  const rounded = noDecimals
    ? Math.round(amount)
    : Math.round(amount * 100) / 100;
  const formatted = new Intl.NumberFormat('fr-FR', {
    minimumFractionDigits: noDecimals ? 0 : amount % 1 === 0 ? 0 : 2,
    maximumFractionDigits: noDecimals ? 0 : 2,
  }).format(rounded);
  return cashCurrency === 'USD' ? `$${formatted} USD` : `${formatted} CDF`;
}

export function formatMoney(amount: number, currency?: string): string {
  const cur = normalizeAppCurrency(currency);
  return formatDualCash(amount, cur);
}

export function formatDateTime(iso: string): string {
  return new Intl.DateTimeFormat('fr-FR', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(iso));
}

export function formatPaymentLabel(
  method: PaymentMethod,
  customLabel?: string
): string {
  if (customLabel && customLabel.trim()) return customLabel.trim();
  switch (method) {
    case 'cash':
      return 'Espèces';
    case 'mobile_money':
      return 'Mobile Money';
    case 'card':
      return 'Carte bancaire';
    case 'custom':
      return 'Autre mode';
  }
}

export function calculateMarginPercent(costPrice: number, unitPrice: number): number {
  if (unitPrice <= 0) return 0;
  return Math.round(((unitPrice - costPrice) / unitPrice) * 1000) / 10;
}

export function buildReceiptPlainText(sale: Sale, settings: CompanySettings): string {
  const lines = [
    `*${settings.companyName}*`,
    settings.address,
    settings.phone ? `Tél: ${settings.phone}` : '',
    settings.taxId ? `ID: ${settings.taxId}` : '',
    '--------------------------------',
    `Facture: ${sale.invoiceNumber}`,
    `Date: ${formatDateTime(sale.createdAt)}`,
    `Client: ${sale.customerName}`,
    sale.delivery.mode === 'delivery'
      ? `Livraison: ${sale.delivery.address || 'Adresse client'} (${sale.delivery.targetMinutes} min)`
      : 'Retrait: Sur place au comptoir',
    '--------------------------------',
    ...sale.items.map(
      (item) =>
        `${item.quantity} ${item.unit} × ${item.name} = ${formatMoney(
          item.quantity * item.unitPrice,
          settings.currency
        )}`
    ),
    '--------------------------------',
    `*TOTAL: ${formatMoney(sale.totalAmount, settings.currency)}*`,
    `Paiement: ${formatPaymentLabel(sale.paymentMethod, sale.paymentLabel)}`,
    '',
    settings.receiptFooter,
  ].filter(Boolean);

  return lines.join('\n');
}

export function sanitizePhoneForWhatsApp(phone?: string): string {
  if (!phone) return '';
  return phone.replace(/[^\d]/g, '');
}

export function buildWhatsAppLink(
  phone: string | undefined,
  message: string
): string {
  const cleanPhone = sanitizePhoneForWhatsApp(phone);
  const encoded = encodeURIComponent(message);
  return cleanPhone
    ? `https://wa.me/${cleanPhone}?text=${encoded}`
    : `https://wa.me/?text=${encoded}`;
}

export function buildSmsLink(phone: string | undefined, message: string): string {
  const cleanPhone = (phone || '').replace(/[^\d+]/g, '');
  const encoded = encodeURIComponent(message);
  return cleanPhone ? `sms:${cleanPhone}?body=${encoded}` : `sms:?body=${encoded}`;
}

export function downloadCsv(filename: string, headers: string[], rows: (string | number)[][]) {
  const escapeCell = (val: string | number) => {
    const str = String(val ?? '');
    if (str.includes(',') || str.includes('"') || str.includes('\n')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };
  const csv = [headers.map(escapeCell).join(','), ...rows.map((r) => r.map(escapeCell).join(','))].join(
    '\n'
  );
  const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
