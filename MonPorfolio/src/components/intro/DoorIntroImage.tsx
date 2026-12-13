import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { motion, useAnimationControls, useReducedMotion } from 'framer-motion';
import Hero from '../Hero';

type Phase = 'idle' | 'opening';

const PROMPT = 'Cliquez sur la porte pour entrer';

// Vidéo d'arrivée (la caméra s'approche lentement de la maison) et sa dernière image,
// sur laquelle elle s'arrête : c'est dans cette image que les battants sont découpés.
const VIDEO_SRC = '/intro/maison.mp4';
const VIDEO_POSTER = '/intro/maison-debut.webp';
const IMG_SRC = '/intro/maison.webp';
const IMG = { w: 1920, h: 1080 };
// Les deux battants de la porte sur cette dernière image (pixels).
const DOOR = { x: 830, y: 396, w: 262, h: 471 };
const SEAM_X = 966; // découpe entre les deux battants
const GLOW_X = 960.5; // ligne lumineuse de la porte, sur laquelle pulse la lueur
const DOOR_RADIUS = 14; // arrondi des coins hauts des battants

// Ouverture (ms) : les battants coulissent dans le mur, puis la caméra franchit le seuil.
const SLIDE_MS = 1000;
const ZOOM_DELAY_MS = 550;
const ZOOM_MS = 1600;
const ZOOM_EASE = 'cubic-bezier(0.6, 0, 0.15, 1)';

interface Props {
  /** Appelé quand la page principale doit être montée (sous l'intro). */
  onReveal: () => void;
  /** Appelé quand l'intro est totalement terminée. */
  onDone: () => void;
}

/**
 * Écran d'entrée : la maison de la technologie, de nuit (image plein écran).
 * La porte reste close tant qu'on ne clique pas ; au clic, ses battants coulissent
 * et la caméra entre dans la maison, où le site prend le relais.
 */
