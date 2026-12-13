import { lazy, Suspense, useState } from 'react';
import DoorIntroImage from './intro/DoorIntroImage';

// La scène 3D (Three.js) n'est chargée que pour l'écran d'entrée.
const DoorIntro3D = lazy(() => import('./intro/DoorIntro3D'));

interface Props {
  /** Appelé quand la page principale doit apparaître (sous l'intro). */
  onReveal: () => void;
  /** Appelé quand l'intro est totalement terminée. */
  onDone: () => void;
}

function supportsWebGL() {
  try {
    const c = document.createElement('canvas');
    return !!(c.getContext('webgl2') || c.getContext('webgl'));
  } catch {
    return false;
  }
}

function isLite() {
  const coarse = window.matchMedia?.('(pointer: coarse)').matches;
  const cores = navigator.hardwareConcurrency ?? 8;
  return coarse || window.innerWidth < 768 || cores <= 4;
}

/**
 * Écran d'entrée : la maison en 3D quand le navigateur le permet,
 * sinon (pas de WebGL, ou animations réduites demandées) la version image.
 */
export default function DoorIntro(props: Props) {
  const [mode] = useState<{ three: boolean; lite: boolean }>(() => {
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    return { three: !reduce && supportsWebGL(), lite: isLite() };
  });

  if (!mode.three) return <DoorIntroImage {...props} />;
  return (
    <Suspense fallback={<div className="fixed inset-0 z-[100] bg-[#04070b]" />}>
      <DoorIntro3D {...props} lite={mode.lite} />
    </Suspense>
  );
}
