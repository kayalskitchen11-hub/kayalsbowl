'use client';

import { useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import BowlBuilder from './bowl-builder';
import Brand from './brand';
import Pricing from './pricing';
import SubscriptionDialog from './subscription-dialog';
import { getPendingPayment } from './commerce';
import { deliveryAreas, deliverySchedules, fruits, plans, storageKey } from './menu';

const emptyRequest = { product: 'duo', frequency: 'weekly', fruits: [] };

function getSavedPlan() {
  try {
    return JSON.parse(localStorage.getItem(storageKey));
  } catch {
    return null;
  }
}

export default function Home() {
  const [selection, setSelection] = useState([]);
  const [request, setRequest] = useState(emptyRequest);
  const [dialogVersion, setDialogVersion] = useState(0);
  const dialogRef = useRef(null);
  const trigger = useRef(null);

  useEffect(() => {
    const saved = getSavedPlan();
    if (Array.isArray(saved?.fruits)) {
      setSelection(fruits.filter(fruit => saved.fruits.includes(fruit.id)).map(fruit => fruit.id));
    }
  }, []);

  function openPlan(event, product, testPayment = false, schedule) {
    trigger.current = event.currentTarget;
    const saved = testPayment ? null : getSavedPlan();
    const savedProduct = Object.hasOwn(plans, saved?.product) ? saved.product : 'duo';
    const pending = getPendingPayment(testPayment);

    flushSync(() => {
      setRequest({
        product: product || savedProduct,
        testPayment,
        frequency: schedule ?? (Object.hasOwn(deliverySchedules, saved?.frequency) ? saved.frequency : emptyRequest.frequency),
        fruits: testPayment ? [] : selection,
        name: saved?.name,
        email: saved?.email,
        phone: saved?.phone,
        pending: Object.hasOwn(plans, pending?.product) ? pending : null,
      });
      setDialogVersion(version => version + 1);
    });
    dialogRef.current.showModal();
  }

  return (
    <>
      <a className="skip-link" href="#main">Skip to content</a>
      <header className="site-header">
        <div className="container header-inner">
          <Brand />
          <nav aria-label="Main navigation">
            <a href="#menu">The menu</a>
            <a href="#build">Build a bowl</a>
            <a href="#subscriptions">Pricing &amp; offers</a>
          </nav>
          <button className="button button-small button-outline" type="button" onClick={openPlan}>Subscribe</button>
        </div>
      </header>
      <main id="main">
        <section className="hero container" aria-labelledby="hero-title">
          <div className="hero-copy">
            <p className="eyebrow"><span aria-hidden="true" /> Fruit bowls &amp; detox water</p>
            <h1 id="hero-title">A little more <em>fresh.</em></h1>
            <p className="hero-description">Bowls of freshly cut fruit and crisp, fruit-infused water. A bright little break in your day.</p>
            <div className="hero-actions">
              <a className="button button-primary" href="#build">Build my bowl</a>
              <a className="text-link" href="#subscriptions">See plans &amp; offers</a>
            </div>
          </div>
          <figure className="hero-photo">
            <img src="/assets/fresh-duo.jpg" alt="Fresh mango, kiwi, berries and pineapple with a glass of lime and mint infused water" width="1450" height="967" fetchPriority="high" />
            <figcaption><span aria-hidden="true">✦</span> The Fresh Duo</figcaption>
          </figure>
        </section>

        <div className="ingredient-band" aria-label="What goes into the Fresh Duo">
          <div className="container ingredient-inner">
            <span><b aria-hidden="true">✿</b> {fruits.length} fruits to mix and match</span>
            <span><b aria-hidden="true">✧</b> Real fruit &amp; herb infusions</span>
            <a href="#preparation"><b aria-hidden="true">☼</b> No bare-hand contact</a>
          </div>
        </div>

        <section id="menu" className="menu container" aria-labelledby="menu-title">
          <div className="section-intro">
            <h2 id="menu-title">Good things <em>come in twos.</em></h2>
            <p>A fruity bite, a crisp sip, or a little of both.</p>
          </div>
          <div className="menu-grid">
            <article className="menu-card">
              <img src="/assets/fruit-bowl.jpg" alt="A bowl of mango, kiwi, strawberries and blueberries" width="886" height="887" loading="lazy" />
              <div className="card-copy">
                <div><h3>Fruit Bowl</h3><p>Mix your favourites, from mango and kiwi to apple, banana and watermelon.</p></div>
                <a className="text-link" href="#build">Build my bowl</a>
              </div>
            </article>
            <article className="menu-card">
              <img src="/assets/detox-water.jpg" alt="A glass of infused water with lime, cucumber and fresh mint" width="887" height="887" loading="lazy" />
              <div className="card-copy">
                <div><h3>Citrus Mint Detox Water</h3><p>Cool cucumber, tangy lime and fresh mint steeped in chilled water.</p></div>
                <button className="text-link" type="button" onClick={event => openPlan(event, 'water')}>Choose the water</button>
              </div>
            </article>
          </div>
          <section id="preparation" className="preparation-panel" aria-labelledby="preparation-title">
            <h2 id="preparation-title">How we prepare <em>your bowl.</em></h2>
            <dl className="preparation-details">
              <div>
                <dt>Freshly cut fruit</dt>
                <dd>We cut the fruit fresh and assemble your bowl with the varieties you choose.</dd>
              </div>
              <div>
                <dt>Hygienic handling</dt>
                <dd>We prepare each bowl hygienically and handle the cut fruit without bare-hand contact.</dd>
              </div>
            </dl>
          </section>
        </section>

        <section className="container delivery-coverage" aria-labelledby="delivery-title">
          <div>
            <h2 id="delivery-title">Where we deliver</h2>
            <p>Choose your area when you check out.</p>
          </div>
          <ul>{deliveryAreas.map(area => <li key={area}>{area}</li>)}</ul>
        </section>

        <BowlBuilder selection={selection} setSelection={setSelection} onContinue={event => openPlan(event, 'bowl')} />

        <Pricing onSelect={openPlan} />
      </main>

      <footer className="site-footer container">
        <Brand />
        <a className="text-link" href="#top">Back to top</a>
      </footer>
      <SubscriptionDialog key={dialogVersion} dialogRef={dialogRef} request={request} onClose={() => trigger.current?.focus()} />
    </>
  );
}
