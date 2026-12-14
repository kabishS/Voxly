/**
 * Dynamically loads Razorpay Checkout JS and opens the payment modal.
 */
let scriptPromise = null;

export function loadRazorpayCheckout() {
  if (typeof window === 'undefined') {
    return Promise.reject(new Error('Window is unavailable'));
  }
  if (window.Razorpay) {
    return Promise.resolve(window.Razorpay);
  }
  if (!scriptPromise) {
    scriptPromise = new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = 'https://checkout.razorpay.com/v1/checkout.js';
      script.async = true;
      script.onload = () => {
        if (window.Razorpay) resolve(window.Razorpay);
        else reject(new Error('Razorpay SDK failed to initialize.'));
      };
      script.onerror = () => {
        scriptPromise = null;
        reject(new Error('Unable to load Razorpay Checkout script.'));
      };
      document.body.appendChild(script);
    });
  }
  return scriptPromise;
}

export async function openRazorpayCheckout({ keyId, order, plan, prefill }) {
  const Razorpay = await loadRazorpayCheckout();
  return new Promise((resolve, reject) => {
    const rzp = new Razorpay({
      key: keyId,
      amount: order.amount,
      currency: order.currency || 'INR',
      name: 'Voxly AI',
      description: `${plan.name} Plan (${plan.priceLabel || ''})`,
      order_id: order.id,
      prefill: {
        name: prefill?.name || '',
        email: prefill?.email || '',
      },
      theme: {
        color: '#0037b0',
      },
      handler: (response) => resolve(response),
      modal: {
        ondismiss: () => reject(new Error('PAYMENT_CANCELLED')),
      },
    });
    rzp.on('payment.failed', (resp) => {
      reject(new Error(resp?.error?.description || 'Payment failed in Razorpay.'));
    });
    rzp.open();
  });
}
