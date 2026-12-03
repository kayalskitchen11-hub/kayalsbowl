import { useState } from 'react';
import { checkoutQuote, deliverySchedules, gstPercent, plans, priceLabel, testPaymentPrice } from './menu';

const showTestCard = process.env.NODE_ENV === 'development';

const pricingCards = [
  { id: 'bowl', image: 'fruit-bowl.jpg', action: 'Choose fruit bowl' },
  { id: 'duo', image: 'fresh-duo.jpg', action: 'Choose the Fresh Duo' },
  { id: 'water', image: 'detox-water.jpg', action: 'Choose detox water' },
];

export default function Pricing({ onSelect }) {
  const [schedule, setSchedule] = useState('weekly');
  const separateTotal = checkoutQuote('bowl', schedule).totalPaise + checkoutQuote('water', schedule).totalPaise;
  const savings = separateTotal - checkoutQuote('duo', schedule).totalPaise;
  return (
    <section id="subscriptions" className="pricing container" aria-labelledby="pricing-title">
      <div className="section-intro">
        <h2 id="pricing-title">Pick your <em>fresh plan.</em></h2>
        <p>Pay once for all deliveries in the plan you choose.</p>
      </div>
      <fieldset className="pricing-schedule">
        <legend>Delivery plan</legend>
        <div className="pricing-schedule-options frequency-options">
          {Object.entries(deliverySchedules).map(([id, label]) => (
            <label key={id}>
              <input type="radio" name="pricing-schedule" value={id} checked={schedule === id} onChange={() => setSchedule(id)} /> {label}
            </label>
          ))}
        </div>
      </fieldset>
      <div className="price-grid" aria-live="polite">
        {pricingCards.map(({ id, image, action }) => {
          const plan = plans[id];
          const quote = checkoutQuote(id, schedule);
          const offer = id === 'duo' && savings > 0;
          return (
            <article key={id} className={`price-card${offer ? ' price-card-offer' : ''}`}>
              <div className="price-image">
                <img src={`/assets/${image}`} alt="" loading="lazy" />
                {offer && <span className="price-offer-label">Combo offer · Save {priceLabel(savings / 100)}</span>}
              </div>
              <div className="price-card-content">
                <h3>{plan.name}</h3>
                <p>{plan.description}</p>
                <div className="price-line">
                  <strong>{priceLabel(quote.totalPaise / 100)}</strong>
                  {offer && <del aria-label={`Separate price ${priceLabel(separateTotal / 100)}`}>{priceLabel(separateTotal / 100)}</del>}
                  <span>{quote.deliveryCount} deliveries, GST included</span>
                </div>
                <p className="price-tax">{priceLabel(plan.price)} per delivery + {gstPercent}% GST</p>
                <button className={`button ${offer ? 'button-primary' : 'button-outline'}`} type="button" onClick={event => onSelect(event, id, false, schedule)}>{action}</button>
              </div>
            </article>
          );
        })}
      </div>
      {showTestCard && (
        <article className="price-card test-price-card">
          <div>
            <h3>{priceLabel(testPaymentPrice)} payment test</h3>
            <p>Make a real ₹1 Razorpay payment from localhost. No delivery is scheduled.</p>
          </div>
          <button className="button button-outline" type="button" onClick={event => onSelect(event, 'bowl', true)}>
            Test {priceLabel(testPaymentPrice)} checkout
          </button>
        </article>
      )}
    </section>
  );
}
