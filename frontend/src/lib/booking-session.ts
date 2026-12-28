/*
 * What the booking pages hand to each other through sessionStorage (per tab, so two
 * tabs can book separately):
 *   seat selection -> checkout:    the seats this customer holds, and for how long
 *   checkout -> Stripe -> return:  the pending booking being paid
 */

/** Seats held for the customer (lock-seats) and the show they are for. */
export interface HeldSeats {
  showtimeId: string;
  seats: string[];
  lockedUntil: string;
  movieTitle: string;
  theaterName: string;
  date: string;
  time: string;
  screen: string;
}

/** The booking being paid on Stripe's page. */
export interface PendingCheckout {
  bookingId: string;
  movieId?: string;
  movieTitle: string;
  holdExpiresAt: string;
}

const read = <T>(key: string, valid: (v: T) => boolean): T | null => {
  try {
    const value = JSON.parse(sessionStorage.getItem(key) || 'null') as T | null;
    return value && valid(value) ? value : null;
  } catch {
    return null;
  }
};

export const heldSeats = {
  save: (v: HeldSeats) => sessionStorage.setItem('bookingInfo', JSON.stringify(v)),
  read: () => read<HeldSeats>('bookingInfo', (v) => Boolean(v.showtimeId && v.seats?.length)),
  clear: () => sessionStorage.removeItem('bookingInfo'),
};

export const pendingCheckout = {
  save: (v: PendingCheckout) => sessionStorage.setItem('pendingCheckout', JSON.stringify(v)),
  read: () => read<PendingCheckout>('pendingCheckout', (v) => Boolean(v.bookingId)),
  clear: () => sessionStorage.removeItem('pendingCheckout'),
};
