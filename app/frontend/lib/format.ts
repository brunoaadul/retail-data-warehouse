export const USD_TO_KES = 130.161716;

export function usdToKes(value: number) {
  return value * USD_TO_KES;
}

export function currency(value: number) {
  const formatted = new Intl.NumberFormat("en-KE", {
    style: "currency",
    currency: "KES",
    currencyDisplay: "narrowSymbol",
    maximumFractionDigits: 0,
  }).format(usdToKes(value));
  return formatted.replace(/^[^0-9+-]*\s*/, "KSh ").replace(/\u00a0/g, " ");
}

export function compactCurrency(value: number) {
  const formatted = new Intl.NumberFormat("en-KE", {
    notation: "compact",
    style: "currency",
    currency: "KES",
    currencyDisplay: "narrowSymbol",
    maximumFractionDigits: 1,
  }).format(usdToKes(value));
  return formatted.replace(/^[^0-9+-]*\s*/, "KSh ").replace(/\u00a0/g, " ");
}

export function integer(value: number) {
  return new Intl.NumberFormat("en-US", {
    maximumFractionDigits: 0,
  }).format(value);
}

export function percent(value: number) {
  return `${value.toFixed(1)}%`;
}
