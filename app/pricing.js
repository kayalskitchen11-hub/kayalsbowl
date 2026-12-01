import { plans, priceLabel, regularDuoPrice, testPaymentPrice } from './menu';

const showTestCard = process.env.NODE_ENV === 'development';

const pricingCards = [
  { id: 'bowl', image: 'fruit-bowl.jpg', action: 'Choose fruit bowl' },
  { id: 'duo', image: 'fresh-duo.jpg', action: 'Choose the Fresh Duo' },
  { id: 'water', image: 'detox-water.jpg', action: 'Choose detox water' },
];

export default function Pricing({ onSelect }) {
  const savings = priceLabel(regularDuoPrice - plans.duo.price);
  return (
    <section id="subscriptions" className="pricing container" aria-labelledby="pricing-title">
      <div className="section-intro">
        <h2 id="pricing-title">Pick your <em>fresh plan.</em></h2>
        <p>Start with a 2-day trial, or choose weekly or monthly delivery. Today’s payment covers your first delivery.</p>
      </div>
      <div className="price-grid">
        {pricingCards.map(({ id, image, action }) => {
          const plan = plans[id];
          const offer = id === 'duo';
          return (
            <article key={id} className={`price-card${offer ? ' price-card-offer' : ''}`}>
              <div className="price-image">
                <img src={`/assets/${image}`} alt="" loading="lazy" />
                {offer && <span className="price-offer-label">Combo offer · Save {savings}</span>}
              </div>
              <div className="price-card-content">
                <h3>{plan.name}</h3>
                <p>{plan.description}</p>
                <div className="price-line">
                  <strong>{priceLabel(plan.price)}</strong>
                  {offer && <del aria-label={`Separate price ${priceLabel(regularDuoPrice)}`}>{priceLabel(regularDuoPrice)}</del>}
                  <span>per delivery</span>
                </div>
                <button className={`button ${offer ? 'button-primary' : 'button-outline'}`} type="button" onClick={event => onSelect(event, id)}>{action}</button>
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
