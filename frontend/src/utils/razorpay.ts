
declare global {
  interface Window {
    Razorpay: any;
  }
}

interface RazorpayOptions {
  key: string;
  amount: number;
  currency: string;
  name: string;
  description: string;
  order_id?: string;
  handler: (response: any) => void;
  prefill: {
    name: string;
    email: string;
    contact: string;
  };
  theme: {
    color: string;
  };
  modal: {
    ondismiss: () => void;
  };
}

export const initializeRazorpay = (options: RazorpayOptions) => {
  if (!window.Razorpay) {
    console.error('Razorpay script not loaded');
    return;
  }

  const rzp = new window.Razorpay(options);
  rzp.open();
};

export const createRazorpayOrder = async (
  amount: number,
  bookingDetails: any,
  onSuccess: (response: any) => void,
  onError: () => void
) => {
  try {
    // 1. Create order on the backend
    const response = await fetch('http://localhost:5000/api/payments/razorpay/order', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ amount })
    });
    const orderData = await response.json();

    const options: RazorpayOptions = {
      key: 'rzp_test_9999999999', // Replace with your actual Razorpay key
      amount: orderData.amount, // Amount in paise
      currency: orderData.currency,
      name: 'FilmFlex',
      description: `Movie Ticket Booking - ${bookingDetails.movie}`,
      order_id: orderData.id, // Set the order_id generated from backend
      handler: (response: any) => {
        console.log('Payment successful:', response);
        onSuccess(response);
      },
      prefill: {
        name: bookingDetails.customerName || 'Customer',
        email: bookingDetails.customerEmail || 'customer@example.com',
        contact: bookingDetails.customerPhone || '9999999999'
      },
      theme: {
        color: '#e11d48'
      },
      modal: {
        ondismiss: () => {
          console.log('Payment cancelled');
          onError();
        }
      }
    };

    initializeRazorpay(options);
  } catch (err) {
    console.error('Error creating Razorpay order:', err);
    onError();
  }
};
