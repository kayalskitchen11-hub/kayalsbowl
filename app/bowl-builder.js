'use client';

import { fruits, plans, priceLabel } from './menu';

export default function BowlBuilder({ selection, setSelection, onContinue }) {
  const selectedFruits = fruits.filter(fruit => selection.includes(fruit.id));

  function toggleFruit(fruitId) {
    setSelection(current => current.includes(fruitId)
      ? current.filter(id => id !== fruitId)
      : [...current, fruitId]);
  }

  return (
    <section id="build" className="builder container" aria-labelledby="builder-title">
      <div className="section-intro">
        <h2 id="builder-title">Build <em>your bowl.</em></h2>
        <p>Tap a fruit to add it. Tap it again to take it out.</p>
      </div>
      <div className="builder-panel">
        <div className="bowl-display">
          <div className="bowl-display-heading"><span>Your fruit bowl</span><strong>{priceLabel(plans.bowl.price)}</strong></div>
          <div className="bowl-stage" aria-hidden="true">
            <img className="bowl-photo" src="/assets/builder/bowl.webp" alt="" loading="lazy" />
            {selectedFruits.map(fruit => (
              <img key={fruit.id} className={`bowl-fruit bowl-fruit-${fruit.id}`} src={`/assets/builder/${fruit.id}.webp`} alt="" />
            ))}
          </div>
          <div className="bowl-status" aria-live="polite">
            <strong>{selectedFruits.length} of {fruits.length} fruits selected</strong>
            <p>{selectedFruits.length ? selectedFruits.map(fruit => fruit.name).join(', ') : 'Pick a fruit to start your mix.'}</p>
          </div>
        </div>
        <div className="fruit-controls">
          <h3>Choose your fruit</h3>
          <div className="fruit-options" role="group" aria-label="Fruit options">
            {fruits.map(fruit => {
              const selected = selection.includes(fruit.id);
              return (
                <button key={fruit.id} type="button" className="fruit-option" aria-pressed={selected} onClick={() => toggleFruit(fruit.id)}>
                  <span className="fruit-thumbnail" style={{ background: fruit.color }}>
                    <img src={`/assets/builder/${fruit.id}.webp`} alt="" loading="lazy" />
                  </span>
                  <span>{fruit.name}</span>
                  <span className="fruit-toggle" aria-hidden="true">{selected ? '✓' : '+'}</span>
                </button>
              );
            })}
          </div>
          <div className="builder-actions">
            <button type="button" className="button button-primary" onClick={onContinue} disabled={!selection.length}>Continue with my bowl</button>
            <button type="button" className="text-link" disabled={!selection.length} onClick={() => setSelection([])}>Clear bowl</button>
          </div>
        </div>
      </div>
    </section>
  );
}
