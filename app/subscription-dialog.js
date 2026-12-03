'use client';

import { useEffect, useRef, useState } from 'react';
import { commerceConfigured, createCheckout, loadRazorpay, localPayment, saveCheckoutDetails, storePendingPayment, verifyCheckout } from './commerce';
import { checkoutPricingVersion, checkoutQuote, deliveryAreas, deliveryCounts, deliverySchedules, fruits, gstPercent,
  orderSchedules, plans, priceLabel, storageKey, testPaymentPrice } from './menu';
import DeliveryLocation from './delivery-location';

function rememberPlan({ product, frequency, fruits }) {
  try {
    localStorage.setItem(storageKey, JSON.stringify({ product, frequency, fruits }));
  } catch {
    // Checkout remains usable when browser storage is unavailable.
  }
}

function PriceBreakdown({ quote, live }) {
  return (
    <dl className="checkout-price-breakdown" aria-live={live ? 'polite' : undefined}>
      <div><dt>Subtotal ({quote.deliveryCount} deliveries)</dt><dd>{priceLabel(quote.subtotalPaise / 100)}</dd></div>
      <div><dt>GST {live ? `(${gstPercent}%)` : ''}</dt><dd>{priceLabel(quote.gstPaise / 100)}</dd></div>
      <div className="checkout-total"><dt>Total</dt><dd>{priceLabel(quote.totalPaise / 100)}</dd></div>
    </dl>
  );
}

