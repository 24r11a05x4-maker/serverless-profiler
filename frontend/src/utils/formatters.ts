export function formatCurrency(value: number, decimals = 2): string {
  return `$${value.toFixed(decimals)}`;
}

export function formatLatencyMs(value: number): string {
  return `${value.toFixed(2)} ms`;
}
