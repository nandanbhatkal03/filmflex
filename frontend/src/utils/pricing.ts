/**
 * Mirrors the server's formula (backend/src/services/pricingService.js) for
 * previews only. The server always recalculates; checkout shows its numbers.
 */
export const CONVENIENCE_FEE_PERCENT = 5;

export function calculateFees(seatCount: number, ticketPrice: number) {
  const subtotal = seatCount * ticketPrice;
  const convenienceFee = Math.round((subtotal * CONVENIENCE_FEE_PERCENT) / 100);
  return { subtotal, convenienceFee, total: subtotal + convenienceFee };
}
