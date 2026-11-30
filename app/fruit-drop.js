'use client';

import { useRef, useState } from 'react';
import gsap from 'gsap';
import { useGSAP } from '@gsap/react';

gsap.registerPlugin(useGSAP);

// The cut lines follow the overlaps in each overhead fruit photo.
const fruitPieces = {
  mango: [
    '0 0, 57% 0, 50% 23%, 26% 49%, 33% 63%, 24% 79%, 0 83%',
    '57% 0, 100% 0, 100% 45%, 71% 52%, 62% 33%, 50% 23%',
    '0 83%, 24% 79%, 33% 63%, 26% 49%, 50% 23%, 62% 33%, 71% 52%, 100% 45%, 100% 100%, 0 100%',
  ],
  strawberry: [
    '0 0, 66% 0, 59% 27%, 49% 48%, 42% 64%, 28% 50%, 0 46%',
    '66% 0, 100% 0, 100% 70%, 71% 78%, 47% 84%, 42% 64%, 49% 48%, 59% 27%',
    '0 46%, 28% 50%, 42% 64%, 47% 84%, 71% 78%, 100% 70%, 100% 100%, 0 100%',
  ],
  kiwi: [
    '0 0, 59% 0, 56% 13%, 46% 26%, 41% 39%, 50% 47%, 37% 55%, 25% 63%, 0 59%',
    '59% 0, 100% 0, 100% 49%, 82% 45%, 66% 44%, 50% 47%, 41% 39%, 46% 26%, 56% 13%',
    '0 59%, 25% 63%, 37% 55%, 50% 47%, 66% 44%, 82% 45%, 100% 49%, 100% 100%, 0 100%',
  ],
  pineapple: [
    '0 0, 54% 0, 53% 21%, 49% 34%, 33% 40%, 25% 54%, 0 53%',
    '54% 0, 100% 0, 100% 69%, 79% 76%, 69% 63%, 67% 46%, 56% 38%, 49% 34%, 53% 21%',
    '0 53%, 25% 54%, 33% 40%, 49% 34%, 56% 38%, 67% 46%, 69% 63%, 79% 76%, 100% 69%, 100% 100%, 0 100%',
  ],
  blueberry: [
    '0 0, 44% 0, 44% 27%, 52% 30%, 34% 42%, 25% 61%, 28% 72%, 40% 71%, 37% 100%, 0 100%',
    '44% 0, 100% 0, 100% 56%, 81% 59%, 73% 42%, 68% 32%, 52% 30%, 44% 27%',
    '52% 30%, 68% 32%, 73% 42%, 81% 59%, 100% 56%, 100% 100%, 37% 100%, 40% 71%, 28% 72%, 25% 61%, 34% 42%',
  ],
  apple: [
    '0 0, 100% 0, 100% 26%, 76% 29%, 56% 39%, 36% 48%, 21% 62%, 13% 83%, 0 87%',
    '100% 26%, 100% 53%, 72% 60%, 48% 68%, 29% 77%, 13% 83%, 21% 62%, 36% 48%, 56% 39%, 76% 29%',
    '0 87%, 13% 83%, 29% 77%, 48% 68%, 72% 60%, 100% 53%, 100% 100%, 0 100%',
  ],
  banana: [
    '0 0, 100% 0, 100% 28%, 72% 29%, 61% 37%, 53% 51%, 51% 56%, 39% 54%, 25% 61%, 19% 77%, 0 77%',
    '100% 28%, 100% 81%, 68% 80%, 65% 70%, 58% 61%, 51% 56%, 53% 51%, 61% 37%, 72% 29%',
    '0 77%, 19% 77%, 25% 61%, 39% 54%, 51% 56%, 58% 61%, 65% 70%, 68% 80%, 100% 81%, 100% 100%, 0 100%',
  ],
  grapes: [
    '0 0, 100% 0, 100% 45%, 78% 48%, 62% 46%, 52% 36%, 39% 29%, 27% 34%, 19% 24%, 0 25%',
    '0 25%, 19% 24%, 27% 34%, 39% 29%, 52% 36%, 62% 46%, 78% 48%, 100% 45%, 100% 73%, 74% 78%, 61% 69%, 49% 69%, 39% 64%, 28% 57%, 17% 59%, 0 67%',
    '0 67%, 17% 59%, 28% 57%, 39% 64%, 49% 69%, 61% 69%, 74% 78%, 100% 73%, 100% 100%, 0 100%',
  ],
  watermelon: [
    '0 0, 68% 0, 64% 24%, 57% 41%, 49% 48%, 47% 60%, 28% 55%, 0 48%',
    '68% 0, 100% 0, 100% 73%, 84% 69%, 70% 60%, 49% 48%, 57% 41%, 64% 24%',
    '0 48%, 28% 55%, 47% 60%, 49% 48%, 70% 60%, 84% 69%, 100% 73%, 100% 100%, 0 100%',
  ],
};

const confettiColors = ['#ed7045', '#edb534', '#87a83d', '#d64f69', '#8272b2'];
const confettiCount = 16;

export default function FruitDrop({ id, animate }) {
  const scope = useRef(null);
  const [dropping, setDropping] = useState(animate);
  const photo = `/assets/builder/${id}.webp`;

  useGSAP(() => {
    if (!animate) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setDropping(false);
      return;
    }

    const spread = scope.current.clientWidth;
    const pieces = scope.current.querySelectorAll('.bowl-drop-piece');
    const confetti = scope.current.querySelectorAll('.bowl-confetti-piece');

    const timeline = gsap.timeline({ onComplete: () => setDropping(false) });
    timeline
      .fromTo(pieces, {
        opacity: 0,
        x: index => spread * [-0.23, 0.12, 0][index],
        y: index => -spread * [0.63, 0.58, 0.49][index],
        rotation: index => [-39, 35, -22][index],
        scale: 0.82,
      }, {
        opacity: 1,
        duration: 0.13,
        stagger: 0.1,
      }, 0)
      .to(pieces, {
        x: 0,
        y: 0,
        rotation: 0,
        scale: 1,
        duration: 0.45,
        stagger: 0.1,
        ease: 'back.out(1.15)',
      }, 0)
      .fromTo(confetti, { opacity: 0, scale: 0.5 }, {
        opacity: 1,
        scale: 1,
        duration: 0.08,
      }, 0.3)
      .to(confetti, {
        x: index => Math.cos(index * 2.39996) * spread * (0.17 + (index % 4) * 0.047),
        y: index => Math.sin(index * 2.39996) * spread * (0.15 + (index % 5) * 0.037),
        rotation: index => (index % 2 ? -1 : 1) * (85 + index * 13),
        duration: 0.46,
        ease: 'power2.out',
      }, 0.3)
      .to(confetti, { opacity: 0, duration: 0.19 }, 0.58);
  }, { scope });

  return (
    <div ref={scope} className={`bowl-addition bowl-fruit-${id}`}>
      <div className="bowl-fruit" data-dropping={dropping}>
        <img className="bowl-fruit-photo" src={photo} alt="" />
        {dropping && fruitPieces[id].map(mask => (
          <img key={mask} className="bowl-drop-piece" src={photo} alt="" style={{ clipPath: `polygon(${mask})` }} />
        ))}
      </div>
      {dropping && (
        <div className="bowl-confetti" data-burst={id}>
          {Array.from({ length: confettiCount }, (_, index) => (
            <span key={index} className="bowl-confetti-piece" style={{ backgroundColor: confettiColors[index % confettiColors.length] }} />
          ))}
        </div>
      )}
    </div>
  );
}
