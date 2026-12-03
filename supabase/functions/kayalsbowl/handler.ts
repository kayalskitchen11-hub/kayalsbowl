import { createClient, type User } from 'npm:@supabase/supabase-js@2.119.2';
import { isIP } from 'node:net';
import { syncOrderSheet } from './google-sheets.ts';
import { RequestError, checkoutTokenHash, isOrderId, isPaymentId, signHmac, validateCheckout, validateProof, verifyHmac } from './validation.ts';

const currency = 'INR';
const pageSize = 25;
const maxBodyLength = 65536;
const dashboardStatuses = ['pending', 'paid', 'details_saved', 'setup_failed', 'creating'];
const orders = 'checkout_orders';
const requestLimits = {
  'owner-login': { hits: 10, seconds: 900 },
  'owner-password': { hits: 5, seconds: 900 },
  'owner-profile': { hits: 20, seconds: 60 },
  'dashboard-customers': { hits: 30, seconds: 60 },
  'checkout-details': { hits: 45, seconds: 60 },
  checkout: { hits: 20, seconds: 60 },
  verify: { hits: 40, seconds: 60 },
};
type Draft = ReturnType<typeof validateCheckout>;
type OrderRow = Omit<Draft, 'phone' | 'delivery_count' | 'subtotal_paise' | 'gst_paise'> & {
  phone: string | null;
  delivery_count: number | null;
  subtotal_paise: number | null;
  gst_paise: number | null;
  created_at: string;
  paid_at: string | null;
  status: string;
  currency: string;
  razorpay_order_id: string | null;
  razorpay_payment_id: string | null;
  google_sheet_row: number;
  checkout_token_hash: string | null;
};
type Order = Pick<OrderRow, 'id' | 'status' | 'amount_paise' | 'currency' | 'razorpay_order_id' | 'razorpay_payment_id'>;
type Schema = {
  public: {
    Tables: { checkout_orders: { Row: OrderRow; Insert: Draft & { checkout_token_hash: string; status?: string }; Update: Partial<OrderRow>; Relationships: [] } };
    Views: Record<never, never>;
    Functions: {
      checkout_dashboard_summary: { Args: Record<never, never>; Returns: Record<string, number> };
      checkout_dashboard_analytics: {
        Args: { period_days: number };
        Returns: Record<string, unknown>;
      };
      checkout_dashboard_lifetime: { Args: Record<never, never>; Returns: { customers: number; captured_paise: number } };
      checkout_dashboard_customers: {
        Args: { page_number: number; search_query: string };
        Returns: { customers: Record<string, unknown>[]; count: number; pageSize: number };
      };
      consume_checkout_request: {
        Args: { bucket_key: string; max_hits: number; window_seconds: number };
        Returns: boolean;
      };
    };
  };
};
type Database = ReturnType<typeof createClient<Schema>>;
type Payment = { id: string; order_id: string; status: string; currency: string; amount: number };

function secret(name: string) {
  const value = Deno.env.get(name);
  if (!value) throw new RequestError(503, 'This service is not configured yet.');
  return value;
}

