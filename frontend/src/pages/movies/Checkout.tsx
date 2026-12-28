import React, { useState, useEffect } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useProfile } from '@/hooks/queries';
import { useNavigate, useParams } from 'react-router-dom';
import { toast } from 'sonner';
import { bookingsAPI, showtimesAPI, apiErrorMessage } from '@/utils/api';
import {
  CreditCard,
  Loader2,
  IndianRupee,
  Ticket,
  Calendar,
  Clock,
  MapPin,
  Users,
  AlertCircle,
  Timer,
  X,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Separator } from '@/components/ui/separator';

interface BookingInfo {
  showtimeId: string;
  seats: string[];
  lockedUntil: string;
  movieTitle: string;
  theaterName: string;
  date: string;
  time: string;
  screen: string;
}

interface Quote {
  ticketPrice: number;
  seatCount: number;
  subtotal: number;
  convenienceFeePercent: number;
  convenienceFee: number;
  discount: number;
  promoCode: string | null;
  promoTitle: string | null;
  promoNote: string | null;
  totalAmount: number;
}

const readBookingInfo = (): BookingInfo | null => {
  try {
    const info = JSON.parse(sessionStorage.getItem('bookingInfo') || 'null');
    return info?.showtimeId && info?.seats?.length ? info : null;
  } catch {
    return null;
  }
};

const readAppliedOffer = (): string => {
  try {
    return JSON.parse(localStorage.getItem('appliedOffer') || 'null')?.code || '';
  } catch {
    return '';
  }
};

