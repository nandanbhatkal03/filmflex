import type { Booking } from '@/types/api.generated';

/*
 * Booking rules the pages show to the customer. The server enforces each of them again;
 * these only decide what the UI offers.
 */

/** A paid booking can be cancelled (with a full refund) until this many hours before the show. */
export const CANCEL_CUTOFF_HOURS = 2;

export function canCancel(booking: Booking, now = Date.now()): boolean {
  const startsAt = booking.showtimeId?.startsAt;
  if (booking.status !== 'confirmed' || !startsAt) return false;
  return new Date(startsAt).getTime() - now >= CANCEL_CUTOFF_HOURS * 60 * 60 * 1000;
}

/** How a booking we are waiting on after Stripe was settled, or null while it is still pending. */
export function outcomeOf(b: Booking | undefined): 'confirmed' | 'refunded' | 'ended' | null {
  if (!b) return null;
  if (b.status === 'confirmed') return 'confirmed';
  if (b.status === 'cancelled' && b.payment?.paymentIntentId) return 'refunded';
  if ((b.status === 'expired' || b.status === 'cancelled') && b.payment?.status === 'expired') return 'ended';
  return null;
}
