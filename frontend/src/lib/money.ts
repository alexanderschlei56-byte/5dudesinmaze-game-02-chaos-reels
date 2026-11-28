export function formatStakeMoney(amount: number, currency: string, locale?: string): string {
  const precision = { minimumFractionDigits: 2, maximumFractionDigits: 6 };
  if (currency === 'XGC' || currency === 'XSC') {
    return `${new Intl.NumberFormat(locale, precision).format(amount)} ${currency.slice(1)}`;
  }
  try {
    return new Intl.NumberFormat(locale, { style: 'currency', currency, ...precision }).format(amount);
  } catch {
    return `${new Intl.NumberFormat(locale, precision).format(amount)} ${currency}`;
  }
}