export default function DoorIntro({ onReveal, onDone }: Props) {
  const [phase, setPhase] = useState<Phase>('idle');
  const [hover, setHover] = useState(false);
  const [ready, setReady] = useState(false);
  const [arrived, setArrived] = useState(false); // la vidéo d'arrivée est terminée
  const videoRef = useRef<HTMLVideoElement>(null);
  const reduce = useReducedMotion();

  const leftLeaf = useAnimationControls();
  const rightLeaf = useAnimationControls();
  const root = useAnimationControls();
  const ui = useAnimationControls();
  const stageRef = useRef<HTMLDivElement>(null);
  const doorwayRef = useRef<HTMLDivElement>(null);
  const zoomAnim = useRef<Animation | null>(null);
  const [vw, setVw] = useState(() => document.documentElement.clientWidth);
  const [vh, setVh] = useState(() => window.innerHeight);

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

  useLayoutEffect(() => {
    const measure = () => {
      setVw(document.documentElement.clientWidth);
      setVh(window.innerHeight);
    };
    measure();
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, []);

  // L'image remplit l'écran (comme object-fit: cover), centrée sur la porte.
  const s = Math.max(vw / IMG.w, vh / IMG.h);
  const W = IMG.w * s;
  const H = IMG.h * s;
  const doorCx = (DOOR.x + DOOR.w / 2) * s;
  const doorCy = (DOOR.y + DOOR.h / 2) * s;
  const offX = Math.min(0, Math.max(vw - W, vw / 2 - doorCx));
  const offY = (vh - H) / 2;
  const k0 = (DOOR.w * s) / vw; // taille de la page miniature derrière la porte

  // Image chargée : la scène apparaît, puis l'invitation.
  useEffect(() => {
    const img = new Image();
    img.src = IMG_SRC;
    const show = () => setReady(true);
    if (img.complete) show();
    else img.onload = img.onerror = show;
  }, []);
  useEffect(() => {
    // L'invitation est visible dès le départ, pendant la vidéo d'arrivée.
    if (ready) ui.start({ opacity: 1, y: 0, transition: { duration: 0.7, delay: 0.5, ease: 'easeOut' } });
  }, [ready, ui]);

  // La vidéo d'arrivée joue une fois (sans son) ; si elle ne peut pas jouer,
  // on montre directement la maison, porte close.
  useEffect(() => {
    const v = videoRef.current;
    if (!v || reduce) {
      setArrived(true);
      return;
    }
    v.play().catch(() => setArrived(true));
  }, [reduce]);

  useEffect(() => {
    if (phase !== 'opening') return;
    const skip = (e: KeyboardEvent) => {
      if (['Escape', 'Enter', ' '].includes(e.key)) zoomAnim.current?.finish();
    };
    window.addEventListener('keydown', skip);
    return () => window.removeEventListener('keydown', skip);
  }, [phase]);

  const open = async () => {
    if (phase === 'opening') {
      zoomAnim.current?.finish();
      return;
    }
    setPhase('opening');
    setHover(false);
    setArrived(true);
    videoRef.current?.pause();

    if (reduce) {
      onReveal();
      await root.start({ opacity: 0, transition: { duration: 0.5 } });
      onDone();
      return;
    }

    ui.start({ opacity: 0, transition: { duration: 0.3 } });

    // 1 — les battants coulissent dans le mur
    const slide = { duration: SLIDE_MS / 1000, delay: 0.15, ease: [0.65, 0, 0.25, 1] as const };
    leftLeaf.start({ x: '-100%', transition: slide });
    rightLeaf.start({ x: '100%', transition: slide });

    // 2 — la caméra franchit le seuil : on grossit la scène autour du centre de la porte
    // jusqu'à ce que l'embrasure remplisse exactement la largeur de l'écran.
    const r = doorwayRef.current!.getBoundingClientRect();
    const vwNow = document.documentElement.clientWidth;
    const zoom = vwNow / r.width;
    const dx = vwNow / 2 - (r.left + r.width / 2);
    const dy = window.innerHeight / 2 - (r.top + r.height / 2);
    zoomAnim.current = stageRef.current!.animate(
      [
        { transform: 'translate3d(0, 0, 0) scale(1)' },
        { transform: `translate3d(${dx}px, ${dy}px, 0) scale(${zoom})` },
      ],
      { duration: ZOOM_MS, delay: ZOOM_DELAY_MS, easing: ZOOM_EASE, fill: 'forwards' }
    );
    await zoomAnim.current.finished.catch(() => undefined);

    // 3 — la vraie page prend le relais
    onReveal();
    await new Promise((res) => requestAnimationFrame(() => requestAnimationFrame(() => res(null))));
    await root.start({ opacity: 0, transition: { duration: 0.18, ease: 'linear' } });
    onDone();
  };

  const px = (v: number) => v * s;
  const leafBg = (fromX: number): CSSProperties => ({
    backgroundImage: `url(${IMG_SRC})`,
    backgroundSize: `${W}px ${H}px`,
    backgroundPosition: `${-px(fromX)}px ${-px(DOOR.y)}px`,
  });

  return (
    <motion.div
      animate={root}
      initial={{ opacity: 1 }}
      onClick={phase === 'opening' ? () => zoomAnim.current?.finish() : undefined}
      className="fixed inset-0 z-[100] touch-none overflow-hidden overscroll-none bg-[#0a1015] select-none"
    >
      <motion.div
        className="absolute inset-0"
        initial={{ opacity: 0, scale: 1.04 }}
        animate={ready ? { opacity: 1, scale: 1 } : undefined}
        transition={{ duration: 1.6, ease: [0.22, 1, 0.36, 1] }}
      >
        {/* La scène (image + porte) : c'est elle que la caméra traverse */}
        <div
          ref={stageRef}
          className="absolute"
          style={{ left: offX, top: offY, width: W, height: H, transformOrigin: `${doorCx}px ${doorCy}px` }}
        >
          <img src={IMG_SRC} alt="" draggable={false} className="absolute inset-0 h-full w-full" />

          {/* Brume qui glisse lentement sur la mer de nuages */}
          <motion.div
            className="pointer-events-none absolute"
            style={{
              left: 0,
              width: W,
              top: px(560),
              height: px(260),
              background: 'radial-gradient(ellipse at 20% 60%, rgba(140,200,215,0.16), transparent 55%), radial-gradient(ellipse at 85% 50%, rgba(140,200,215,0.13), transparent 50%)',
              filter: 'blur(14px)',
            }}
            animate={{ x: [0, px(40), 0], opacity: [0.7, 1, 0.7] }}
            transition={{ duration: 16, repeat: Infinity, ease: 'easeInOut' }}
          />

          {/* Embrasure : le vrai site en miniature, caché derrière les battants */}
          <div
            ref={doorwayRef}
            className="absolute overflow-hidden bg-zinc-950"
            style={{
              left: px(DOOR.x),
              top: px(DOOR.y),
              width: px(DOOR.w),
              height: px(DOOR.h),
              borderRadius: `${px(DOOR_RADIUS)}px ${px(DOOR_RADIUS)}px 0 0`,
            }}
          >
            <div
              className="hero-freeze pointer-events-none absolute left-1/2 top-1/2 overflow-hidden"
              style={{
                width: vw,
                height: vh,
                transform: `translate(-50%, -50%) scale(${k0})`,
                transformOrigin: 'center',
                visibility: phase === 'opening' ? 'visible' : 'hidden',
              }}
            >
              <Hero preview />
            </div>

            {/* Battants découpés dans l'image : invisibles au repos, ils coulissent au clic */}
            <motion.div
              animate={leftLeaf}
              initial={{ x: 0 }}
              className="absolute inset-y-0 left-0"
              style={{ width: px(SEAM_X - DOOR.x), ...leafBg(DOOR.x) }}
            />
            <motion.div
              animate={rightLeaf}
              initial={{ x: 0 }}
              className="absolute inset-y-0"
              style={{ left: px(SEAM_X - DOOR.x), width: px(DOOR.x + DOOR.w - SEAM_X), ...leafBg(SEAM_X) }}
            />

            {/* Fente lumineuse : elle respire, et s'intensifie au survol */}
            <motion.div
              className="pointer-events-none absolute inset-y-[3%] rounded-full bg-cyan-100"
              style={{ left: px(GLOW_X - DOOR.x) - 1, width: 2 }}
              animate={{
                opacity: phase === 'opening' || !arrived ? 0 : hover ? 1 : [0.15, 0.55, 0.15],
                boxShadow: hover ? '0 0 18px 5px rgba(103,232,249,0.95)' : '0 0 10px 2px rgba(103,232,249,0.6)',
              }}
              transition={phase === 'idle' && !hover ? { duration: 3, repeat: Infinity, ease: 'easeInOut' } : { duration: 0.35 }}
            />
          </div>

          {/* Halo de l'encadrement au survol */}
          <div
            className="pointer-events-none absolute transition-opacity duration-500"
            style={{
              left: px(DOOR.x - 14),
              top: px(DOOR.y - 14),
              width: px(DOOR.w + 28),
              height: px(DOOR.h + 14),
              borderRadius: `${px(26)}px ${px(26)}px 0 0`,
              boxShadow: '0 0 30px 6px rgba(103,232,249,0.45), inset 0 0 24px rgba(103,232,249,0.35)',
              opacity: hover && arrived && phase === 'idle' ? 1 : 0,
            }}
          />

          {/* Arrivée : la vidéo recouvre la scène, puis s'efface sur sa dernière image (identique) */}
          {!arrived && (
            <video
              ref={videoRef}
              src={VIDEO_SRC}
              poster={VIDEO_POSTER}
              muted
              playsInline
              preload="auto"
              onEnded={() => setArrived(true)}
              className="pointer-events-none absolute inset-0 h-full w-full"
            />
          )}

          {/* Zone cliquable : exactement la porte */}
          <button
            type="button"
            aria-label="Ouvrir la porte et entrer sur le site"
            onClick={open}
            onMouseEnter={() => phase === 'idle' && setHover(true)}
            onMouseLeave={() => setHover(false)}
            onFocus={() => phase === 'idle' && setHover(true)}
            onBlur={() => setHover(false)}
            className="absolute cursor-pointer outline-none focus-visible:ring-4 focus-visible:ring-cyan-300"
            style={{
              left: px(DOOR.x),
              top: px(DOOR.y),
              width: px(DOOR.w),
              height: px(DOOR.h),
              borderRadius: `${px(DOOR_RADIUS)}px ${px(DOOR_RADIUS)}px 0 0`,
            }}
          />
        </div>
      </motion.div>

      {/* Invitation */}
      <motion.div
        animate={ui}
        initial={{ opacity: 0, y: 10 }}
        className="pointer-events-none absolute bottom-[4vh] left-0 right-0 z-20 px-6 text-center"
      >
        <p
          className="inline-block rounded-full border border-white/40 bg-slate-900/35 px-6 py-2.5 text-xs font-light uppercase tracking-[0.3em] text-white backdrop-blur-md sm:text-sm"
          style={{ boxShadow: '0 8px 24px rgba(10,20,40,0.35), 0 0 0 1px rgba(103,232,249,0.25)' }}
        >
          {PROMPT}
        </p>
      </motion.div>
    </motion.div>
  );
}
