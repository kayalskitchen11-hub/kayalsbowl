'use client';

import { useState } from 'react';
import FruitDrop from './fruit-drop';
import SpringCheck from './react-bits/SpringCheck';
import { fruits, plans, priceLabel } from './menu';

export default function BowlBuilder({ selection, setSelection, onContinue }) {
  const [additions, setAdditions] = useState([]);
  const selectedFruits = fruits.filter(fruit => selection.includes(fruit.id));

  function toggleFruit(fruitId, checked) {
    if (!checked) {
      setAdditions(current => current.filter(id => id !== fruitId));
      setSelection(current => current.filter(id => id !== fruitId));
    } else {
      setAdditions(current => [...current, fruitId]);
      setSelection(current => [...current, fruitId]);
    }
  }

  function clearBowl() {
    setAdditions([]);
    setSelection([]);
  }

  return (
    <section id="build" className="builder container" aria-labelledby="builder-title">
      <div className="section-intro">
        <h2 id="builder-title">Build <em>your bowl.</em></h2>
        <p>Tap a fruit to add it. Tap it again to take it out.</p>
      </div>
      <div className="builder-panel">
        <div className="bowl-display">
          <div className="bowl-display-heading"><span>Your fruit bowl</span><strong>{priceLabel(plans.bowl.price)} + GST per delivery</strong></div>
          <div className="bowl-stage" data-dense={selectedFruits.length > 5} aria-hidden="true">
            <img className="bowl-photo" src="/assets/builder/bowl.webp" alt="" loading="lazy" />
            {selectedFruits.map(fruit => (
              <FruitDrop key={fruit.id} id={fruit.id} animate={additions.includes(fruit.id)} />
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
                <SpringCheck
                  key={fruit.id}
                  className="fruit-option"
                  checked={selected}
                  onChange={checked => toggleFruit(fruit.id, checked)}
                  ariaLabel={fruit.name}
                  boxSize={20}
                  boxRadius={6}
                  color="#203d2b"
                  fillColor="#53672f"
                  checkColor="#fffdf4"
                  strike="none"
                  doneOpacity={1}
                  label={(
                    <span className="fruit-option-label">
                      <span className="fruit-thumbnail" style={{ background: fruit.color }}>
                        <img src={`/assets/builder/${fruit.id}.webp`} alt="" loading="lazy" />
                      </span>
                      <span>{fruit.name}</span>
                    </span>
                  )}
                />
              );
            })}
          </div>
          <div className="builder-actions">
            <button type="button" className="button button-primary" onClick={onContinue} disabled={!selection.length}>Continue with my bowl</button>
            <button type="button" className="text-link" disabled={!selection.length} onClick={clearBowl}>Clear bowl</button>
          </div>
        </div>
      </div>
    </section>
  );
}
