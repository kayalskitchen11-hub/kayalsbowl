import { checkoutPricingVersion, checkoutQuote, deliveryAreas, deliverySchedules, fruits, plans } from '../_shared/catalog.js';

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const orderId = /^order_[A-Za-z0-9]{8,40}$/;
const paymentId = /^pay_[A-Za-z0-9]{8,40}$/;
const hash = /^[0-9a-f]{64}$/i;
const fruitIds = fruits.map(({ id }) => id);
const checkoutFields = new Set([
  'checkoutId', 'checkoutToken', 'pricingVersion', 'product', 'frequency', 'fruits', 'name', 'email', 'phone', 'address', 'deliveryArea', 'deliveryLocation',
]);

export class RequestError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

function matches(value: unknown, pattern: RegExp): value is string {
  return typeof value === 'string' && pattern.test(value);
}

export function isOrderId(value: unknown): value is string {
  return matches(value, orderId);
}

export function isPaymentId(value: unknown): value is string {
  return matches(value, paymentId);
}

function cleaned(value: unknown) {
  return typeof value === 'string' ? value.trim() : '';
}

function isCoordinate(value: unknown, limit: number): value is number {
  return typeof value === 'number' && Number.isFinite(value) && Math.abs(value) <= limit;
}

export function validateCheckout(body: Record<string, unknown>) {
  if (Object.keys(body).some(field => !checkoutFields.has(field))) {
    throw new RequestError(400, 'The checkout request contains an unsupported field.');
  }
  if (body.pricingVersion !== checkoutPricingVersion) {
    throw new RequestError(409, 'Pricing has been updated. Reload the page to see the current totals.');
  }
  const id = body.checkoutId;
  const product = body.product as keyof typeof plans;
  const frequency = body.frequency;
  const chosenFruits = body.fruits;
  const customer_name = cleaned(body.name);
  const email = cleaned(body.email).toLowerCase();
  const phone = cleaned(body.phone);
  const delivery_address = cleaned(body.address);
  const deliveryArea = body.deliveryArea;
  const deliveryLocation = body.deliveryLocation as { latitude?: unknown; longitude?: unknown } | null | undefined;

  if (!matches(id, uuid) || typeof product !== 'string' || !Object.hasOwn(plans, product)
    || typeof frequency !== 'string' || !Object.hasOwn(deliverySchedules, frequency)) {
    throw new RequestError(400, 'Choose a valid product and delivery schedule.');
  }
  if (!Array.isArray(chosenFruits) || new Set(chosenFruits).size !== chosenFruits.length
    || chosenFruits.some(fruit => !fruitIds.includes(fruit)) || (product === 'water' && chosenFruits.length)) {
    throw new RequestError(400, 'Choose valid fruits for your bowl.');
  }
  if (!customer_name || customer_name.length > 100 || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
    || delivery_address.length < 8 || delivery_address.length > 400) {
    throw new RequestError(400, 'Enter a valid name, email and delivery address.');
  }
  if (!/^\+?[0-9() .-]{7,24}$/.test(phone) || !/^\d{7,15}$/.test(phone.replace(/\D/g, ''))) {
    throw new RequestError(400, 'Enter a valid phone number with 7 to 15 digits.');
  }
  if (typeof deliveryArea !== 'string' || !deliveryAreas.includes(deliveryArea)) {
    throw new RequestError(400, 'Choose one of the listed delivery areas.');
  }
  const latitude = deliveryLocation?.latitude;
  const longitude = deliveryLocation?.longitude;
  if (deliveryLocation != null && (!isCoordinate(latitude, 90) || !isCoordinate(longitude, 180))) {
    throw new RequestError(400, 'The delivery pin is invalid. Try updating or removing it.');
  }

  const quote = checkoutQuote(product, frequency);
  return {
    id, product, frequency, fruits: fruitIds.filter(fruit => chosenFruits.includes(fruit)),
    customer_name, email, phone, delivery_address, amount_paise: quote.totalPaise,
    delivery_count: quote.deliveryCount, subtotal_paise: quote.subtotalPaise, gst_paise: quote.gstPaise,
    delivery_area: deliveryArea,
    delivery_latitude: typeof latitude === 'number' ? latitude : null,
    delivery_longitude: typeof longitude === 'number' ? longitude : null,
  };
}

export async function checkoutTokenHash(token: unknown) {
  if (!matches(token, hash)) throw new RequestError(400, 'Refresh the storefront to start a secure checkout.');
  return hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token)));
}

function hex(buffer: ArrayBuffer) {
  return Array.from(new Uint8Array(buffer), byte => byte.toString(16).padStart(2, '0')).join('');
}

export async function signHmac(value: string, secret: string) {
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey('raw', encoder.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return hex(await crypto.subtle.sign('HMAC', key, encoder.encode(value)));
}

export function validateProof(body: Record<string, unknown>) {
  const { checkoutId, razorpay_order_id, razorpay_payment_id, razorpay_signature } = body;
  if (!matches(checkoutId, uuid) || !isOrderId(razorpay_order_id)
    || !isPaymentId(razorpay_payment_id) || !matches(razorpay_signature, hash)) {
    throw new RequestError(400, 'Payment verification details are invalid.');
  }
  return { checkoutId, razorpay_order_id, razorpay_payment_id, razorpay_signature };
}

export async function verifyHmac(value: string, signature: unknown, secret: string) {
  if (!matches(signature, hash)) return false;
  const bytes = Uint8Array.from(signature.match(/../g)!, byte => Number.parseInt(byte, 16));
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey(
    'raw', encoder.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['verify'],
  );
  return crypto.subtle.verify('HMAC', key, bytes, encoder.encode(value));
}
