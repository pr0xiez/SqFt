/** SqFt invoices are in USD. Never interpret another currency as cents. */
export function usdSettlement(
  currency: unknown,
  cents: unknown
): number | null {
  return currency === "usd" &&
    typeof cents === "number" &&
    Number.isSafeInteger(cents) &&
    cents > 0
    ? cents / 100
    : null;
}
