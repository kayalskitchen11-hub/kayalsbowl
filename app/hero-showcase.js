'use client';

import { useRef, useState } from 'react';
import gsap from 'gsap';
import { useGSAP } from '@gsap/react';

gsap.registerPlugin(useGSAP);

export default function HeroShowcase() {
  const stage = useRef(null);
  const controls = useRef(null);
  const paused = useRef(false);
  const [isPaused, setIsPaused] = useState(false);

  useGSAP(() => {
    const preferences = gsap.matchMedia();

    preferences.add('(prefers-reduced-motion: no-preference)', () => {
      const select = gsap.utils.selector(stage);
      const drift = gsap.timeline({ paused: true, repeat: -1, yoyo: true, defaults: { ease: 'sine.inOut' } })
        .to(select('.hero-floating-bowl'), { yPercent: -7, rotation: -2, duration: 2.35 }, 0)
        .to(select('.hero-air-fruit'), { yPercent: -20, rotation: 10, duration: 2.05, stagger: .3 }, 0)
        .to(select('.hero-bowl-shadow'), { scaleX: .82, opacity: .6, duration: 2.35 }, 0);
      const water = select('.hero-water');
      const stream = select('.hero-pour');
      const bubbles = select('.hero-bubble');

      gsap.set(water, { y: 0, yPercent: 101 });
      const fill = gsap.timeline({ paused: true })
        .fromTo(stream, { opacity: 0, scaleY: 0 }, { opacity: .85, scaleY: 1, duration: .22 }, 0)
        .fromTo(water, { yPercent: 101 }, { yPercent: 25, duration: 2.1, ease: 'power2.inOut' }, .16)
        .fromTo(select('.hero-waterline'), { rotation: -3 }, { rotation: 0, duration: .44, ease: 'sine.inOut', repeat: 4, yoyo: true }, .18)
        .fromTo(bubbles, { yPercent: 110, opacity: 0 }, { yPercent: -300, opacity: .85, duration: 1.32, ease: 'sine.out', stagger: .11 }, .55)
        .to(stream, { opacity: 0, duration: .2 }, 2.12)
        .to(bubbles, { opacity: 0, duration: .28, stagger: .034 }, 2.1);

      let visible = false;
      let hasFilled = false;
      function syncMotion() {
        const active = visible && !paused.current && !document.hidden;
        drift.paused(!active);
        if (active && !hasFilled) {
          hasFilled = true;
          fill.restart();
        } else if (hasFilled) {
          fill.paused(!active);
        }
      }

      const observer = new IntersectionObserver(([entry]) => {
        visible = entry.isIntersecting;
        syncMotion();
      }, { threshold: .2 });
      observer.observe(stage.current);
      document.addEventListener('visibilitychange', syncMotion);
      controls.current = {
        sync: syncMotion,
        refill() {
          hasFilled = true;
          syncMotion();
          fill.restart();
        },
      };

      return () => {
        observer.disconnect();
        document.removeEventListener('visibilitychange', syncMotion);
        controls.current = null;
      };
    });

    return () => preferences.revert();
  }, { scope: stage });

  function toggleMotion() {
    paused.current = !paused.current;
    setIsPaused(paused.current);
    controls.current?.sync();
  }

  function refillBottle() {
    paused.current = false;
    setIsPaused(false);
    controls.current?.refill();
  }

  const motionLabel = isPaused ? 'Resume hero animation' : 'Pause hero animation';
  return (
    <figure className="hero-showcase" ref={stage}>
      <figcaption><span aria-hidden="true">✦</span> The Fresh Duo</figcaption>
      <div className="hero-products" aria-hidden="true">
        <span className="hero-bowl-shadow" />
        <span className="hero-bottle-shadow" />
        <img className="hero-air-fruit hero-air-fruit-strawberry" src="/assets/builder/strawberry.webp" width="355" height="360" alt="" />
        <img className="hero-air-fruit hero-air-fruit-kiwi" src="/assets/builder/kiwi.webp" width="360" height="353" alt="" />
        <div className="hero-bottle">
          <span className="hero-pour" />
          <div className="hero-liquid-window">
            <div className="hero-water">
              <span className="hero-waterline" />
              <span className="hero-bubble" />
              <span className="hero-bubble" />
              <span className="hero-bubble" />
              <span className="hero-bubble" />
            </div>
          </div>
          <img src="/assets/hero/glass-bottle.webp" width="336" height="900" alt="" />
        </div>
        <img className="hero-floating-bowl" src="/assets/hero/floating-bowl.webp" width="1000" height="512" fetchPriority="high" alt="" />
      </div>
      <button className="hero-refill" type="button" onClick={refillBottle}>Refill bottle</button>
      <button className="hero-motion-toggle" type="button" onClick={toggleMotion} aria-label={motionLabel} title={motionLabel}>
        <span aria-hidden="true">{isPaused ? '▶' : 'Ⅱ'}</span>
      </button>
    </figure>
  );
}
