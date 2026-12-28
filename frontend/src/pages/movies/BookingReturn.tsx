import React, { useCallback, useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { qk } from '@/hooks/query-keys';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';
import { AlertCircle, Loader2, XCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { bookingsAPI, apiErrorMessage } from '@/utils/api';

/**
 * Stripe Checkout sends the customer back here. The redirect itself proves
 * nothing: the booking is confirmed only when the server has verified the
 * payment through Stripe's signed webhook, so this page waits for that.
 */

interface PendingCheckout {
  bookingId: string;
  movieId?: string;
  movieTitle?: string;
}

type View =
  | { kind: 'waiting' }
  | { kind: 'slow' }
  | { kind: 'cancelled' } // customer left the Stripe page without paying
  | { kind: 'refunded'; message: string }
  | { kind: 'ended'; message: string }
  | { kind: 'error'; message: string };

const POLL_MS = 2000;
const SLOW_AFTER_MS = 45000;

const REFUND_REASONS: Record<string, string> = {
  seat_conflict: 'Your seat hold ran out while you were paying and another customer booked one of your seats.',
  payment_cancelled: 'You cancelled this booking before the payment arrived.',
  replaced: 'You started a newer checkout for these seats.',
  seats_released: 'The seats were released before the payment arrived.',
  showtime_cancelled: 'The showtime was cancelled.',
  payment_mismatch: 'The payment did not match the booking.',
};

/** How a booking we are waiting on was settled, or null while it is still pending. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- booking shape is typed in the A3 group
function outcomeOf(b: any): 'confirmed' | 'refunded' | 'ended' | null {
  if (!b) return null;
  if (b.status === 'confirmed') return 'confirmed';
  if (b.status === 'cancelled' && b.payment?.paymentIntentId) return 'refunded';
  if ((b.status === 'expired' || b.status === 'cancelled') && b.payment?.status === 'expired') return 'ended';
  return null;
}

const readPending = (): PendingCheckout | null => {
  try {
    return JSON.parse(sessionStorage.getItem('pendingCheckout') || 'null');
  } catch {
    return null;
  }
};

const BookingReturn: React.FC = () => {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const bookingId = params.get('booking') || '';
  const cancelledOnStripe = params.get('cancelled') === '1';
  const pending = readPending();
  const backToSeats = pending?.movieId ? `/movies/${pending.movieId}` : '/movies';
  const [view, setView] = useState<View>(cancelledOnStripe ? { kind: 'cancelled' } : { kind: 'waiting' });
  const [busy, setBusy] = useState(false);

  const finish = useCallback(() => {
    sessionStorage.removeItem('pendingCheckout');
    sessionStorage.removeItem('bookingInfo');
    localStorage.removeItem('appliedOffer');
  }, []);

  // Wait for the webhook to confirm (or refund) the booking: poll every 2 s until it is settled.
  const bookingQuery = useQuery({
    queryKey: qk.bookings.detail(bookingId),
    queryFn: () => bookingsAPI.getBookingById(bookingId),
    enabled: !cancelledOnStripe && Boolean(bookingId),
    staleTime: 0,
    retry: false,
    refetchInterval: (query) => (query.state.status === 'error' || outcomeOf(query.state.data) ? false : POLL_MS),
  });

  useEffect(() => {
    const b = bookingQuery.data;
    const outcome = outcomeOf(b);
    if (outcome === 'confirmed') {
      finish();
      toast.success('Payment received. Your booking is confirmed!');
      navigate(`/confirmation/${b.confirmationCode}`, { replace: true });
    } else if (outcome === 'refunded') {
      finish();
      setView({ kind: 'refunded', message: REFUND_REASONS[b.cancelReason] || 'The booking could not be completed.' });
    } else if (outcome === 'ended') {
      finish();
      setView({ kind: 'ended', message: 'The payment was not completed before your seat hold ended, so you have not been charged.' });
    }
  }, [bookingQuery.data, finish, navigate]);

  useEffect(() => {
    if (bookingQuery.isError) setView({ kind: 'error', message: apiErrorMessage(bookingQuery.error, 'Could not check your booking.') });
  }, [bookingQuery.isError, bookingQuery.error]);

  // Still waiting after 45 s: say so (usually the webhook forwarder is not running).
  useEffect(() => {
    if (cancelledOnStripe || !bookingId) return;
    const t = setTimeout(() => setView((v) => (v.kind === 'waiting' ? { kind: 'slow' } : v)), SLOW_AFTER_MS);
    return () => clearTimeout(t);
  }, [bookingId, cancelledOnStripe]);

  const tryAgain = async () => {
    setBusy(true);
    try {
      const checkout = await bookingsAPI.createCheckoutSession(bookingId);
      window.location.assign(checkout.url);
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Could not reopen the payment page.'));
      setBusy(false);
    }
  };

  const cancelAndRelease = async () => {
    setBusy(true);
    try {
      await bookingsAPI.cancelPendingBooking(bookingId);
      finish();
      toast.success('Booking cancelled and seats released.');
      navigate(backToSeats, { replace: true });
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Could not cancel the booking.'));
      setBusy(false);
    }
  };

  if (!bookingId) {
    return (
      <Panel icon={<AlertCircle className="h-14 w-14 text-red-500" />} title="Missing booking">
        <p>This link is missing the booking reference.</p>
        <Button asChild className="mt-6 bg-filmflex-primary hover:bg-filmflex-primary/90"><Link to="/profile">View my bookings</Link></Button>
      </Panel>
    );
  }

  switch (view.kind) {
    case 'waiting':
    case 'slow':
      return (
        <Panel icon={<Loader2 className="h-14 w-14 animate-spin text-filmflex-primary-text" />} title="Confirming your payment">
          <p>Stripe is confirming your payment with us. This usually takes a few seconds; please keep this page open.</p>
          {view.kind === 'slow' && (
            <p className="mt-4 text-yellow-400">
              This is taking longer than usual. If you were charged, your booking will be confirmed automatically, or
              refunded in full if the seats are no longer available. You can check it any time under{' '}
              <Link to="/profile" className="underline">Booking History</Link>.
            </p>
          )}
        </Panel>
      );
    case 'cancelled':
      return (
        <Panel icon={<XCircle className="h-14 w-14 text-yellow-400" />} title="Payment not completed">
          <p>You left the Stripe page without paying, so you have not been charged.</p>
          <p className="mt-2">Your seats stay held until the 5-minute hold runs out.</p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <Button onClick={tryAgain} disabled={busy} className="bg-filmflex-primary hover:bg-filmflex-primary/90">Return to payment</Button>
            <Button variant="outline" onClick={cancelAndRelease} disabled={busy}>Cancel and release seats</Button>
          </div>
        </Panel>
      );
    case 'refunded':
      return (
        <Panel icon={<AlertCircle className="h-14 w-14 text-yellow-400" />} title="Booking not completed: full refund issued">
          <p>{view.message}</p>
          <p className="mt-2">Your payment has been refunded in full. Refunds usually reach your card in 5-10 working days.</p>
          <Button asChild className="mt-6 bg-filmflex-primary hover:bg-filmflex-primary/90"><Link to={backToSeats}>Choose seats again</Link></Button>
        </Panel>
      );
    case 'ended':
      return (
        <Panel icon={<XCircle className="h-14 w-14 text-yellow-400" />} title="Seat hold ended">
          <p>{view.message}</p>
          <Button asChild className="mt-6 bg-filmflex-primary hover:bg-filmflex-primary/90"><Link to={backToSeats}>Choose seats again</Link></Button>
        </Panel>
      );
    default:
      return (
        <Panel icon={<AlertCircle className="h-14 w-14 text-red-500" />} title="Something went wrong">
          <p>{view.message}</p>
          <Button asChild className="mt-6 bg-filmflex-primary hover:bg-filmflex-primary/90"><Link to="/profile">View my bookings</Link></Button>
        </Panel>
      );
  }
};

const Panel: React.FC<{ icon: React.ReactNode; title: string; children: React.ReactNode }> = ({ icon, title, children }) => (
  <div className="container mx-auto flex flex-col items-center px-4 py-16 text-center">
    <div className="mb-4">{icon}</div>
    <h1 className="mb-4 text-2xl font-bold text-white">{title}</h1>
    <div className="max-w-lg text-gray-300">{children}</div>
  </div>
);

export default BookingReturn;
