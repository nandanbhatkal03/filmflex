import { describe, expect, it } from 'vitest';
import { calculateFees, CONVENIENCE_FEE_PERCENT } from './pricing';

describe('price preview', () => {
  it('adds a 5% convenience fee, rounded to whole rupees like the server', () => {
    expect(CONVENIENCE_FEE_PERCENT).toBe(5);
    expect(calculateFees(2, 250)).toEqual({ subtotal: 500, convenienceFee: 25, total: 525 });
    expect(calculateFees(1, 199)).toEqual({ subtotal: 199, convenienceFee: 10, total: 209 }); // 9.95 -> 10
    expect(calculateFees(3, 170)).toEqual({ subtotal: 510, convenienceFee: 26, total: 536 }); // 25.5 -> 26
    expect(calculateFees(1, 189)).toEqual({ subtotal: 189, convenienceFee: 9, total: 198 }); // 9.45 -> 9
  });

  it('is zero for no seats', () => {
    expect(calculateFees(0, 250)).toEqual({ subtotal: 0, convenienceFee: 0, total: 0 });
  });
});
