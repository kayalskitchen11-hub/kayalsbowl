'use client';

import { useEffect, useRef, useState } from 'react';
import { fruits, plans, priceLabel, storageKey } from './menu';

export default function SubscriptionDialog({ dialogRef, request, onClose }) {
  const [product, setProduct] = useState(request.product);
  const [confirmation, setConfirmation] = useState(null);
  const [error, setError] = useState(false);
  const successTitle = useRef(null);
  const fruitNames = fruits.filter(fruit => request.fruits.includes(fruit.id)).map(fruit => fruit.name);
  const customBowl = product !== 'water' && fruitNames.length > 0;

  useEffect(() => {
    if (confirmation) successTitle.current?.focus();
  }, [confirmation]);

  function savePlan(event) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const draft = {
      product,
      frequency: fields.get('frequency'),
      fruits: customBowl ? request.fruits : [],
      name: fields.get('name').trim(),
      email: fields.get('email').trim(),
      phone: fields.get('phone').trim(),
    };
    try {
      localStorage.setItem(storageKey, JSON.stringify(draft));
      setConfirmation(draft);
    } catch {
      setError(true);
    }
  }

  return (
    <dialog ref={dialogRef} id="subscription-dialog" aria-labelledby={confirmation ? 'success-title' : 'dialog-title'}
      onClose={onClose} onClick={event => {
        if (event.target === event.currentTarget) dialogRef.current.close();
      }}>
      <div className="dialog-inner">
        <button className="close-button" type="button" aria-label="Close subscription form" autoFocus onClick={() => dialogRef.current.close()}>×</button>
        {confirmation ? (
          <div>
            <span className="success-mark" aria-hidden="true">✓</span>
            <h2 id="success-title" ref={successTitle} tabIndex={-1}>Your plan is saved.</h2>
            <p id="plan-summary">{plans[confirmation.product].name} · {priceLabel(plans[confirmation.product].price)} per delivery · {confirmation.frequency === 'weekly' ? 'Weekly' : 'Fortnightly'}</p>
            {customBowl && <p className="dialog-intro">Your bowl includes {fruitNames.join(', ')}.</p>}
            <p className="form-note">Your details are saved on this device as a draft.</p>
            <button className="button button-primary form-submit" type="button" onClick={() => dialogRef.current.close()}>Done</button>
          </div>
        ) : (
          <div>
            <h2 id="dialog-title">Build your plan</h2>
            <p className="dialog-intro">Choose a plan and add your details.</p>
            <form onSubmit={savePlan}>
              <label htmlFor="product">I’d like</label>
              <div className="select-wrap">
                <select id="product" name="product" value={product} onChange={event => setProduct(event.target.value)} required>
                  {Object.entries(plans).map(([id, plan]) => <option key={id} value={id}>{plan.name}</option>)}
                </select>
              </div>
              <p className="form-plan-summary"><strong>{priceLabel(plans[product].price)} per delivery</strong>{customBowl && <span>{fruitNames.join(', ')}</span>}</p>
              <fieldset>
                <legend>How often?</legend>
                <div className="frequency-options">
                  <label><input type="radio" name="frequency" value="weekly" defaultChecked={request.frequency === 'weekly'} required /> Weekly</label>
                  <label><input type="radio" name="frequency" value="fortnightly" defaultChecked={request.frequency === 'fortnightly'} /> Fortnightly</label>
                </div>
              </fieldset>
              <fieldset className="customer-fields">
                <legend>Your details</legend>
                <label htmlFor="customer-name">Full name</label>
                <input id="customer-name" name="name" autoComplete="name" defaultValue={request.name} required maxLength={100} pattern={'.*\\S.*'} />
                <label htmlFor="customer-email">Email address</label>
                <input id="customer-email" name="email" type="email" autoComplete="email" defaultValue={request.email} required maxLength={254} />
                <label htmlFor="customer-phone">Phone <span>(optional)</span></label>
                <input id="customer-phone" name="phone" type="tel" autoComplete="tel" defaultValue={request.phone} maxLength={30} />
              </fieldset>
              <p className="form-note">Preview only. Your plan and details are saved on this device.</p>
              {error && <p className="form-error" role="alert">This browser couldn’t save your plan. Enable site storage and try again.</p>}
              <button className="button button-primary form-submit" type="submit">Save my plan</button>
            </form>
          </div>
        )}
      </div>
    </dialog>
  );
}
