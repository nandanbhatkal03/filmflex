import api from './api';

declare global {
  interface Window {
    Razorpay: any;
  }
}

export interface RazorpaySuccess {
  razorpay_payment_id: string;
  razorpay_order_id: string;
  razorpay_signature: string;
}

interface CheckoutDetails {
  movie: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
}

/**
 * Opens Razorpay Checkout for a pending booking. The server creates the order
 * from the booking (the amount is never sent from the browser) and returns
 * the test-mode key to use.
 */
export const openRazorpayCheckout = async (
  bookingId: string,
  details: CheckoutDetails,
  onSuccess: (response: RazorpaySuccess) => void,
  onDismiss: (reason: string) => void
) => {
  if (!window.Razorpay) {
    throw new Error('Razorpay Checkout could not be loaded. Check your internet connection or ad blocker.');
  }

  const { data: order } = await api.post('/payments/razorpay/order', { bookingId });

  const rzp = new window.Razorpay({
    key: order.keyId,
    amount: order.amount, // paise, from the server
    currency: order.currency,
    order_id: order.id,
    name: 'FlimFlex',
    description: `Movie tickets: ${details.movie}`,
    handler: onSuccess,
    prefill: {
      name: details.customerName,
      email: details.customerEmail,
      contact: details.customerPhone,
    },
    theme: { color: '#e11d48' },
    modal: {
      ondismiss: () => onDismiss('Payment was cancelled.'),
    },
  });
  rzp.on('payment.failed', (resp: any) => {
    // Razorpay keeps the modal open so the customer can retry; we only report it.
    console.warn('Razorpay payment failed:', resp?.error?.description);
  });
  rzp.open();
};