const formatCountdown = (ms: number) => {
  const s = Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

const Checkout = () => {
  const navigate = useNavigate();
  const { id: movieId } = useParams();
  const [info] = useState<BookingInfo | null>(readBookingInfo);
  const [customer, setCustomer] = useState({ name: '', email: '', phone: '' });
  const [promoInput, setPromoInput] = useState('');
  const [promoCode, setPromoCode] = useState<string>(readAppliedOffer);
  const [promoError, setPromoError] = useState<string | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [remaining, setRemaining] = useState<number>(() => (info ? new Date(info.lockedUntil).getTime() - Date.now() : 0));

  // Hold countdown
  useEffect(() => {
    if (!info) return;
    const t = setInterval(() => setRemaining(new Date(info.lockedUntil).getTime() - Date.now()), 1000);
    return () => clearInterval(t);
  }, [info]);

  // Prefill customer details from the profile (fields the customer already typed win).
  const profile = useProfile<{ name?: string; email?: string; phone?: string }>().data;
  useEffect(() => {
    if (!profile) return;
    setCustomer((c) => ({ name: c.name || profile.name || '', email: c.email || profile.email || '', phone: c.phone || profile.phone || '' }));
  }, [profile]);

  // Price breakdown from the server (the same calculation the booking will use).
  const quoteQuery = useQuery<Quote>({
    queryKey: ['quote', info?.showtimeId, info?.seats, promoCode],
    queryFn: () => bookingsAPI.getQuote({ showtimeId: info!.showtimeId, seats: info!.seats, promoCode: promoCode || null }),
    enabled: Boolean(info),
    retry: false,
    placeholderData: keepPreviousData, // keep the breakdown on screen while a code is checked
  });
  const quote = quoteQuery.data ?? null;
  // A rejected promo code: say why, and fall back to the price without it (the query re-runs).
  useEffect(() => {
    if (quoteQuery.isError && promoCode) {
      setPromoError(apiErrorMessage(quoteQuery.error, 'This promo code cannot be applied.'));
      setPromoCode('');
      localStorage.removeItem('appliedOffer');
    }
  }, [quoteQuery.isError, quoteQuery.error, promoCode]);
  const quoteError = quoteQuery.isError && !promoCode ? apiErrorMessage(quoteQuery.error, 'Could not calculate the price.') : null;

  const applyPromo = () => {
    const code = promoInput.trim().toUpperCase();
    if (!code) return;
    setPromoError(null);
    setPromoCode(code);
    setPromoInput('');
  };

  const removePromo = () => {
    setPromoCode('');
    localStorage.removeItem('appliedOffer');
    toast.success('Offer removed');
  };

  const releaseAndGoBack = async () => {
    if (info) {
      try {
        await showtimesAPI.releaseSeats(info.showtimeId, info.seats);
      } catch {
        /* the hold expires on its own */
      }
      sessionStorage.removeItem('bookingInfo');
    }
    navigate(-1);
  };

  const handlePayment = async () => {
    if (!info) return;
    if (!customer.name.trim() || !customer.email.trim() || !customer.phone.trim()) {
      toast.error('Please fill in your name, email and phone number');
      return;
    }
    if (remaining <= 0) {
      toast.error('Your seat hold has expired. Please select your seats again.');
      return;
    }
    setIsProcessing(true);
    try {
      const pending = await bookingsAPI.createPendingBooking({
        showtimeId: info.showtimeId,
        seats: info.seats,
        customerDetails: { name: customer.name.trim(), email: customer.email.trim(), phone: customer.phone.trim() },
        promoCode: promoCode || null,
      });
      const checkout = await bookingsAPI.createCheckoutSession(pending.bookingId);
      // Remembered for the return page (/booking/return), which waits for the webhook.
      sessionStorage.setItem('pendingCheckout', JSON.stringify({
        bookingId: pending.bookingId,
        movieId,
        movieTitle: info.movieTitle,
        holdExpiresAt: checkout.holdExpiresAt,
      }));
      window.location.assign(checkout.url); // Stripe's hosted payment page
    } catch (err: any) {
      toast.error(apiErrorMessage(err, 'Could not start the payment.'));
      setIsProcessing(false);
    }
  };

  if (!info) {
    return (
      <div className="container mx-auto py-16 px-4 flex flex-col items-center justify-center">
        <AlertCircle className="h-16 w-16 text-red-500 mb-4" />
        <h1 className="text-2xl font-bold text-white mb-4 text-center">Missing booking information</h1>
        <p className="text-gray-400 mb-8 text-center max-w-md">
          Please select a movie, showtime and seats before proceeding to checkout.
        </p>
        <Button onClick={() => navigate('/movies')} className="bg-filmflex-primary hover:bg-filmflex-primary/90">
          Browse Movies
        </Button>
      </div>
    );
  }

  const expired = remaining <= 0;

  return (
    <div className="container mx-auto py-8 px-4">
      <div className="flex flex-wrap items-center justify-between gap-4 mb-8">
        <h1 className="text-3xl font-bold text-white">Checkout</h1>
        <div className={`flex items-center gap-2 rounded-full px-4 py-2 text-sm ${expired ? 'bg-red-500/20 text-red-400' : 'bg-filmflex-primary/15 text-filmflex-primary-text'}`}>
          <Timer className="h-4 w-4" />
          {expired ? 'Seat hold expired' : `Seats held for ${formatCountdown(remaining)}`}
        </div>
      </div>

      {expired && (
        <div className="mb-6 rounded-lg border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-300">
          Your 5-minute hold has run out, so other customers can now book these seats.{' '}
          <button className="underline" onClick={() => navigate(-1)}>Select your seats again</button>.
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        <div className="lg:col-span-2 space-y-6">
          {/* Customer Details */}
          <div className="bg-filmflex-dark rounded-lg p-6 border border-white/10">
            <h2 className="text-xl font-bold text-white mb-4">Customer Details</h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <Label htmlFor="name">Full Name</Label>
                <Input id="name" value={customer.name} autoComplete="name"
                  onChange={(e) => setCustomer({ ...customer, name: e.target.value })} placeholder="Enter your full name" />
              </div>
              <div>
                <Label htmlFor="email">Email</Label>
                <Input id="email" type="email" value={customer.email} autoComplete="email"
                  onChange={(e) => setCustomer({ ...customer, email: e.target.value })} placeholder="Tickets are emailed here" />
              </div>
              <div className="md:col-span-2">
                <Label htmlFor="phone">Phone Number</Label>
                <Input id="phone" type="tel" value={customer.phone} autoComplete="tel"
                  onChange={(e) => setCustomer({ ...customer, phone: e.target.value })} placeholder="10-digit mobile number" />
              </div>
            </div>
          </div>

          {/* Payment */}
          <div className="bg-filmflex-dark rounded-lg p-6 border border-white/10">
            <h2 className="text-xl font-bold text-white mb-2">Payment</h2>
            <div className="flex items-center gap-3 p-3 rounded-lg border border-filmflex-primary/40">
              <CreditCard className="h-5 w-5 text-filmflex-primary-text" />
              <div>
                <p className="text-white">Card payment with Stripe</p>
                <p className="text-sm text-gray-400">
                  You'll be taken to Stripe's secure checkout page; card details are never entered on this site.
                  Your seats are held for 5 minutes from when you click Pay, so please complete the payment promptly.
                </p>
              </div>
            </div>
          </div>

          {/* Promo code */}
          <div className="bg-filmflex-dark rounded-lg p-6 border border-white/10">
            <h2 className="text-xl font-bold text-white mb-4">Promo Code</h2>
            {promoCode && quote?.promoCode ? (
              <div className="flex items-center justify-between rounded-lg bg-green-500/10 border border-green-500/30 p-3">
                <div>
                  <p className="text-green-400 font-medium">{quote.promoCode} applied: {quote.promoTitle}</p>
                  {quote.promoNote && <p className="text-xs text-gray-400">{quote.promoNote}</p>}
                </div>
                <Button variant="ghost" size="sm" onClick={removePromo}><X className="h-4 w-4" /></Button>
              </div>
            ) : (
              <div className="flex gap-2">
                <Input value={promoInput} onChange={(e) => setPromoInput(e.target.value)} placeholder="Enter a code, e.g. FLEX20"
                  onKeyDown={(e) => e.key === 'Enter' && applyPromo()} />
                <Button variant="outline" onClick={applyPromo} disabled={!promoInput.trim()}>Apply</Button>
              </div>
            )}
            {promoError && <p className="text-sm text-red-400 mt-2">{promoError}</p>}
          </div>
        </div>

        {/* Order Summary */}
        <div className="bg-filmflex-dark rounded-lg p-6 border border-white/10 h-fit lg:sticky lg:top-24">
          <h2 className="text-xl font-bold text-white mb-4">Order Summary</h2>
          <div className="space-y-3 text-sm">
            <p className="flex items-center text-white font-medium"><Ticket className="h-4 w-4 mr-2 text-filmflex-primary-text" />{info.movieTitle}</p>
            <p className="flex items-center text-gray-300"><MapPin className="h-4 w-4 mr-2 text-filmflex-primary-text" />{info.theaterName} · Screen {info.screen}</p>
            <p className="flex items-center text-gray-300"><Calendar className="h-4 w-4 mr-2 text-filmflex-primary-text" />{new Date(`${info.date}T00:00:00`).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' })}</p>
            <p className="flex items-center text-gray-300"><Clock className="h-4 w-4 mr-2 text-filmflex-primary-text" />{info.time}</p>
            <p className="flex items-center text-gray-300"><Users className="h-4 w-4 mr-2 text-filmflex-primary-text" />Seats: {info.seats.join(', ')}</p>
          </div>

          <Separator className="my-4 bg-white/10" />

          {quoteError ? (
            <p className="text-sm text-red-400">{quoteError}</p>
          ) : !quote ? (
            <div className="flex justify-center py-4"><Loader2 className="h-5 w-5 animate-spin text-filmflex-primary-text" /></div>
          ) : (
            <div className="space-y-2 text-sm">
              <div className="flex justify-between">
                <span className="text-gray-300">Tickets ({quote.seatCount} × ₹{quote.ticketPrice})</span>
                <span className="text-white flex items-center"><IndianRupee className="h-3 w-3" />{quote.subtotal.toLocaleString('en-IN')}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-300">Convenience fee ({quote.convenienceFeePercent}%)</span>
                <span className="text-white flex items-center"><IndianRupee className="h-3 w-3" />{quote.convenienceFee.toLocaleString('en-IN')}</span>
              </div>
              {quote.discount > 0 && (
                <div className="flex justify-between text-green-400">
                  <span>Discount ({quote.promoCode})</span>
                  <span className="flex items-center">-<IndianRupee className="h-3 w-3" />{quote.discount.toLocaleString('en-IN')}</span>
                </div>
              )}
              <Separator className="my-2 bg-white/10" />
              <div className="flex justify-between text-base font-semibold">
                <span className="text-white">Total</span>
                <span className="text-filmflex-primary-text flex items-center"><IndianRupee className="h-4 w-4" />{quote.totalAmount.toLocaleString('en-IN')}</span>
              </div>
            </div>
          )}

          <Button
            onClick={handlePayment}
            disabled={isProcessing || !quote || expired}
            className="w-full mt-6 bg-filmflex-primary hover:bg-filmflex-primary/90"
          >
            {isProcessing ? (
              <><Loader2 className="mr-2 h-4 w-4 animate-spin" />Opening Stripe...</>
            ) : (
              <>Pay {quote ? `₹${quote.totalAmount.toLocaleString('en-IN')}` : ''} with Stripe</>
            )}
          </Button>
          <Button variant="ghost" onClick={releaseAndGoBack} disabled={isProcessing} className="w-full mt-2 text-gray-400">
            Cancel and release seats
          </Button>
        </div>
      </div>
    </div>
  );
};

export default Checkout;