export default function SubscriptionDialog({ dialogRef, request, onClose }) {
  const [product, setProduct] = useState(request.product);
  const [frequency, setFrequency] = useState(request.frequency);
  const [phase, setPhase] = useState('idle');
  const [confirmation, setConfirmation] = useState(request.pending ?? null);
  const [error, setError] = useState('');
  const [location, setLocation] = useState(null);
  const [detailsStatus, setDetailsStatus] = useState('');
  const formRef = useRef(null);
  const saveTimer = useRef(null);
  const successTitle = useRef(null);
  const currentAttempt = useRef(null);
  const working = useRef(false);
  const providerOpen = useRef(false);
  const fruitNames = fruits.filter(fruit => request.fruits.includes(fruit.id)).map(fruit => fruit.name);
  const testPayment = process.env.NODE_ENV === 'development' && request.testPayment === true;
  const quote = testPayment ? null : checkoutQuote(product, frequency);
  const pricePaise = testPayment ? testPaymentPrice * 100 : quote.totalPaise;
  const customBowl = !testPayment && product !== 'water' && fruitNames.length > 0;
  const busy = phase !== 'idle';
  const paymentNote = testPayment
    ? 'Razorpay Live Mode will charge ₹1 if you confirm the payment.'
    : commerceConfigured
      ? 'This one-time payment covers all deliveries in your selected plan.'
      : 'Online payment is awaiting setup.';
  const paymentAction = `Pay ${priceLabel(pricePaise / 100)} with Razorpay`;

  useEffect(() => {
    if (confirmation && !busy) successTitle.current?.focus();
  }, [confirmation, busy]);

  useEffect(() => () => clearTimeout(saveTimer.current), []);

  function readDraft(form, pin = location) {
    const fields = new FormData(form);
    const selectedProduct = fields.get('product') ?? product;
    return {
      product: selectedProduct,
      frequency: fields.get('frequency'),
      fruits: !testPayment && selectedProduct !== 'water' ? request.fruits : [],
      name: fields.get('name').trim(),
      email: fields.get('email').trim(),
      phone: fields.get('phone').trim(),
      address: fields.get('address').trim(),
      deliveryArea: fields.get('delivery-area'),
      deliveryLocation: pin,
    };
  }

  function getAttempt(signature) {
    let attempt = currentAttempt.current;
    if (!attempt || (attempt.paymentRequested && attempt.signature !== signature)) {
      const token = Array.from(crypto.getRandomValues(new Uint8Array(32)), byte => byte.toString(16).padStart(2, '0')).join('');
      attempt = { id: crypto.randomUUID(), signature, token };
      currentAttempt.current = attempt;
    }
    return attempt;
  }

  function scheduleDetailsSave(pin = location) {
    clearTimeout(saveTimer.current);
    if (testPayment || !commerceConfigured || working.current) return;
    saveTimer.current = setTimeout(() => {
      const form = formRef.current;
      if (!form?.matches(':valid') || working.current) return;
      const draft = readDraft(form, pin);
      if (draft.address.length < 8) return;
      const signature = JSON.stringify(draft);
      const attempt = getAttempt(signature);
      if (attempt.paymentRequested || attempt.queuedSignature === signature) return;
      if (attempt.savedSignature === signature && !attempt.queuedSignature) return;
      attempt.queuedSignature = signature;
      setDetailsStatus('Saving your details…');
      attempt.saving = (attempt.saving ?? Promise.resolve()).then(async () => {
        if (attempt.queuedSignature !== signature || attempt.paymentRequested) return;
        try {
          if (attempt.savedSignature !== signature) {
            await saveCheckoutDetails({ ...draft, checkoutId: attempt.id, checkoutToken: attempt.token, pricingVersion: checkoutPricingVersion });
            attempt.savedSignature = signature;
          }
          if (attempt.queuedSignature === signature) setDetailsStatus('Details saved. Awaiting payment.');
        } catch {
          if (attempt.queuedSignature === signature) setDetailsStatus('Couldn’t save your details yet. Checkout will try again.');
        } finally {
          if (attempt.queuedSignature === signature) attempt.queuedSignature = null;
        }
      });
    }, 650);
  }

  function finish() {
    working.current = false;
    setPhase('idle');
  }

  async function verifyCharge(order) {
    setPhase('verifying');
    setError('');
    try {
      const result = testPayment ? await localPayment('verify', order.proof) : await verifyCheckout(order.proof);
      if (result.status === 'paid') {
        storePendingPayment(null, testPayment);
        setConfirmation({ ...order, status: 'paid' });
      }
    } catch {
      setError('We couldn’t confirm the payment yet. Check its status again before trying to pay.');
    } finally {
      finish();
    }
  }

  async function submitPayment(event) {
    event.preventDefault();
    if (working.current || (!testPayment && !commerceConfigured)) return;
    clearTimeout(saveTimer.current);
    const draft = readDraft(event.currentTarget);
    const signature = JSON.stringify(draft);
    const attempt = getAttempt(signature);
    attempt.signature = signature;
    attempt.paymentRequested = true;
    working.current = true;
    setError('');
    setPhase('preparing');
    const checkoutId = attempt.id;
    const dialog = dialogRef.current;

    function reopen() {
      providerOpen.current = false;
      if (dialog.isConnected && !dialog.open) dialog.showModal();
    }

    try {
      await attempt.saving;
      const order = testPayment
        ? attempt.order ?? await localPayment('create', { checkoutId })
        : await createCheckout({ ...draft, checkoutId, checkoutToken: attempt.token, pricingVersion: checkoutPricingVersion });
      if (order.checkoutId !== checkoutId || order.currency !== 'INR' || order.amount !== pricePaise) {
        throw new Error('The price has changed. Reload the page before checking out.');
      }

      const summary = { product, amount: order.amount, checkoutId, frequency: draft.frequency, fruits: draft.fruits, quote };
      if (order.status === 'paid') {
        if (!testPayment) rememberPlan(draft);
        setConfirmation({ ...summary, status: 'paid' });
        finish();
        return;
      }
      if (order.status !== 'pending' || !order.orderId || !order.key) {
        throw new Error('The checkout order could not be prepared.');
      }
      if (testPayment) attempt.order = order;
      const Razorpay = await loadRazorpay();

      let paymentReceived = false;
      const checkout = new Razorpay({
        key: order.key,
        order_id: order.orderId,
        amount: order.amount,
        currency: order.currency,
        name: 'kayalsbowl',
        description: testPayment ? 'Local ₹1 payment test' : `${plans[product].name} · ${quote.deliveryCount} deliveries`,
        ...(testPayment ? {} : { prefill: { name: draft.name, email: draft.email, ...(draft.phone && { contact: draft.phone }) } }),
        theme: { color: '#203d2b' },
        modal: {
          ondismiss() {
            if (paymentReceived) return;
            reopen();
            finish();
          },
        },
        handler(payment) {
          paymentReceived = true;
          const proof = {
            checkoutId,
            ...(testPayment && { checkoutToken: order.checkoutToken }),
            razorpay_order_id: payment.razorpay_order_id,
            razorpay_payment_id: payment.razorpay_payment_id,
            razorpay_signature: payment.razorpay_signature,
          };
          const pending = { ...summary, proof, status: 'pending' };
          if (!testPayment) rememberPlan(draft);
          storePendingPayment(pending, testPayment);
          setConfirmation(pending);
          reopen();
          void verifyCharge(pending);
        },
      });
      providerOpen.current = true;
      dialog.close();
      checkout.open();
    } catch (cause) {
      reopen();
      setError(cause.message || 'The checkout could not be opened. Please try again.');
      finish();
    }
  }

  const confirmedFruitNames = confirmation && fruits
    .filter(fruit => confirmation.fruits.includes(fruit.id)).map(fruit => fruit.name);
  const paid = confirmation?.status === 'paid';

  return (
    <dialog ref={dialogRef} id="subscription-dialog" className="checkout-dialog"
      data-layout={confirmation ? 'receipt' : 'form'} aria-labelledby={confirmation ? 'success-title' : 'dialog-title'}
      onClose={() => { if (!providerOpen.current) onClose(); }}
      onCancel={event => { if (working.current) event.preventDefault(); }}
      onClick={event => {
        if (!working.current && event.target === event.currentTarget) dialogRef.current.close();
      }}>
      <div className="dialog-inner">
        <button className="close-button" type="button" aria-label="Close order form" autoFocus disabled={busy} onClick={() => dialogRef.current.close()}>×</button>
        {confirmation ? (
          <div>
            {paid && <span className="success-mark" aria-hidden="true">✓</span>}
            <h2 id="success-title" ref={successTitle} tabIndex={-1}>{paid ? 'Payment confirmed' : 'Payment pending'}</h2>
            <p id="plan-summary">{testPayment
              ? `${priceLabel(confirmation.amount / 100)} live payment test. No delivery scheduled.`
              : `${plans[confirmation.product].name} · ${priceLabel(confirmation.amount / 100)} · ${orderSchedules[confirmation.frequency]}`}</p>
            {confirmation.quote && <PriceBreakdown quote={confirmation.quote} />}
            {confirmedFruitNames.length > 0 && <p className="dialog-intro">Your bowl includes {confirmedFruitNames.join(', ')}.</p>}
            <p className="form-note">{testPayment ? 'Razorpay payment reference' : 'Order reference'} <span className="order-reference">{testPayment ? confirmation.proof?.razorpay_payment_id : confirmation.checkoutId}</span></p>
            {!paid && <p className="form-note" role="status">{busy ? 'Verifying with Razorpay…' : 'Razorpay is still confirming the payment. Check its status before paying again.'}</p>}
            {error && <p className="form-error" role="alert">{error}</p>}
            {paid
              ? <button className="button button-primary form-submit" type="button" onClick={() => dialogRef.current.close()}>Done</button>
              : <button className="button button-primary form-submit" type="button" disabled={busy} onClick={() => {
                if (working.current) return;
                working.current = true;
                void verifyCharge(confirmation);
              }}>Check payment status</button>}
          </div>
        ) : (
          <>
            <h2 id="dialog-title">{testPayment ? `${priceLabel(testPaymentPrice)} payment test` : 'Your delivery plan'}</h2>
            <p className="dialog-intro">{testPayment ? 'Use sample delivery details, then complete the payment in Razorpay.' : 'Choose a plan and enter your delivery details. We save the completed form before payment.'}</p>
            <form ref={formRef} className="checkout-form" onSubmit={submitPayment} onChange={() => scheduleDetailsSave()}>
              <div className="checkout-body">
                <div className="checkout-plan">
                  {!testPayment && (
                    <>
                      <label htmlFor="product">Your plan</label>
                      <div className="select-wrap">
                        <select id="product" name="product" value={product} onChange={event => setProduct(event.target.value)} disabled={busy} required>
                          {Object.entries(plans).map(([id, plan]) => <option key={id} value={id}>{plan.name}</option>)}
                        </select>
                      </div>
                    </>
                  )}
                  {testPayment && <div className="form-plan-summary"><p><strong>{priceLabel(testPaymentPrice)}</strong> live test charge</p></div>}
                  {customBowl && <p className="form-plan-summary">{fruitNames.join(', ')}</p>}
                  {!testPayment && (
                    <fieldset disabled={busy}>
                      <legend>Preferred schedule</legend>
                      <div className="frequency-options">
                        {Object.entries(deliverySchedules).map(([id, label]) => (
                          <label key={id}>
                            <input type="radio" name="frequency" value={id} checked={frequency === id}
                              onChange={() => setFrequency(id)} required />
                            <span>{label}<small>{deliveryCounts[id]} deliveries</small></span>
                          </label>
                        ))}
                      </div>
                      <PriceBreakdown quote={quote} live />
                    </fieldset>
                  )}
                </div>
                <fieldset className="customer-fields checkout-details" disabled={busy}>
                  <legend>Delivery details</legend>
                  <div className="checkout-fields">
                    <div className="checkout-field">
                      <label htmlFor="customer-name">Full name</label>
                      <input id="customer-name" name="name" autoComplete="name" defaultValue={request.name} required maxLength={100} pattern={'.*\\S.*'} />
                    </div>
                    <div className="checkout-field">
                      <label htmlFor="customer-email">Email address</label>
                      <input id="customer-email" name="email" type="email" autoComplete="email" defaultValue={request.email} required maxLength={254} />
                    </div>
                    <div className="checkout-field">
                      <label htmlFor="customer-phone">Phone number</label>
                      <input id="customer-phone" name="phone" type="tel" autoComplete="tel" defaultValue={request.phone}
                        required maxLength={24} pattern={String.raw`\+?(?:[ \(\).\-]*[0-9]){7,15}[ \(\).\-]*`}
                        title="Enter 7 to 15 digits, including your country code if needed" />
                    </div>
                    <div className="checkout-field">
                      <label htmlFor="delivery-area">Delivery area</label>
                      <div className="select-wrap">
                        <select id="delivery-area" name="delivery-area" defaultValue="" required>
                          <option value="" disabled>Choose your area</option>
                          {deliveryAreas.map(area => <option key={area}>{area}</option>)}
                        </select>
                      </div>
                    </div>
                    <div className="checkout-field checkout-field-wide">
                      <label htmlFor="customer-address">Delivery address</label>
                      <textarea id="customer-address" name="address" autoComplete="street-address" placeholder="Door number, street and landmark" rows="2" minLength={8} maxLength={400} required />
                    </div>
                    <DeliveryLocation location={location} setLocation={pin => {
                      setLocation(pin);
                      scheduleDetailsSave(pin);
                    }} />
                  </div>
                </fieldset>
              </div>
              <div className="checkout-actions">
                <div>
                  <p className="form-note">{paymentNote}</p>
                  <div role="status" className="location-status">{detailsStatus}</div>
                  {error && <p className="form-error" role="alert">{error}</p>}
                </div>
                <button className="button button-primary checkout-submit" type="submit" disabled={busy || (!testPayment && !commerceConfigured)}>
                  {busy ? 'Opening Razorpay…' : paymentAction}
                </button>
              </div>
            </form>
          </>
        )}
      </div>
    </dialog>
  );
}