function client(): Database {
  return createClient<Schema>(secret('SUPABASE_URL'), secret('SUPABASE_SERVICE_ROLE_KEY'), {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

function ensureDatabase(error: unknown) {
  if (error) throw new RequestError(503, 'Orders are temporarily unavailable. Please try again.');
}

async function readBody(request: Request) {
  if (Number(request.headers.get('content-length')) > maxBodyLength) {
    throw new RequestError(413, 'This request is too large.');
  }
  if (!request.body) return '';
  const reader = request.body.getReader();
  const decoder = new TextDecoder();
  let bytes = 0;
  let body = '';
  try {
    for (let chunk = await reader.read(); !chunk.done; chunk = await reader.read()) {
      bytes += chunk.value.byteLength;
      if (bytes > maxBodyLength) {
        void reader.cancel().catch(() => {});
        throw new RequestError(413, 'This request is too large.');
      }
      body += decoder.decode(chunk.value, { stream: true });
    }
    return body + decoder.decode();
  } finally {
    reader.releaseLock();
  }
}

async function enforceRateLimit(db: Database, request: Request, action: keyof typeof requestLimits) {
  const address = [request.headers.get('cf-connecting-ip'), request.headers.get('x-real-ip')]
    .find(value => value && isIP(value));
  const limit = requestLimits[action];
  const bucket = await signHmac(`checkout-rate-limit:${action}:${address ?? 'unidentified'}`, secret('SUPABASE_SERVICE_ROLE_KEY'));
  const { data: allowed, error } = await db.rpc('consume_checkout_request', {
    bucket_key: bucket, max_hits: address ? limit.hits : limit.hits * 5, window_seconds: limit.seconds,
  });
  ensureDatabase(error);
  if (allowed !== true) throw new RequestError(429, 'Too many requests. Wait a little and try again.');
}

function parseBody(rawBody: string): Record<string, unknown> {
  try {
    const body = JSON.parse(rawBody);
    if (body && typeof body === 'object' && !Array.isArray(body)) return body;
  } catch {
    // Respond with the same validation error for malformed JSON.
  }
  throw new RequestError(400, 'Invalid request.');
}

async function razorpayRequest<T>(path: string, body?: Record<string, unknown>): Promise<T> {
  const key = secret('RAZORPAY_KEY_ID');
  const password = secret('RAZORPAY_KEY_SECRET');
  try {
    const response = await fetch(`https://api.razorpay.com/v1/${path}`, {
      method: body ? 'POST' : 'GET',
      headers: { Authorization: `Basic ${btoa(`${key}:${password}`)}`, 'Content-Type': 'application/json' },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(12000),
    });
    if (response.ok) return await response.json();
  } catch {
    // The caller can retry without treating an unavailable provider as a paid order.
  }
  throw new RequestError(502, 'Razorpay is temporarily unavailable. Please try again.');
}

function checkoutResponse(order: Order, key: string) {
  return { checkoutId: order.id, orderId: order.razorpay_order_id, amount: order.amount_paise,
    currency: order.currency, status: order.status, key };
}

async function saveCheckoutDetails(db: Database, body: Record<string, unknown>) {
  const draft = validateCheckout(body);
  const tokenHash = await checkoutTokenHash(body.checkoutToken);
  const { data: inserted, error } = await db.from(orders)
    .upsert({ ...draft, checkout_token_hash: tokenHash, status: 'details_saved' }, { onConflict: 'id', ignoreDuplicates: true }).select().maybeSingle();
  ensureDatabase(error);

  let order = inserted;
  if (!order) {
    const { data, error } = await db.from(orders)
      .update(draft).eq('id', draft.id).eq('checkout_token_hash', tokenHash).eq('status', 'details_saved').select().maybeSingle();
    ensureDatabase(error);
    order = data;
  }
  if (!order) throw new RequestError(409, 'These details can’t be saved. Reopen checkout to start again.');
  await syncOrderSheet(order, 'Awaiting payment');
  return { checkoutId: order.id, status: 'details_saved' };
}

async function startCheckout(db: Database, body: Record<string, unknown>) {
  const draft = validateCheckout(body);
  const tokenHash = await checkoutTokenHash(body.checkoutToken);
  const publicKey = secret('RAZORPAY_KEY_ID');
  secret('RAZORPAY_KEY_SECRET');
  secret('RAZORPAY_WEBHOOK_SECRET');

  const { data: inserted, error } = await db.from(orders)
    .upsert({ ...draft, checkout_token_hash: tokenHash }, { onConflict: 'id', ignoreDuplicates: true }).select().maybeSingle();
  ensureDatabase(error);

  let sheetOrder = inserted;
  if (!inserted) {
    const { data: existing, error } = await db.from(orders).select('*').eq('id', draft.id).eq('checkout_token_hash', tokenHash).maybeSingle();
    ensureDatabase(error);
    if (!existing || (existing.status !== 'details_saved' && !(Object.keys(draft) as (keyof Draft)[]).every(key =>
      JSON.stringify(draft[key]) === JSON.stringify(existing[key])
    ))) {
      throw new RequestError(409, 'The order details have changed. Reopen checkout to start again.');
    }
    if (existing.razorpay_order_id) return checkoutResponse(existing, publicKey);
    if (existing.status !== 'details_saved' && existing.status !== 'setup_failed') {
      throw new RequestError(409, 'This checkout is already being prepared. Try again shortly.');
    }
    const { data: reservation, error: reservationError } = await db.from(orders)
      .update({ ...draft, status: 'creating' }).eq('id', draft.id).eq('checkout_token_hash', tokenHash)
      .eq('status', existing.status).select().maybeSingle();
    ensureDatabase(reservationError);
    if (!reservation) throw new RequestError(409, 'This checkout is already being prepared. Try again shortly.');
    sheetOrder = reservation;
  }

  try {
    if (!sheetOrder) throw new RequestError(503, 'The order could not be saved. Please try again.');
    await syncOrderSheet(sheetOrder, 'Awaiting payment');
    const providerOrder = await razorpayRequest<{ id: string; amount: number; currency: string }>('orders', {
      amount: draft.amount_paise,
      currency,
      receipt: draft.id,
      partial_payment: false,
    });
    if (!isOrderId(providerOrder.id) || providerOrder.amount !== draft.amount_paise || providerOrder.currency !== currency) {
      throw new RequestError(502, 'Razorpay returned an unexpected order. Please try again.');
    }

    const { data: saved, error } = await db.from(orders)
      .update({ razorpay_order_id: providerOrder.id, status: 'pending' })
      .eq('id', draft.id).eq('status', 'creating').select().single();
    ensureDatabase(error);
    if (!saved) throw new RequestError(503, 'The order could not be saved. Please try again.');
    return checkoutResponse(saved, publicKey);
  } catch (error) {
    await db.from(orders).update({ status: 'setup_failed' }).eq('id', draft.id).eq('status', 'creating');
    throw error;
  }
}

async function findOrder(db: Database, column: 'id' | 'razorpay_order_id', value: string): Promise<OrderRow | null> {
  const { data, error } = await db.from(orders)
    .select()
    .eq(column, value).maybeSingle();
  ensureDatabase(error);
  return data;
}

function confirmMatch(order: Order, payment: Payment) {
  if (!payment || !isPaymentId(payment.id) || payment.order_id !== order.razorpay_order_id
    || payment.currency !== order.currency || payment.amount !== order.amount_paise) {
    throw new RequestError(409, 'The payment does not match this order.');
  }
}

async function markPaid(db: Database, order: OrderRow, payment: Payment, retrySheetSync: boolean) {
  confirmMatch(order, payment);
  if (payment.status !== 'captured') return { status: 'pending' };

  let paidOrder = order;
  if (order.status !== 'paid') {
    const { data, error } = await db.from(orders)
      .update({ status: 'paid', razorpay_payment_id: payment.id, paid_at: new Date().toISOString() })
      .eq('id', order.id).eq('status', 'pending').select().maybeSingle();
    ensureDatabase(error);
    const current = data ?? await findOrder(db, 'id', order.id);
    if (!current) throw new RequestError(409, 'The payment does not match this order.');
    paidOrder = current;
  }
  if (paidOrder.status !== 'paid' || paidOrder.razorpay_payment_id !== payment.id) {
    throw new RequestError(409, 'The payment does not match this order.');
  }
  await syncCapturedOrder(paidOrder, retrySheetSync);
  return { status: 'paid', checkoutId: order.id };
}

async function syncCapturedOrder(order: OrderRow, retrySheetSync: boolean) {
  try {
    await syncOrderSheet(order, 'Paid');
  } catch (error) {
    if (retrySheetSync) throw error;
    console.error('Google Sheets sync failed. The capture webhook can retry.');
  }
}

async function verifyPayment(db: Database, body: Record<string, unknown>) {
  const proof = validateProof(body);
  const order = await findOrder(db, 'id', proof.checkoutId);
  if (!order?.razorpay_order_id || order.razorpay_order_id !== proof.razorpay_order_id
    || !await verifyHmac(`${order.razorpay_order_id}|${proof.razorpay_payment_id}`, proof.razorpay_signature, secret('RAZORPAY_KEY_SECRET'))) {
    throw new RequestError(400, 'The payment signature could not be verified.');
  }
  if (order.status === 'paid' && order.razorpay_payment_id === proof.razorpay_payment_id) {
    await syncCapturedOrder(order, false);
    return { status: 'paid', checkoutId: order.id };
  }

  const payment = await razorpayRequest<Payment>(`payments/${proof.razorpay_payment_id}`);
  if (payment.id !== proof.razorpay_payment_id) throw new RequestError(409, 'The payment does not match this order.');
  return await markPaid(db, order, payment, false);
}

async function receiveWebhook(request: Request, rawBody: string) {
  if (!await verifyHmac(rawBody, request.headers.get('x-razorpay-signature'), secret('RAZORPAY_WEBHOOK_SECRET'))) {
    throw new RequestError(401, 'Invalid webhook signature.');
  }
  const event = JSON.parse(rawBody);
  if (event?.event !== 'payment.captured') return { received: true };
  const payment = event?.payload?.payment?.entity as Payment | undefined;
  if (!payment || !isOrderId(payment.order_id) || !isPaymentId(payment.id) || payment.status !== 'captured') {
    throw new RequestError(400, 'Invalid payment event.');
  }
  const db = client();
  const order = await findOrder(db, 'razorpay_order_id', payment.order_id);
  if (order) await markPaid(db, order, payment, true);
  return { received: true };
}

function ownerAccount() {
  return {
    id: secret('DASHBOARD_ADMIN_USER_ID').trim().toLowerCase(),
    email: secret('DASHBOARD_ADMIN_EMAIL').trim().toLowerCase(),
  };
}

function isOwner(user: User | null, owner: ReturnType<typeof ownerAccount>) {
  return Boolean(user?.email_confirmed_at && user.id === owner.id && user.email?.toLowerCase() === owner.email);
}

function ownerAuth() {
  return createClient(secret('SUPABASE_URL'), secret('SUPABASE_ANON_KEY'), {
    auth: { persistSession: false, autoRefreshToken: false },
  }).auth;
}

function ownerProfile(user: User) {
  return {
    email: user.email,
    name: typeof user.user_metadata?.display_name === 'string' ? user.user_metadata.display_name.slice(0, 80) : '',
    lastSignIn: user.last_sign_in_at ?? null,
  };
}

async function signInOwner(body: Record<string, unknown>) {
  const owner = ownerAccount();
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  const password = body.password;
  const denied = 'Could not sign in. Check your owner credentials.';
  if (email !== owner.email || typeof password !== 'string' || !password || password.length > 1024) {
    throw new RequestError(401, denied);
  }

  const auth = ownerAuth();
  const { data, error } = await auth.signInWithPassword({ email, password });
  if (error?.status === 429) throw new RequestError(429, 'Too many sign-in attempts. Try again later.');
  if (error || !data.session || !isOwner(data.user, owner)) throw new RequestError(401, denied);
  return { access_token: data.session.access_token };
}

async function requireOwner(request: Request, db: Database) {
  const token = request.headers.get('authorization')?.match(/^Bearer (\S+)$/i)?.[1];
  if (!token) throw new RequestError(401, 'Sign in to view the dashboard.');
  const owner = ownerAccount();
  const { data: { user }, error: authError } = await db.auth.getUser(token);
  if (authError || !user) throw new RequestError(401, 'Your session has expired. Please sign in again.');
  if (!isOwner(user, owner)) {
    throw new RequestError(403, 'This account does not have dashboard access.');
  }
  return user;
}

async function updateOwnerProfile(request: Request, db: Database, body: Record<string, unknown>) {
  const user = await requireOwner(request, db);
  const name = typeof body.name === 'string' ? body.name.trim() : '';
  if (!name || name.length > 80) throw new RequestError(400, 'Enter a display name between 1 and 80 characters.');
  const { data, error } = await db.auth.admin.updateUserById(user.id, { user_metadata: { display_name: name } });
  if (error || !data.user) throw new RequestError(503, 'The profile could not be saved. Please try again.');
  return { profile: ownerProfile(data.user) };
}

async function resetOwnerPassword(request: Request, db: Database, body: Record<string, unknown>) {
  const user = await requireOwner(request, db);
  const { currentPassword, newPassword } = body;
  if (typeof currentPassword !== 'string' || !currentPassword || currentPassword.length > 1024
    || typeof newPassword !== 'string' || newPassword.length < 12 || new TextEncoder().encode(newPassword).length > 72
    || currentPassword === newPassword) {
    throw new RequestError(400, 'Use a different password with at least 12 characters and no more than 72 bytes.');
  }
  const owner = ownerAccount();
  const auth = ownerAuth();
  const fresh = await auth.signInWithPassword({ email: owner.email, password: currentPassword });
  if (fresh.error?.status === 429) throw new RequestError(429, 'Too many password attempts. Try again later.');
  if (fresh.error || !fresh.data.session || fresh.data.user?.id !== user.id || !isOwner(fresh.data.user, owner)) {
    throw new RequestError(400, 'Your current password could not be verified.');
  }
  const change = await auth.updateUser({ password: newPassword, current_password: currentPassword });
  if (change.error) {
    await auth.signOut({ scope: 'local' });
    if (change.error.status === 422) throw new RequestError(400, 'Choose a new password that meets the security requirements.');
    throw new RequestError(503, 'The password could not be updated. Please try again.');
  }
  await auth.signOut({ scope: 'global' });
  return { updated: true };
}

async function dashboardCustomers(request: Request, db: Database, body: Record<string, unknown>) {
  await requireOwner(request, db);
  const page = body.page;
  const search = typeof body.search === 'string' ? body.search.trim() : '';
  if (typeof page !== 'number' || !Number.isSafeInteger(page) || page < 1 || page > 10000 || search.length > 100) {
    throw new RequestError(400, 'Invalid customer filters.');
  }
  const { data, error } = await db.rpc('checkout_dashboard_customers', { page_number: page, search_query: search });
  ensureDatabase(error);
  return data;
}

async function dashboard(request: Request, url: URL) {
  const db = client();
  const user = await requireOwner(request, db);

  const page = Number(url.searchParams.get('page') ?? '1');
  const status = url.searchParams.get('status') ?? 'all';
  const range = url.searchParams.get('days');
  const days = Number(range);
  if (range !== null && ![7, 30, 90].includes(days)) throw new RequestError(400, 'Invalid analytics period.');
  if (!Number.isSafeInteger(page) || page < 1 || page > 10000 || (status !== 'all' && !dashboardStatuses.includes(status))) {
    throw new RequestError(400, 'Invalid dashboard filters.');
  }
  const from = (page - 1) * pageSize;
  let query = db.from(orders)
    .select('id, created_at, customer_name, email, phone, delivery_address, delivery_area, delivery_latitude, delivery_longitude, product, frequency, fruits, delivery_count, amount_paise, gst_paise, status, razorpay_payment_id', { count: 'exact' })
    .order('created_at', { ascending: false }).order('id', { ascending: false }).range(from, from + pageSize - 1);
  if (status !== 'all') query = query.eq('status', status);
  const analytics = range === null
    ? db.rpc('checkout_dashboard_summary')
    : db.rpc('checkout_dashboard_analytics', { period_days: days });
  const [results, summary, lifetime] = await Promise.all([query, analytics, db.rpc('checkout_dashboard_lifetime')]);
  ensureDatabase(results.error);
  ensureDatabase(summary.error);
  ensureDatabase(lifetime.error);
  return { orders: results.data ?? [], count: results.count ?? 0, pageSize, summary: summary.data, lifetime: lifetime.data, profile: ownerProfile(user) };
}

export async function handleRequest(request: Request) {
  const origin = request.headers.get('origin');
  const allowedOrigins = (Deno.env.get('CHECKOUT_ALLOWED_ORIGINS') ?? '').split(',').map(item => item.trim()).filter(Boolean);
  const cors: Record<string, string> = origin && allowedOrigins.includes(origin) ? {
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Headers': 'authorization, apikey, content-type',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  } : {};
  const headers = { ...cors, Vary: 'Origin', 'Cache-Control': 'no-store' };
  const respond = (data: unknown, status = 200) => Response.json(data, { status, headers });
  const url = new URL(request.url);
  const route = url.pathname.replace(/\/$/, '').split('/').at(-1);

  try {
    if (origin && !allowedOrigins.includes(origin)) throw new RequestError(403, 'This website is not configured for checkout.');
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers });
    if (route === 'dashboard' && request.method === 'GET') return respond(await dashboard(request, url));
    if (request.method === 'POST') {
      if (route === 'razorpay-webhook') return respond(await receiveWebhook(request, await readBody(request)));
      if (route && Object.hasOwn(requestLimits, route)) {
        if (!origin) throw new RequestError(403, 'This website is not configured for checkout.');
        if (request.headers.get('content-type')?.split(';', 1)[0].trim().toLowerCase() !== 'application/json') {
          throw new RequestError(415, 'Send checkout requests as JSON.');
        }
        const db = client();
        await enforceRateLimit(db, request, route as keyof typeof requestLimits);
        const body = parseBody(await readBody(request));
        if (route === 'owner-login') return respond(await signInOwner(body));
        if (route === 'owner-profile') return respond(await updateOwnerProfile(request, db, body));
        if (route === 'owner-password') return respond(await resetOwnerPassword(request, db, body));
        if (route === 'dashboard-customers') return respond(await dashboardCustomers(request, db, body));
        if (route === 'checkout-details') return respond(await saveCheckoutDetails(db, body));
        if (route === 'checkout') return respond(await startCheckout(db, body));
        if (route === 'verify') return respond(await verifyPayment(db, body));
      }
    }
    return respond({ error: 'Not found.' }, 404);
  } catch (error) {
    if (error instanceof RequestError) return respond({ error: error.message }, error.status);
    console.error('Unexpected commerce error', route, error instanceof Error ? error.name : 'unknown');
    return respond({ error: 'The request could not be completed. Please try again later.' }, 500);
  }
}

