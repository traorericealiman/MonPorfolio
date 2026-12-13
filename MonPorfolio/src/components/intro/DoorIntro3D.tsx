import { useCallback, useEffect, useState } from 'react';
import { motion, useAnimationControls } from 'framer-motion';
import DoorScene from './DoorScene';

interface Props {
  onReveal: () => void;
  onDone: () => void;
  lite: boolean;
}

/**
 * Écran d'entrée en 3D : la maison de la technologie, la nuit.
 * La porte ne s'ouvre qu'au clic ; la caméra entre alors dans la lumière et le site prend le relais.
 */
export default function DoorIntro3D({ onReveal, onDone, lite }: Props) {
  const [opening, setOpening] = useState(false);
  const [ready, setReady] = useState(false);
  const root = useAnimationControls();

  useEffect(() => {
    const prev = document.body.style.overflow;
    const prevHtml = document.documentElement.style.overflow;
    document.body.style.overflow = 'hidden';
    document.documentElement.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
      document.documentElement.style.overflow = prevHtml;
    };
  }, []);

  const open = useCallback(() => setOpening(true), []);
  const markReady = useCallback(() => setReady(true), []);
  const entered = useCallback(async () => {
    onReveal();
    await root.start({ opacity: 0, transition: { duration: 1.2, ease: [0.45, 0, 0.25, 1] } });
    onDone();
  }, [onReveal, onDone, root]);

  return (
    <motion.div
      animate={root}
      initial={{ opacity: 1 }}
      className="fixed inset-0 z-[100] touch-none overflow-hidden overscroll-none bg-[#04070b] select-none"
    >
      <motion.div
        className="absolute inset-0"
        initial={{ opacity: 0 }}
        animate={{ opacity: ready ? 1 : 0 }}
        transition={{ duration: 1.4, ease: 'easeOut' }}
      >
        <DoorScene opening={opening} lite={lite} onDoorClick={open} onEntered={entered} onReady={markReady} />
      </motion.div>

      {/* Accès clavier : Entrée ou Espace ouvre la porte */}
      <button
        type="button"
        onClick={open}
        aria-label="Ouvrir la porte et entrer sur le site"
        className="sr-only focus:not-sr-only focus:absolute focus:left-1/2 focus:top-6 focus:-translate-x-1/2 focus:rounded-full focus:bg-cyan-300 focus:px-4 focus:py-2 focus:text-sm focus:text-slate-950"
      >
        Ouvrir la porte
      </button>

      {/* Invitation, visible dès le départ */}
      <motion.div
        className="pointer-events-none absolute bottom-[5vh] left-0 right-0 z-20 px-6 text-center"
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: opening ? 0 : 1, y: 0 }}
        transition={{ duration: opening ? 0.3 : 0.8, delay: opening ? 0 : 0.6, ease: 'easeOut' }}
      >
        <p
          className="inline-block whitespace-nowrap rounded-full border border-cyan-200/30 bg-slate-950/50 px-5 py-2.5 text-[11px] font-light uppercase tracking-[0.18em] sm:px-6 sm:tracking-[0.3em] text-white backdrop-blur-md sm:text-sm"
          style={{ boxShadow: '0 8px 24px rgba(0,0,0,0.4), 0 0 18px rgba(94,231,255,0.18)' }}
        >
          Cliquez sur la porte pour entrer
        </p>
      </motion.div>
    </motion.div>
  );
}
