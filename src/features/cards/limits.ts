export function projectedLimit(
  available: number,
  amount: number | null,
  previous = 0,
) {
  return amount !== null && amount > 0 ? available + previous - amount : null;
}
