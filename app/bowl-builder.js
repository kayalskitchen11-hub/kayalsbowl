'use client';

import { useRef, useState } from 'react';
import gsap from 'gsap';
import { useGSAP } from '@gsap/react';
import { fruits, plans, priceLabel } from './menu';

gsap.registerPlugin(useGSAP);

function FruitPiece({ fruit, origin }) {
  const piece = useRef(null);

  useGSAP(() => {
    if (!origin || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    const target = piece.current.getBoundingClientRect();
    const x = origin.x - (target.left + target.width / 2);
    const y = origin.y - (target.top + target.height / 2);
    gsap.timeline()
      .fromTo(piece.current,
        { x, y, scale: 0.48, rotation: fruit.rotation - 35 },
        { x: x * 0.5, y: y * 0.5 - 64, scale: 0.86, rotation: fruit.rotation + 15, duration: 0.23, ease: 'power1.out' })
      .to(piece.current,
        { x: 0, y: 0, scale: 1, rotation: fruit.rotation, duration: 0.36, ease: 'back.out(1.45)' });
  });

  return (
    <span className="bowl-slot" style={{ left: fruit.x, top: fruit.y }}>
      <span ref={piece} className="bowl-piece" style={{ transform: `rotate(${fruit.rotation}deg)` }}>
        {fruit.icon}
      </span>
    </span>
  );
}

export default function BowlBuilder({ selection, setSelection, onContinue }) {
  const [origins, setOrigins] = useState({});
  const selectedFruits = fruits.filter(fruit => selection.includes(fruit.id));

  function toggleFruit(fruit, event) {
    if (selection.includes(fruit.id)) {
      setSelection(current => current.filter(id => id !== fruit.id));
      return;
    }
    const rect = event.currentTarget.querySelector('.fruit-icon').getBoundingClientRect();
    setOrigins(current => ({
      ...current,
      [fruit.id]: { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 },
    }));
    setSelection(current => [...current, fruit.id]);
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
            <span className="bowl-shadow" />
            <span className="bowl-rim" />
            {selectedFruits.map(fruit => (
              <FruitPiece key={fruit.id} fruit={fruit} origin={origins[fruit.id]} />
            ))}
            <span className="bowl-front"><span>Kayal’s</span></span>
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
                <button key={fruit.id} type="button" className="fruit-option" aria-pressed={selected} onClick={event => toggleFruit(fruit, event)}>
                  <span className="fruit-icon" style={{ background: fruit.color }} aria-hidden="true">{fruit.icon}</span>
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
