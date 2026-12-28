import { beforeEach, describe, expect, it } from 'vitest';
import { heldSeats, pendingCheckout, type HeldSeats } from './booking-session';

const held: HeldSeats = {
  showtimeId: 's1', seats: ['A1', 'A2'], lockedUntil: '2026-12-28T12:05:00Z',
  movieTitle: 'Whiplash', theaterName: 'PVR', date: '2026-12-28', time: '18:00', screen: 'Screen 1',
};

beforeEach(() => sessionStorage.clear());

describe('booking session (per tab)', () => {
  it('saves, reads and clears the held seats', () => {
    expect(heldSeats.read()).toBeNull();
    heldSeats.save(held);
    expect(heldSeats.read()).toEqual(held);
    heldSeats.clear();
    expect(heldSeats.read()).toBeNull();
  });

  it('ignores held seats without a show or without seats', () => {
    sessionStorage.setItem('bookingInfo', JSON.stringify({ ...held, seats: [] }));
    expect(heldSeats.read()).toBeNull();
    sessionStorage.setItem('bookingInfo', JSON.stringify({ ...held, showtimeId: '' }));
    expect(heldSeats.read()).toBeNull();
  });

  it('survives corrupted storage instead of crashing the page', () => {
    sessionStorage.setItem('bookingInfo', '{not json');
    sessionStorage.setItem('pendingCheckout', 'undefined');
    expect(heldSeats.read()).toBeNull();
    expect(pendingCheckout.read()).toBeNull();
  });

  it('keeps the pending checkout apart from the held seats', () => {
    pendingCheckout.save({ bookingId: 'b1', movieTitle: 'Whiplash', holdExpiresAt: '2026-12-28T12:05:00Z' });
    heldSeats.save(held);
    heldSeats.clear();
    expect(pendingCheckout.read()?.bookingId).toBe('b1');
    sessionStorage.setItem('pendingCheckout', JSON.stringify({ movieTitle: 'x' }));
    expect(pendingCheckout.read()).toBeNull(); // no booking id: nothing to resume
  });
});
