'use client';

import { useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import BowlBuilder from './bowl-builder';
import SubscriptionDialog from './subscription-dialog';
import { fruits, plans, priceLabel, regularDuoPrice, storageKey } from './menu';

const savings = priceLabel(regularDuoPrice - plans.duo.price);
const emptyRequest = { product: 'duo', frequency: 'weekly', fruits: [] };

function Brand() {
  return (
    <a className="brand" href="#top" aria-label="Kayal’s Kitchen home">
      <span className="brand-mark" aria-hidden="true" />
      <span>Kayal’s <i>Kitchen</i></span>
    </a>
  );
}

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

  function openPlan(event, product) {
    trigger.current = event.currentTarget;
    const saved = getSavedPlan();
    const savedProduct = Object.hasOwn(plans, saved?.product) ? saved.product : 'duo';

    flushSync(() => {
      setRequest({
        product: product || savedProduct,
        frequency: saved?.frequency === 'fortnightly' ? 'fortnightly' : 'weekly',
        fruits: selection,
        name: saved?.name,
        email: saved?.email,
        phone: saved?.phone,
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

        <BowlBuilder selection={selection} setSelection={setSelection} onContinue={event => openPlan(event, 'bowl')} />

        <section id="subscriptions" className="pricing container" aria-labelledby="pricing-title">
          <div className="section-intro">
            <h2 id="pricing-title">Make it <em>a habit.</em></h2>
            <p>Choose weekly or fortnightly delivery. Preview prices are per delivery.</p>
          </div>
          <div className="offer-banner">
            <div>
              <p className="eyebrow"><span aria-hidden="true" /> Combo offer</p>
              <h3>Save {savings} with the Fresh Duo.</h3>
              <p>A fruit bowl and citrus mint water for {priceLabel(plans.duo.price)} together.</p>
            </div>
            <button className="button button-cream" type="button" onClick={event => openPlan(event, 'duo')}>Choose the Fresh Duo</button>
          </div>
          <div className="price-grid">
            {Object.entries(plans).map(([id, plan]) => (
              <article key={id} className={`price-card${id === 'duo' ? ' price-card-offer' : ''}`}>
                <h3>{plan.name}</h3>
                <p>{plan.description}</p>
                <div className="price-line">
                  {id === 'duo' && <del aria-label={`Separate price ${priceLabel(regularDuoPrice)}`}>{priceLabel(regularDuoPrice)}</del>}
                  <strong>{priceLabel(plan.price)}</strong><span>/ delivery</span>
                </div>
                <button className={`button ${id === 'duo' ? 'button-primary' : 'button-outline'}`} type="button" onClick={event => openPlan(event, id)}>Choose {id === 'duo' ? 'the Duo' : id === 'bowl' ? 'the bowl' : 'the water'}</button>
              </article>
            ))}
          </div>
        </section>
      </main>

      <footer className="site-footer container">
        <Brand />
        <a className="text-link" href="#top">Back to top</a>
      </footer>
      <SubscriptionDialog key={dialogVersion} dialogRef={dialogRef} request={request} onClose={() => trigger.current?.focus()} />
    </>
  );
}
