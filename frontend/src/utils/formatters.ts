export const USD_TO_INR = 84;

const inrFormatter = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 0,
});

export function formatINR(usdValue: number): string {
  return inrFormatter.format(Math.round(usdValue * USD_TO_INR));
}

export function formatCurrency(value: number, decimals = 2): string {
  return `$${value.toFixed(decimals)}`;
}

export function formatLatencyMs(value: number): string {
  return `${value.toFixed(2)} ms`;
}
