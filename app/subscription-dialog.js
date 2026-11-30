'use client';

import { useEffect, useRef, useState } from 'react';
import { commerceConfigured, createCheckout, loadRazorpay, storePendingPayment, verifyCheckout } from './commerce';
import { fruits, plans, priceLabel, storageKey } from './menu';

function rememberPlan({ product, frequency, fruits }) {
  try {
    localStorage.setItem(storageKey, JSON.stringify({ product, frequency, fruits }));
  } catch {
    // Checkout remains usable when browser storage is unavailable.
  }
}

export default function SubscriptionDialog({ dialogRef, request, onClose }) {
  const [product, setProduct] = useState(request.product);
  const [phase, setPhase] = useState('idle');
  const [confirmation, setConfirmation] = useState(request.pending ?? null);
  const [error, setError] = useState('');
  const successTitle = useRef(null);
  const currentAttempt = useRef(null);
  const working = useRef(false);
  const providerOpen = useRef(false);
  const fruitNames = fruits.filter(fruit => request.fruits.includes(fruit.id)).map(fruit => fruit.name);
  const customBowl = product !== 'water' && fruitNames.length > 0;
  const busy = phase !== 'idle';

  useEffect(() => {
    if (confirmation && !busy) successTitle.current?.focus();
  }, [confirmation, busy]);

  function finish() {
    working.current = false;
    setPhase('idle');
  }

  async function verifyCharge(order) {
    setPhase('verifying');
    setError('');
    try {
      const result = await verifyCheckout(order.proof);
      if (result.status === 'paid') {
        storePendingPayment(null);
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
    if (working.current || !commerceConfigured) return;
    working.current = true;
    setError('');
    setPhase('preparing');
    const fields = new FormData(event.currentTarget);
    const draft = {
      product,
      frequency: fields.get('frequency'),
      fruits: customBowl ? request.fruits : [],
      name: fields.get('name').trim(),
      email: fields.get('email').trim(),
      phone: fields.get('phone').trim(),
      address: fields.get('address').trim(),
    };
    const signature = JSON.stringify(draft);
    if (currentAttempt.current?.signature !== signature) {
      currentAttempt.current = { signature, id: crypto.randomUUID() };
    }
    const checkoutId = currentAttempt.current.id;
    const dialog = dialogRef.current;

    function reopen() {
      providerOpen.current = false;
      if (dialog.isConnected && !dialog.open) dialog.showModal();
    }

    try {
      const Razorpay = await loadRazorpay();
      const order = await createCheckout({ ...draft, checkoutId });
      if (order.checkoutId !== checkoutId || order.currency !== 'INR' || order.amount !== plans[product].price * 100) {
        throw new Error('The price has changed. Reload the page before checking out.');
      }

      const summary = { product, amount: order.amount, checkoutId, frequency: draft.frequency, fruits: draft.fruits };
      if (order.status === 'paid') {
        rememberPlan(draft);
        setConfirmation({ ...summary, status: 'paid' });
        finish();
        return;
      }
      if (order.status !== 'pending' || !order.orderId || !order.key) {
        throw new Error('The checkout order could not be prepared.');
      }

      let paymentReceived = false;
      const checkout = new Razorpay({
        key: order.key,
        order_id: order.orderId,
        amount: order.amount,
        currency: order.currency,
        name: 'kayalsbowl',
        description: `${plans[product].name} · first delivery`,
        prefill: { name: draft.name, email: draft.email, ...(draft.phone && { contact: draft.phone }) },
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
            razorpay_order_id: payment.razorpay_order_id,
            razorpay_payment_id: payment.razorpay_payment_id,
            razorpay_signature: payment.razorpay_signature,
          };
          const pending = { ...summary, proof, status: 'pending' };
          rememberPlan(draft);
          storePendingPayment(pending);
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
    <dialog ref={dialogRef} id="subscription-dialog" aria-labelledby={confirmation ? 'success-title' : 'dialog-title'}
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
            <p id="plan-summary">{plans[confirmation.product].name} · {priceLabel(confirmation.amount / 100)} · {confirmation.frequency === 'weekly' ? 'Weekly preference' : 'Fortnightly preference'}</p>
            {confirmedFruitNames.length > 0 && <p className="dialog-intro">Your bowl includes {confirmedFruitNames.join(', ')}.</p>}
            <p className="form-note">Order reference <span className="order-reference">{confirmation.checkoutId}</span></p>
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
            <h2 id="dialog-title">Your first delivery</h2>
            <p className="dialog-intro">Choose a plan and enter your delivery details.</p>
            <form onSubmit={submitPayment}>
              <label htmlFor="product">I’d like</label>
              <div className="select-wrap">
                <select id="product" name="product" value={product} onChange={event => setProduct(event.target.value)} disabled={busy} required>
                  {Object.entries(plans).map(([id, plan]) => <option key={id} value={id}>{plan.name}</option>)}
                </select>
              </div>
              <p className="form-plan-summary"><strong>{priceLabel(plans[product].price)} today</strong>{customBowl && <span>{fruitNames.join(', ')}</span>}</p>
              <fieldset disabled={busy}>
                <legend>Preferred schedule</legend>
                <div className="frequency-options">
                  <label><input type="radio" name="frequency" value="weekly" defaultChecked={request.frequency === 'weekly'} required /> Weekly</label>
                  <label><input type="radio" name="frequency" value="fortnightly" defaultChecked={request.frequency === 'fortnightly'} /> Fortnightly</label>
                </div>
              </fieldset>
              <fieldset className="customer-fields" disabled={busy}>
                <legend>Your details</legend>
                <label htmlFor="customer-name">Full name</label>
                <input id="customer-name" name="name" autoComplete="name" defaultValue={request.name} required maxLength={100} pattern={'.*\\S.*'} />
                <label htmlFor="customer-email">Email address</label>
                <input id="customer-email" name="email" type="email" autoComplete="email" defaultValue={request.email} required maxLength={254} />
                <label htmlFor="customer-phone">Phone <span>(optional)</span></label>
                <input id="customer-phone" name="phone" type="tel" autoComplete="tel" defaultValue={request.phone} maxLength={24} />
                <label htmlFor="customer-address">Delivery address</label>
                <textarea id="customer-address" name="address" autoComplete="street-address" rows="2" minLength={8} maxLength={400} required />
              </fieldset>
              <p className="form-note">{commerceConfigured
                ? 'Razorpay handles this one-time payment. We save your contact details, address and delivery preference with the order.'
                : 'Online payment is awaiting setup.'}</p>
              {error && <p className="form-error" role="alert">{error}</p>}
              <button className="button button-primary form-submit" type="submit" disabled={busy || !commerceConfigured}>
                {busy ? 'Opening Razorpay…' : `Pay ${priceLabel(plans[product].price)} with Razorpay`}
              </button>
            </form>
          </>
        )}
      </div>
    </dialog>
  );
}
