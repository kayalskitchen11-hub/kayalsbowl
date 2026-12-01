import { createHmac, timingSafeEqual } from 'node:crypto';
import { testPaymentPrice } from '../../menu.js';

const amount = testPaymentPrice * 100;
const currency = 'INR';
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const orderIdPattern = /^order_[a-zA-Z0-9]{8,40}$/;
const paymentIdPattern = /^pay_[a-zA-Z0-9]{8,40}$/;
const loopbackOrigin = /^http:\/\/(localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/;

function reject(error, status) {
  return Response.json({ error }, { status });
}

function sign(secret, message) {
  return createHmac('sha256', secret).update(message).digest('hex');
}

function matchesSignature(signature, expected) {
  return typeof signature === 'string' && /^[a-f0-9]{64}$/i.test(signature)
    && timingSafeEqual(Buffer.from(signature, 'hex'), Buffer.from(expected, 'hex'));
}

export async function POST(request) {
  const origin = request.headers.get('origin');
  if (process.env.NODE_ENV !== 'development' || !loopbackOrigin.test(origin ?? '')
    || new URL(origin).host !== request.headers.get('host')) {
    return reject('Open the development site on localhost to use this checkout.', 403);
  }

  const key = process.env.RAZORPAY_KEY_ID?.trim();
  const secret = process.env.RAZORPAY_KEY_SECRET?.trim();
  if (!key?.startsWith('rzp_live_') || !secret) {
    return reject('Set RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET in .env.local, then restart npm run dev.', 503);
  }

  const body = await request.json().catch(() => null);
  if (typeof body?.checkoutId !== 'string' || !uuid.test(body.checkoutId)) {
    return reject('Invalid local checkout reference.', 400);
  }

  const { checkoutId, operation } = body;
  const authorization = `Basic ${Buffer.from(`${key}:${secret}`).toString('base64')}`;

  async function razorpay(path, data) {
    const response = await fetch(`https://api.razorpay.com/v1/${path}`, {
      method: data ? 'POST' : 'GET',
      headers: { Authorization: authorization, 'Content-Type': 'application/json' },
      body: data ? JSON.stringify(data) : undefined,
      cache: 'no-store',
      signal: AbortSignal.timeout(12000),
    });
    if (!response.ok) throw new Error(`Razorpay returned HTTP ${response.status}.`);
    return response.json();
  }

  try {
    if (operation === 'create') {
      const order = await razorpay('orders', {
        amount, currency, receipt: checkoutId, partial_payment: false, notes: { source: 'localhost_payment_test' },
      });
      if (!orderIdPattern.test(order.id) || order.amount !== amount || order.currency !== currency) {
        return reject('Razorpay returned an unexpected amount or order.', 502);
      }
      const checkoutToken = sign(secret, `local-checkout:${checkoutId}:${order.id}`);
      return Response.json({ checkoutId, orderId: order.id, amount, currency, key, status: 'pending', checkoutToken });
    }

    if (operation === 'verify') {
      const { checkoutToken, razorpay_order_id: orderId, razorpay_payment_id: paymentId, razorpay_signature: signature } = body;
      if (typeof orderId !== 'string' || !orderIdPattern.test(orderId)
        || typeof paymentId !== 'string' || !paymentIdPattern.test(paymentId)
        || !matchesSignature(checkoutToken, sign(secret, `local-checkout:${checkoutId}:${orderId}`))
        || !matchesSignature(signature, sign(secret, `${orderId}|${paymentId}`))) {
        return reject('The local test payment could not be verified.', 400);
      }
      const payment = await razorpay(`payments/${paymentId}`);
      if (payment.id !== paymentId || payment.order_id !== orderId || payment.amount !== amount || payment.currency !== currency) {
        return reject('Razorpay returned a payment that does not match this test order.', 409);
      }
      return Response.json({ status: payment.status === 'captured' ? 'paid' : 'pending' });
    }

    return reject('Invalid local payment action.', 400);
  } catch {
    return reject('Razorpay could not complete the request. Check the live keys and payment settings in your Razorpay dashboard.', 502);
  }
}
