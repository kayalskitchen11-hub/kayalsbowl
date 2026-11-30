const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/+$/, '');
const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
export const commerceConfigured = Boolean(supabaseUrl && publishableKey);

async function request(path, { token, body, fallback } = {}) {
  if (!commerceConfigured) throw new Error('Online checkout and the dashboard are awaiting setup.');

  let response;
  try {
    response = await fetch(`${supabaseUrl}${path}`, {
      method: body ? 'POST' : 'GET',
      headers: {
        apikey: publishableKey,
        ...(token && { Authorization: `Bearer ${token}` }),
        ...(body && { 'Content-Type': 'application/json' }),
      },
      body: body ? JSON.stringify(body) : undefined,
      cache: 'no-store',
      signal: AbortSignal.timeout(20000),
    });
  } catch {
    throw new Error('The service could not be reached. Please try again.');
  }

  const result = await response.json().catch(() => null);
  if (!response.ok || !result) {
    const error = new Error(fallback || result?.error || 'The request could not be completed.');
    error.status = response.status;
    throw error;
  }
  return result;
}

export const createCheckout = body => request('/functions/v1/kayalsbowl/checkout', { body });
export const verifyCheckout = body => request('/functions/v1/kayalsbowl/verify', { body });
export const loadDashboard = (token, status, page) =>
  request(`/functions/v1/kayalsbowl/dashboard?${new URLSearchParams({ status, page })}`, { token });

export async function signInOwner(email, password) {
  const result = await request('/auth/v1/token?grant_type=password', {
    body: { email, password },
    fallback: 'Could not sign in. Check your owner credentials.',
  });
  if (!result.access_token) throw new Error('Could not sign in. Check your owner credentials.');
  return result.access_token;
}

const pendingPaymentKey = 'kayalsbowl-pending-payment';

export function getPendingPayment() {
  try {
    const payment = JSON.parse(sessionStorage.getItem(pendingPaymentKey));
    return payment?.status === 'pending' && typeof payment.checkoutId === 'string'
      && payment.proof?.checkoutId === payment.checkoutId && Array.isArray(payment.fruits) ? payment : null;
  } catch {
    return null;
  }
}

export function storePendingPayment(payment) {
  try {
    if (payment) sessionStorage.setItem(pendingPaymentKey, JSON.stringify(payment));
    else sessionStorage.removeItem(pendingPaymentKey);
  } catch {
    // Server verification and the webhook still work without browser storage.
  }
}

let checkoutScript;

export function loadRazorpay() {
  if (window.Razorpay) return Promise.resolve(window.Razorpay);

  checkoutScript ??= new Promise((resolve, reject) => {
    const script = document.createElement('script');
    let timeout;
    function fail() {
      clearTimeout(timeout);
      script.remove();
      reject(new Error('Razorpay could not load. Please try again.'));
    }

    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.async = true;
    script.onload = () => {
      clearTimeout(timeout);
      if (window.Razorpay) resolve(window.Razorpay);
      else fail();
    };
    script.onerror = fail;
    timeout = setTimeout(fail, 12000);
    document.head.appendChild(script);
  }).catch(error => {
    checkoutScript = undefined;
    throw error;
  });
  return checkoutScript;
}
