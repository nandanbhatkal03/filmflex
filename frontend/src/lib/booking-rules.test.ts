import { describe, expect, it } from 'vitest';
import type { Booking } from '@/types/api.generated';
import { canCancel, outcomeOf } from './booking-rules';

const HOUR = 3600 * 1000;
const NOW = Date.parse('2026-12-28T12:00:00Z');

const booking = (over: Partial<Booking> = {}): Booking =>
  ({
    status: 'confirmed',
    showtimeId: { _id: 's', date: '2026-12-28', time: '18:00', screen: 'Screen 1', startsAt: new Date(NOW + 6 * HOUR).toISOString(), price: 200 },
    ...over,
  }) as Booking;
const startingIn = (ms: number) => booking({ showtimeId: { ...booking().showtimeId!, startsAt: new Date(NOW + ms).toISOString() } });

describe('canCancel (until 2 hours before the show)', () => {
  it('allows a confirmed booking up to exactly 2 hours before the start', () => {
    expect(canCancel(startingIn(6 * HOUR), NOW)).toBe(true);
    expect(canCancel(startingIn(2 * HOUR), NOW)).toBe(true);
  });

  it('refuses inside the last 2 hours and after the start', () => {
    expect(canCancel(startingIn(2 * HOUR - 1000), NOW)).toBe(false);
    expect(canCancel(startingIn(-HOUR), NOW)).toBe(false);
  });

  it('refuses anything that is not a confirmed booking, or has no show', () => {
    for (const status of ['pending', 'cancelled', 'expired'] as const) expect(canCancel(booking({ status }), NOW)).toBe(false);
    expect(canCancel(booking({ showtimeId: null }), NOW)).toBe(false);
  });
});

describe('outcomeOf (the return page after Stripe)', () => {
  it('keeps waiting while the booking is pending or unknown', () => {
    expect(outcomeOf(undefined)).toBeNull();
    expect(outcomeOf(booking({ status: 'pending', payment: { status: 'open' } }))).toBeNull();
    expect(outcomeOf(booking({ status: 'pending', payment: { status: 'paid', paymentIntentId: 'pi_1' } }))).toBeNull();
  });

  it('reports a confirmed booking', () => {
    expect(outcomeOf(booking())).toBe('confirmed');
  });

  it('reports a refund when a paid booking was cancelled (e.g. the seats were taken meanwhile)', () => {
    expect(outcomeOf(booking({ status: 'cancelled', payment: { paymentIntentId: 'pi_1', status: 'refunded' } }))).toBe('refunded');
  });

  it('reports the end of an unpaid checkout once Stripe closed the session', () => {
    expect(outcomeOf(booking({ status: 'expired', payment: { status: 'expired' } }))).toBe('ended');
    expect(outcomeOf(booking({ status: 'cancelled', payment: { status: 'expired' } }))).toBe('ended');
    expect(outcomeOf(booking({ status: 'expired', payment: { status: 'open' } }))).toBeNull(); // Stripe session still open
  });
});
