import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { bookingsAPI, profileAPI, showtimesAPI, apiErrorMessage } from '@/utils/api';
import { openRazorpayCheckout, RazorpaySuccess } from '@/utils/razorpay';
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
  const [info] = useState<BookingInfo | null>(readBookingInfo);
  const [customer, setCustomer] = useState({ name: '', email: '', phone: '' });
  const [quote, setQuote] = useState<Quote | null>(null);
  const [quoteError, setQuoteError] = useState<string | null>(null);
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

  // Prefill customer details from the profile
  useEffect(() => {
    profileAPI.getProfile()
      .then((p) => setCustomer((c) => ({ name: c.name || p.name || '', email: c.email || p.email || '', phone: c.phone || p.phone || '' })))
      .catch(() => {});
  }, []);

  // Price breakdown from the server (the same calculation the booking will use)
  const loadQuote = useCallback(async (code: string) => {
    if (!info) return;
    try {
      const q = await bookingsAPI.getQuote({ showtimeId: info.showtimeId, seats: info.seats, promoCode: code || null });
      setQuote(q);
      setQuoteError(null);
      setPromoError(null);
    } catch (err: any) {
      if (code) {
        // The code was rejected: show why, and fall back to the price without it.
        setPromoError(apiErrorMessage(err, 'This promo code cannot be applied.'));
        setPromoCode('');
        localStorage.removeItem('appliedOffer');
        try {
          setQuote(await bookingsAPI.getQuote({ showtimeId: info.showtimeId, seats: info.seats }));
        } catch (e: any) {
          setQuoteError(apiErrorMessage(e, 'Could not calculate the price.'));
        }
      } else {
        setQuoteError(apiErrorMessage(err, 'Could not calculate the price.'));
      }
    }
  }, [info]);

  useEffect(() => {
    loadQuote(promoCode);
  }, [promoCode, loadQuote]);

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

  const onPaid = async (bookingId: string, payment: RazorpaySuccess) => {
    try {
      const confirmed = await bookingsAPI.confirmBooking(bookingId, {
        paymentId: payment.razorpay_payment_id,
        orderId: payment.razorpay_order_id,
        signature: payment.razorpay_signature,
      });
      sessionStorage.removeItem('bookingInfo');
      localStorage.removeItem('appliedOffer');
      toast.success('Payment successful! Your booking is confirmed.');
      navigate(`/confirmation/${confirmed.confirmationCode}`);
    } catch (err: any) {
      toast.error(apiErrorMessage(err, 'Your payment went through, but we could not confirm the booking. Please contact support with your payment ID.'), { duration: 15000 });
    } finally {
      setIsProcessing(false);
    }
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
      await openRazorpayCheckout(
        pending.bookingId,
        { movie: info.movieTitle, customerName: customer.name, customerEmail: customer.email, customerPhone: customer.phone },
        (payment) => onPaid(pending.bookingId, payment),
        (reason) => {
          // The pending booking is kept: paying again replaces it while the seats are still held.
          toast.error(`${reason} Your seats stay held until the timer runs out.`);
          setIsProcessing(false);
        }
      );
    } catch (err: any) {
      toast.error(err?.response ? apiErrorMessage(err, 'Could not start the payment.') : err.message);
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
        <div className={`flex items-center gap-2 rounded-full px-4 py-2 text-sm ${expired ? 'bg-red-500/20 text-red-400' : 'bg-filmflex-primary/15 text-filmflex-primary'}`}>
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
              <CreditCard className="h-5 w-5 text-filmflex-primary" />
              <div>
                <p className="text-white">Razorpay</p>
                <p className="text-sm text-gray-400">Pay securely with UPI, cards, net banking or wallets. Card details are entered in Razorpay's window, never on this site.</p>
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
            <p className="flex items-center text-white font-medium"><Ticket className="h-4 w-4 mr-2 text-filmflex-primary" />{info.movieTitle}</p>
            <p className="flex items-center text-gray-300"><MapPin className="h-4 w-4 mr-2 text-filmflex-primary" />{info.theaterName} · Screen {info.screen}</p>
            <p className="flex items-center text-gray-300"><Calendar className="h-4 w-4 mr-2 text-filmflex-primary" />{new Date(`${info.date}T00:00:00`).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' })}</p>
            <p className="flex items-center text-gray-300"><Clock className="h-4 w-4 mr-2 text-filmflex-primary" />{info.time}</p>
            <p className="flex items-center text-gray-300"><Users className="h-4 w-4 mr-2 text-filmflex-primary" />Seats: {info.seats.join(', ')}</p>
          </div>

          <Separator className="my-4 bg-white/10" />

          {quoteError ? (
            <p className="text-sm text-red-400">{quoteError}</p>
          ) : !quote ? (
            <div className="flex justify-center py-4"><Loader2 className="h-5 w-5 animate-spin text-filmflex-primary" /></div>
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
                <span className="text-filmflex-primary flex items-center"><IndianRupee className="h-4 w-4" />{quote.totalAmount.toLocaleString('en-IN')}</span>
              </div>
            </div>
          )}

          <Button
            onClick={handlePayment}
            disabled={isProcessing || !quote || expired}
            className="w-full mt-6 bg-filmflex-primary hover:bg-filmflex-primary/90"
          >
            {isProcessing ? (
              <><Loader2 className="mr-2 h-4 w-4 animate-spin" />Processing...</>
            ) : (
              <>Pay {quote ? `₹${quote.totalAmount.toLocaleString('en-IN')}` : ''}</>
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
