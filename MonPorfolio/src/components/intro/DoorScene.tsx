import { useEffect, useMemo, useRef } from 'react';
import { Canvas, useFrame, type ThreeEvent } from '@react-three/fiber';
import { Environment, Lightformer, MeshReflectorMaterial, RoundedBox, Sparkles } from '@react-three/drei';
import { Bloom, EffectComposer, Noise, Vignette } from '@react-three/postprocessing';
import { BlendFunction } from 'postprocessing';
import * as THREE from 'three';

/**
 * La maison de la technologie, en vraie 3D.
 * Unités en mètres : le sol est à y = 0, la façade avant à z = 2.5, la porte centrée en x = 0.
 */

interface SceneProps {
  /** La porte a été cliquée : les battants s'ouvrent et la caméra entre. */
  opening: boolean;
  /** Version allégée (mobiles, petites machines). */
  lite: boolean;
  onDoorClick: () => void;
  /** La caméra est dans la lumière de l'entrée : le site peut prendre le relais. */
  onEntered: () => void;
  /** Première image rendue. */
  onReady: () => void;
}

const FOV = 38;
const FRONT_Z = 2.5;
const DOOR_W = 1.9; // largeur de l'ouverture
const DOOR_H = 2.75; // hauteur de l'ouverture
const PILLAR_W = 1.0;
const PORTAL_D = 0.55;
const LEAF_Z = FRONT_Z + 0.22;
const CYAN = new THREE.Color('#5ee7ff');

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const lerp = THREE.MathUtils.lerp;
const easeOutCubic = (t: number) => 1 - Math.pow(1 - t, 3);
const easeInOutCubic = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
/** Courbe très douce (départ et arrivée sans à-coup, vitesse et accélération nulles aux bords). */
const smoother = (t: number) => t * t * t * (t * (6 * t - 15) + 10);

export default function DoorScene(props: SceneProps) {
  const { lite } = props;
  return (
    <Canvas
      dpr={lite ? [1, 1.5] : [1, 2]}
      shadows={!lite}
      gl={{ antialias: false, powerPreference: 'high-performance' }}
      camera={{ fov: FOV, near: 0.05, far: 120, position: [0, 3.4, 30] }}
      onCreated={({ gl }) => {
        gl.toneMapping = THREE.ACESFilmicToneMapping;
        gl.toneMappingExposure = 1.3;
      }}
    >
      <Sky />
      <fogExp2 attach="fog" args={['#071019', lite ? 0.026 : 0.03]} />
      <World {...props} />
      <EffectComposer multisampling={lite ? 0 : 4} enableNormalPass={false}>
        <Bloom mipmapBlur intensity={0.75} luminanceThreshold={0.95} luminanceSmoothing={0.15} radius={0.7} />
        <Noise opacity={0.035} blendFunction={BlendFunction.OVERLAY} />
        <Vignette eskil={false} offset={0.22} darkness={0.85} />
      </EffectComposer>
    </Canvas>
  );
}

/* ------------------------------------------------------------------ */
/*  Matériaux lumineux (circuits) : ils respirent, chacun à son rythme  */
/* ------------------------------------------------------------------ */

function makeGlow(k: number) {
  return new THREE.MeshBasicMaterial({ color: CYAN.clone().multiplyScalar(k), toneMapped: false });
}

function useGlowMaterials() {
  const mats = useMemo(
    () => ({
      a: makeGlow(1.2),
      b: makeGlow(1.2),
      c: makeGlow(1.2),
      dim: makeGlow(0.55),
      door: makeGlow(1.6),
      frame: makeGlow(1.2),
      floor: makeGlow(0.9),
      red: new THREE.MeshBasicMaterial({ color: new THREE.Color('#ff3b3b').multiplyScalar(3), toneMapped: false }),
    }),
    []
  );
  useEffect(() => () => Object.values(mats).forEach((m) => m.dispose()), [mats]);
  return mats;
}

/* ----------------------------- Géométrie ----------------------------- */

type P = [number, number];

/** Un trait lumineux entre deux points (dans le plan XY local). */
function Strip({ from, to, z = 0, w = 0.017, mat }: { from: P; to: P; z?: number; w?: number; mat: THREE.Material }) {
  const dx = to[0] - from[0];
  const dy = to[1] - from[1];
  const len = Math.hypot(dx, dy);
  return (
    <mesh position={[(from[0] + to[0]) / 2, (from[1] + to[1]) / 2, z]} rotation={[0, 0, Math.atan2(dy, dx)]} material={mat}>
      <boxGeometry args={[len + w, w, w]} />
    </mesh>
  );
}

/** Une piste de circuit : une ligne brisée terminée par un nœud. */
function Circuit({ pts, z, mat, node = true }: { pts: P[]; z: number; mat: THREE.Material; node?: boolean }) {
  const end = pts[pts.length - 1];
  return (
    <group>
      {pts.slice(1).map((p, i) => (
        <Strip key={i} from={pts[i]} to={p} z={z} mat={mat} />
      ))}
      {node && (
        <>
          <mesh position={[end[0], end[1], z + 0.005]} material={mat}>
            <ringGeometry args={[0.032, 0.046, 24]} />
          </mesh>
          <mesh position={[end[0], end[1], z + 0.005]} material={mat}>
            <circleGeometry args={[0.012, 12]} />
          </mesh>
        </>
      )}
    </group>
  );
}

// Circuits de la façade, côté droit (le côté gauche est leur reflet).
const FACADE_CIRCUITS: { pts: P[]; m: 'a' | 'b' | 'c' }[] = [
  { pts: [[1.98, 2.62], [2.55, 2.62], [2.85, 2.92], [3.75, 2.92]], m: 'a' },
  { pts: [[1.98, 2.32], [3.15, 2.32], [3.45, 2.62], [3.95, 2.62]], m: 'b' },
  { pts: [[1.98, 1.72], [2.45, 1.72], [2.75, 1.42], [3.85, 1.42]], m: 'a' },
  { pts: [[1.98, 1.42], [2.25, 1.42], [2.55, 1.12], [3.3, 1.12]], m: 'b' },
  { pts: [[1.98, 0.82], [2.9, 0.82], [3.15, 0.57], [3.95, 0.57]], m: 'c' },
  { pts: [[2.2, 2.82], [2.2, 3.5]], m: 'b' },
];
const fit = (pts: P[]): P[] => pts.map(([x, y]) => [1.98 + (x - 1.98) * 0.68, y]);
const mirror = (pts: P[]): P[] => pts.map(([x, y]) => [-x, y]);

// Pistes lumineuses au sol, devant la porte (x, z dans le monde).
const FLOOR_LINES: P[][] = [
  [[1.15, 3.15], [1.15, 5.2], [1.75, 5.8], [1.75, 13]],
  [[0.45, 3.15], [0.45, 4.3], [0.2, 4.55], [0.2, 13]],
];

/* ------------------------------- Monde ------------------------------- */

function World({ opening, lite, onDoorClick, onEntered, onReady }: SceneProps) {
  const glow = useGlowMaterials();
  const leftLeaf = useRef<THREE.Group>(null);
  const rightLeaf = useRef<THREE.Group>(null);
  const insideMat = useRef<THREE.MeshBasicMaterial>(null);
  const insideLight = useRef<THREE.PointLight>(null);
  const doorLight = useRef<THREE.PointLight>(null);
  const hover = useRef(false);
  const anim = useRef({
    openAt: -1,
    from: new THREE.Vector3(),
    par: new THREE.Vector2(),
    hoverK: 0,
    entered: false,
    look: new THREE.Vector3(0, 1.55, 0),
    lookFrom: new THREE.Vector3(0, 1.45, 0),
  });

  const nameTex = useNameTexture();
  const insideTex = useInsideTexture();

  useEffect(() => {
    let id = requestAnimationFrame(() => (id = requestAnimationFrame(onReady)));
    return () => cancelAnimationFrame(id);
  }, [onReady]);

  useEffect(() => () => void (document.body.style.cursor = ''), []);

  useFrame(({ camera, clock, pointer, size }) => {
    const t = clock.elapsedTime;
    const a = anim.current;
    const cam = camera as THREE.PerspectiveCamera;

    // Respiration des circuits
    const pulse = (m: THREE.MeshBasicMaterial, phase: number, base = 0.95, amp = 0.45) =>
      m.color.copy(CYAN).multiplyScalar(base + amp * Math.sin(t * 1.6 + phase));
    pulse(glow.a, 0);
    pulse(glow.b, 2.1);
    pulse(glow.c, 4.2);
    pulse(glow.floor, 1, 0.7, 0.25);
    glow.red.color.setRGB(1, 0.23, 0.23).multiplyScalar(t % 2.4 < 0.25 ? 4 : 0.6);

    // Survol de la porte
    a.hoverK = lerp(a.hoverK, hover.current && !opening ? 1 : 0, 0.08);
    glow.door.color.copy(CYAN).multiplyScalar(1.3 + 0.4 * Math.sin(t * 2.2) + 2.2 * a.hoverK);
    if (doorLight.current) doorLight.current.intensity = 6 * a.hoverK;

    // Cadrage au repos : toute la façade doit rester visible, même sur un écran étroit.
    const aspect = size.width / size.height;
    const tanV = Math.tan(THREE.MathUtils.degToRad(FOV / 2));
    const needW = aspect < 1 ? 6.6 : 14.5;
    const restZ = FRONT_Z + Math.max(11, needW / (2 * tanV * aspect));
    const restY = aspect < 1 ? 3.0 : 3.4;

    // Arrivée : la caméra glisse vers la maison.
    const k = easeOutCubic(clamp01(t / 3.4));
    let x = 0;
    let y = lerp(5.5, restY, k);
    let z = lerp(restZ + 14, restZ, k);

    // Parallaxe légère avec la souris
    a.par.x = lerp(a.par.x, pointer.x * 0.7, 0.035);
    a.par.y = lerp(a.par.y, pointer.y * 0.3, 0.035);

    if (!opening) {
      x += a.par.x;
      y += a.par.y;
      cam.position.set(x, y, z);
      a.look.set(a.par.x * 0.25, 1.45, 0);
      cam.lookAt(a.look);
      return;
    }

    // Ouverture
    if (a.openAt < 0) {
      a.openAt = t;
      a.from.copy(cam.position);
      a.lookFrom.copy(a.look);
    }
    const e = t - a.openAt;
    // Un seul mouvement continu, sans arrêt : les battants glissent, la caméra avance
    // tout de suite, passe la porte, et la lueur s'éteint doucement pendant qu'on entre
    // (on arrive dans la pénombre du hall, qui est aussi sombre que la page d'accueil).
    const slide = smoother(clamp01(e / 1.3));
    if (leftLeaf.current) leftLeaf.current.position.x = -slide * (DOOR_W / 2 + 0.05);
    if (rightLeaf.current) rightLeaf.current.position.x = slide * (DOOR_W / 2 + 0.05);

    const d = smoother(clamp01((e - 0.15) / 2.9));
    const rise = smoother(clamp01(e / 1.2));
    const dim = smoother(clamp01((d - 0.5) / 0.45));
    const light = rise * (1 - dim);
    if (insideMat.current) {
      const k = 0.05 + 0.55 * light;
      insideMat.current.color.setRGB(0.62 * k, 0.88 * k, 1.0 * k);
    }
    if (insideLight.current) insideLight.current.intensity = 14 * light;

    cam.position.set(lerp(a.from.x, 0, d), lerp(a.from.y, 1.38, d), lerp(a.from.z, FRONT_Z + 0.3, d));
    a.look.set(lerp(a.lookFrom.x, 0, d), lerp(a.lookFrom.y, 1.38, d), lerp(a.lookFrom.z, -4, d));
    cam.lookAt(a.look);

    // Le site apparaît en fondu pendant les derniers instants du mouvement
    if (e > 2.2 && !a.entered) {
      a.entered = true;
      onEntered();
    }
  });

  const onOver = (ev: ThreeEvent<PointerEvent>) => {
    ev.stopPropagation();
    hover.current = true;
    if (!opening) document.body.style.cursor = 'pointer';
  };
  const onOut = () => {
    hover.current = false;
    document.body.style.cursor = '';
  };
  const onClick = (ev: ThreeEvent<MouseEvent>) => {
    ev.stopPropagation();
    document.body.style.cursor = '';
    onDoorClick();
  };

  const panel = usePanelTexture();
  const metal = (
    <meshStandardMaterial
      color="#4a5560"
      metalness={0.5}
      roughness={0.42}
      roughnessMap={panel}
      bumpMap={panel}
      bumpScale={0.6}
      envMapIntensity={1.4}
    />
  );
  const metalDark = <meshStandardMaterial color="#1c2228" metalness={0.75} roughness={0.42} envMapIntensity={1.2} />;
  const fz = FRONT_Z + 0.012;

  return (
    <>
      {/* Lumière */}
      <hemisphereLight args={['#6f93b8', '#0a0f14', 0.55]} />
      <directionalLight
        position={[-8, 12, 10]}
        intensity={2.2}
        color="#d9ecff"
        castShadow={!lite}
        shadow-mapSize={[2048, 2048]}
        shadow-bias={-0.0004}
        shadow-camera-left={-14}
        shadow-camera-right={14}
        shadow-camera-top={14}
        shadow-camera-bottom={-14}
      />
      <directionalLight position={[9, 5, -8]} intensity={1.6} color="#3fb6d8" />
      <spotLight position={[-3, 7, 12]} angle={0.5} penumbra={1} intensity={260} distance={30} color="#bfe6ff" />
      <pointLight ref={doorLight} position={[0, 2.2, FRONT_Z + 1.4]} color="#5ee7ff" intensity={3} distance={7} decay={2} />
      <pointLight ref={insideLight} position={[0, 1.4, FRONT_Z + 0.6]} color="#c9f6ff" intensity={0} distance={16} decay={2} />

      <Environment resolution={lite ? 128 : 256} frames={1}>
        <color attach="background" args={['#0a121a']} />
        <Lightformer form="rect" intensity={3} color="#b9e2ff" position={[0, 8, 2]} rotation-x={Math.PI / 2} scale={[16, 4, 1]} />
        <Lightformer form="rect" intensity={2.2} color="#e6f6ff" position={[-10, 3, 6]} rotation-y={Math.PI / 2.5} scale={[6, 8, 1]} />
        <Lightformer form="rect" intensity={1.6} color="#4fd9f5" position={[10, 3, 6]} rotation-y={-Math.PI / 2.5} scale={[6, 8, 1]} />
        <Lightformer form="rect" intensity={1.2} color="#8fc8e8" position={[0, 2, 14]} scale={[18, 3, 1]} />
        <Lightformer form="ring" intensity={1.5} color="#5ee7ff" position={[0, 1, -10]} scale={6} />
      </Environment>

      {/* La maison */}
      <group>
        <Octagon halfW={4.8} halfD={2.5} chamfer={1.3} height={3.7} y={0.15} castShadow>
          {metal}
        </Octagon>
        {/* Toit en léger retrait */}
        <Octagon halfW={4.5} halfD={2.2} chamfer={1.15} height={0.22} y={4.02} bevel={0.08}>
          {metalDark}
        </Octagon>
        {/* Bandeaux lumineux sur les pans coupés */}
        {[-1, 1].map((sd) => (
          <group key={sd} position={[sd * 4.15 + sd * 0.1, 0, 1.85 + 0.1]} rotation-y={sd * Math.PI / 4}>
            <mesh position={[0, 2.35, 0.01]} material={glow.b}>
              <boxGeometry args={[1.7, 0.02, 0.02]} />
            </mesh>
            <mesh position={[0, 2.2, -0.005]}>
              <boxGeometry args={[1.75, 0.22, 0.04]} />
              {metalDark}
            </mesh>
            <mesh position={[0, 0.95, 0.01]} material={glow.dim}>
              <boxGeometry args={[1.7, 0.015, 0.02]} />
            </mesh>
          </group>
        ))}
        {/* Socle */}
        <RoundedBox args={[9.5, 0.28, 5.5]} radius={0.1} smoothness={4} position={[0, 0.14, 0]}>
          {metalDark}
        </RoundedBox>
        {/* Bandeau horizontal en creux */}
        <mesh position={[0, 3.12, fz + 0.115]}>
          <boxGeometry args={[6.9, 0.05, 0.02]} />
          {metalDark}
        </mesh>
        {[-1, 1].map((sd) => (
          <mesh key={sd} position={[sd * 2.75, 1.12, fz + 0.115]}>
            <boxGeometry args={[1.5, 0.03, 0.02]} />
            {metalDark}
          </mesh>
        ))}
        <Strip from={[-3.45, 0.42]} to={[-1.98, 0.42]} z={fz + 0.12} mat={glow.dim} />
        <Strip from={[1.98, 0.42]} to={[3.45, 0.42]} z={fz + 0.12} mat={glow.dim} />

        {/* Circuits de façade */}
        {FACADE_CIRCUITS.map((c, i) => (
          <group key={i}>
            <Circuit pts={fit(c.pts)} z={fz + 0.12} mat={glow[c.m]} />
            <Circuit pts={mirror(fit(c.pts))} z={fz + 0.12} mat={glow[c.m]} />
          </group>
        ))}

        {/* Nom */}
        <mesh position={[0, 3.5, fz + 0.125]}>
          <planeGeometry args={[3.3, 0.41]} />
          <meshBasicMaterial map={nameTex} transparent toneMapped={false} color={[1.35, 1.45, 1.5]} depthWrite={false} />
        </mesh>
      </group>

      {/* Le portail et la porte : toute cette zone est cliquable */}
      <group onPointerOver={onOver} onPointerOut={onOut} onClick={onClick}>
        {/* Piliers et linteau */}
        {[-1, 1].map((s) => (
          <RoundedBox
            key={s}
            args={[PILLAR_W, DOOR_H, PORTAL_D]}
            radius={0.06}
            smoothness={4}
            position={[s * (DOOR_W / 2 + PILLAR_W / 2), DOOR_H / 2, FRONT_Z + PORTAL_D / 2]}
            castShadow
          >
            {metal}
          </RoundedBox>
        ))}
        <RoundedBox
          args={[DOOR_W + PILLAR_W * 2, 0.46, PORTAL_D]}
          radius={0.08}
          smoothness={4}
          position={[0, DOOR_H + 0.23, FRONT_Z + PORTAL_D / 2]}
        >
          {metal}
        </RoundedBox>

        {/* Contours lumineux du portail */}
        <group position={[0, 0, FRONT_Z + PORTAL_D + 0.012]}>
          <Strip from={[-1.86, 0.08]} to={[-1.86, 3.1]} mat={glow.frame} w={0.03} />
          <Strip from={[1.86, 0.08]} to={[1.86, 3.1]} mat={glow.frame} w={0.03} />
          <Strip from={[-1.86, 3.1]} to={[1.86, 3.1]} mat={glow.frame} w={0.03} />
          <Strip from={[-1.02, 0]} to={[-1.02, DOOR_H + 0.06]} mat={glow.door} w={0.035} />
          <Strip from={[1.02, 0]} to={[1.02, DOOR_H + 0.06]} mat={glow.door} w={0.035} />
          <Strip from={[-1.02, DOOR_H + 0.06]} to={[1.02, DOOR_H + 0.06]} mat={glow.door} w={0.035} />
          {/* Voyants des piliers */}
          <mesh position={[-1.45, 1.35, 0.004]} material={glow.a}>
            <ringGeometry args={[0.05, 0.07, 24]} />
          </mesh>
          <mesh position={[1.45, 1.42, 0.004]} material={glow.c}>
            <planeGeometry args={[0.08, 0.16]} />
          </mesh>
        </group>

        {/* Lumière de l'intérieur, cachée derrière les battants */}
        <mesh position={[0, DOOR_H / 2, FRONT_Z + 0.14]}>
          <planeGeometry args={[DOOR_W, DOOR_H]} />
          <meshBasicMaterial ref={insideMat} map={insideTex} toneMapped={false} color={[0.15, 0.15, 0.15]} />
        </mesh>

        {/* Battants */}
        <group ref={leftLeaf}>
          <Leaf side={-1} glow={glow} />
        </group>
        <group ref={rightLeaf}>
          <Leaf side={1} glow={glow} />
        </group>
      </group>

      {/* La plateforme */}
      <mesh position={[0, -0.25, 0]}>
        <cylinderGeometry args={[11, 11.4, 0.5, 96]} />
        <meshStandardMaterial color="#0d1115" metalness={0.7} roughness={0.5} />
      </mesh>
      <mesh rotation-x={-Math.PI / 2} position={[0, 0.001, 0]} receiveShadow>
        <circleGeometry args={[11, 96]} />
        <MeshReflectorMaterial
          blur={[280, 90]}
          resolution={lite ? 512 : 1024}
          mixBlur={1}
          mixStrength={lite ? 4 : 6}
          mixContrast={1.1}
          roughness={0.65}
          depthScale={1}
          minDepthThreshold={0.35}
          maxDepthThreshold={1.3}
          color="#1a2027"
          metalness={0.55}
          mirror={0.7}
        />
      </mesh>

      {/* Anneaux et pistes au sol */}
      <group rotation-x={-Math.PI / 2} position={[0, 0.012, 0]}>
        <mesh material={glow.floor}>
          <ringGeometry args={[6.35, 6.4, 128, 1, 0.25, Math.PI * 1.25]} />
        </mesh>
        <mesh material={glow.floor}>
          <ringGeometry args={[6.35, 6.4, 128, 1, Math.PI * 1.62, Math.PI * 0.9]} />
        </mesh>
        <mesh material={glow.dim}>
          <ringGeometry args={[10.75, 10.85, 160]} />
        </mesh>
        <mesh material={glow.dim}>
          <ringGeometry args={[8.5, 8.53, 160, 1, 0, Math.PI * 0.8]} />
        </mesh>
        <mesh material={glow.dim}>
          <ringGeometry args={[8.5, 8.53, 160, 1, Math.PI * 1.1, Math.PI * 0.8]} />
        </mesh>
        {FLOOR_LINES.map((line, i) => (
          <group key={i}>
            <Circuit pts={line.map(([x, z]) => [x, -z] as P)} z={0} mat={glow.floor} node={false} />
            <Circuit pts={line.map(([x, z]) => [-x, -z] as P)} z={0} mat={glow.floor} node={false} />
          </group>
        ))}
      </group>

      <Mist />

      {/* La ville au loin, dans la brume */}
      <Towers glow={glow} />

      {/* Particules en suspension */}
      <Sparkles
        count={lite ? 50 : 120}
        scale={[22, 7, 16]}
        position={[0, 3.2, 1]}
        size={lite ? 1.6 : 2}
        speed={0.25}
        opacity={0.7}
        color="#8feeff"
      />
    </>
  );
}

/** Volume à pans coupés (vu de dessus : un octogone allongé), aux arêtes arrondies. */
function Octagon({
  halfW,
  halfD,
  chamfer,
  height,
  y,
  bevel = 0.12,
  castShadow,
  children,
}: {
  halfW: number;
  halfD: number;
  chamfer: number;
  height: number;
  y: number;
  bevel?: number;
  castShadow?: boolean;
  children: React.ReactNode;
}) {
  const geo = useMemo(() => {
    // Points (x, -z) : la géométrie est ensuite couchée pour que l'extrusion monte en y.
    const pts: P[] = [
      [-halfW + chamfer, -halfD],
      [halfW - chamfer, -halfD],
      [halfW, -halfD + chamfer],
      [halfW, halfD - chamfer],
      [halfW - chamfer, halfD],
      [-halfW + chamfer, halfD],
      [-halfW, halfD - chamfer],
      [-halfW, -halfD + chamfer],
    ];
    const shape = new THREE.Shape(pts.map(([x, z]) => new THREE.Vector2(x, z)));
    const g = new THREE.ExtrudeGeometry(shape, {
      depth: height,
      bevelEnabled: true,
      bevelThickness: bevel,
      bevelSize: bevel,
      bevelSegments: 5,
      curveSegments: 1,
    });
    g.computeVertexNormals();
    return g;
  }, [halfW, halfD, chamfer, height, bevel]);
  useEffect(() => () => geo.dispose(), [geo]);
  return (
    <mesh geometry={geo} rotation-x={-Math.PI / 2} position={[0, y, 0]} castShadow={castShadow} receiveShadow>
      {children}
    </mesh>
  );
}

/** Un battant de porte, avec sa ligne lumineuse et ses détails. */
function Leaf({ side, glow }: { side: -1 | 1; glow: ReturnType<typeof useGlowMaterials> }) {
  const w = DOOR_W / 2 - 0.01;
  const cx = side * (w / 2 + 0.005);
  const face = 0.052;
  // Ligne lumineuse en escalier le long de la jonction (côté gauche) ; liseré discret (côté droit).
  const seam: P[] = [
    [w / 2 - 0.05, 1.3],
    [w / 2 - 0.05, 0.3],
    [w / 2 - 0.15, 0.17],
    [w / 2 - 0.15, -0.45],
    [w / 2 - 0.05, -0.58],
    [w / 2 - 0.05, -1.32],
  ];
  return (
    <group position={[cx, DOOR_H / 2, LEAF_Z]}>
      <RoundedBox args={[w, DOOR_H - 0.02, 0.1]} radius={0.025} smoothness={3}>
        <meshStandardMaterial color="#46515c" metalness={0.78} roughness={0.26} envMapIntensity={1.5} />
      </RoundedBox>
      {/* Rainures */}
      {[0.75, -0.75].map((yy) => (
        <mesh key={yy} position={[-side * 0.08, yy, face]}>
          <boxGeometry args={[w * 0.55, 0.012, 0.006]} />
          <meshStandardMaterial color="#0d1014" metalness={0.5} roughness={0.6} />
        </mesh>
      ))}
      <mesh position={[-side * (w / 2 - 0.07), 0, face]}>
        <boxGeometry args={[0.012, DOOR_H * 0.82, 0.006]} />
        <meshStandardMaterial color="#0d1014" metalness={0.5} roughness={0.6} />
      </mesh>
      {side === -1 ? (
        <>
          <Circuit pts={seam} z={face} mat={glow.door} node={false} />
          <mesh position={[-w / 2 + 0.16, -0.05, face]} material={glow.b}>
            <ringGeometry args={[0.035, 0.05, 24]} />
          </mesh>
        </>
      ) : (
        <>
          <Strip from={[-w / 2 + 0.02, -1.32]} to={[-w / 2 + 0.02, 1.32]} z={face} mat={glow.dim} w={0.014} />
          {/* Panneau holographique de la serrure */}
          <mesh position={[0.05, -0.05, face + 0.002]}>
            <planeGeometry args={[0.36, 0.2]} />
            <meshBasicMaterial color={[0.25, 1.1, 1.3]} transparent opacity={0.35} toneMapped={false} />
          </mesh>
          <Circuit pts={[[-0.1, -0.05], [0.02, -0.05], [0.06, -0.01], [0.18, -0.01]]} z={face + 0.004} mat={glow.a} />
        </>
      )}
    </group>
  );
}

/** Tours lointaines, avec leurs fenêtres lumineuses et un feu rouge au sommet. */
function Towers({ glow }: { glow: ReturnType<typeof useGlowMaterials> }) {
  const towers: [number, number, number, number][] = [
    [-24, -26, 13, 1.6],
    [-30, -14, 9, 1.3],
    [-17, -40, 18, 2.2],
    [25, -28, 14, 1.7],
    [31, -12, 10, 1.4],
    [19, -44, 20, 2.4],
  ];
  return (
    <group>
      {towers.map(([x, z, h, w], i) => (
        <group key={i} position={[x * 2, 0, z * 2]}>
          <mesh position={[0, h / 2 - 2, 0]}>
            <boxGeometry args={[w, h, w]} />
            <meshStandardMaterial color="#0f141a" metalness={0.7} roughness={0.45} />
          </mesh>
          {Array.from({ length: Math.floor(h / 1.6) }, (_, j) => (
            <mesh key={j} position={[((j * 37) % 3 - 1) * w * 0.25, j * 1.5 - 0.8, w / 2 + 0.01]} material={glow.dim}>
              <planeGeometry args={[w * 0.18, 0.08]} />
            </mesh>
          ))}
          <mesh position={[0, h - 1.9, 0]} material={glow.red}>
            <sphereGeometry args={[0.09, 12, 12]} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

/** Ciel de nuit : dégradé vertical, plus clair vers l'horizon. */
function Sky() {
  const tex = useMemo(() => {
    const c = document.createElement('canvas');
    c.width = 4;
    c.height = 512;
    const g = c.getContext('2d')!;
    const grad = g.createLinearGradient(0, 0, 0, 512);
    grad.addColorStop(0, '#020409');
    grad.addColorStop(0.45, '#07121c');
    grad.addColorStop(0.62, '#0d2230');
    grad.addColorStop(0.75, '#081620');
    grad.addColorStop(1, '#04080c');
    g.fillStyle = grad;
    g.fillRect(0, 0, 4, 512);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }, []);
  useEffect(() => () => tex.dispose(), [tex]);
  return <primitive attach="background" object={tex} />;
}

/** Nappes de brume lumineuse au ras du sol, derrière et autour de la maison. */
function Mist() {
  const tex = useMemo(() => {
    const c = document.createElement('canvas');
    c.width = c.height = 256;
    const g = c.getContext('2d')!;
    const grad = g.createRadialGradient(128, 128, 0, 128, 128, 128);
    grad.addColorStop(0, 'rgba(120,200,230,0.55)');
    grad.addColorStop(0.5, 'rgba(70,140,180,0.18)');
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, 256, 256);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }, []);
  useEffect(() => () => tex.dispose(), [tex]);
  const group = useRef<THREE.Group>(null);
  useFrame(({ clock }) => {
    if (group.current) group.current.children.forEach((m, i) => (m.position.x += Math.sin(clock.elapsedTime * 0.15 + i) * 0.003));
  });
  const sheets: [number, number, number, number, number][] = [
    [-9, 0.8, -4, 14, 3],
    [9, 0.6, -5, 14, 3],
    [0, 1.2, -9, 26, 4],
    [-13, 0.4, 3, 10, 2.2],
    [13, 0.4, 3, 10, 2.2],
  ];
  return (
    <group ref={group}>
      {sheets.map(([x, y, z, w, h], i) => (
        <mesh key={i} position={[x, y, z]}>
          <planeGeometry args={[w, h]} />
          <meshBasicMaterial map={tex} transparent depthWrite={false} opacity={0.5} fog={false} />
        </mesh>
      ))}
    </group>
  );
}

/* ----------------------------- Textures ----------------------------- */

function useNameTexture() {
  const tex = useMemo(() => {
    const c = document.createElement('canvas');
    c.width = 2048;
    c.height = 256;
    const g = c.getContext('2d')!;
    g.font = "600 132px 'Segoe UI', 'Helvetica Neue', Arial, sans-serif";
    (g as CanvasRenderingContext2D & { letterSpacing?: string }).letterSpacing = '10px';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.shadowColor = 'rgba(94,231,255,0.9)';
    g.shadowBlur = 28;
    g.fillStyle = '#e9fbff';
    g.fillText('TRAORÉ RICE-ALIMAN', 1024, 132);
    g.shadowBlur = 0;
    g.fillText('TRAORÉ RICE-ALIMAN', 1024, 132);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    return t;
  }, []);
  useEffect(() => () => tex.dispose(), [tex]);
  return tex;
}

/** Texture de panneaux métalliques : joints, légères rayures et variations de brillance. */
function usePanelTexture() {
  const tex = useMemo(() => {
    const size = 512;
    const c = document.createElement('canvas');
    c.width = c.height = size;
    const g = c.getContext('2d')!;
    g.fillStyle = '#8a8a8a';
    g.fillRect(0, 0, size, size);
    // Variations douces
    for (let i = 0; i < 40; i++) {
      const x = Math.random() * size;
      const y = Math.random() * size;
      const r = 40 + Math.random() * 120;
      const grad = g.createRadialGradient(x, y, 0, x, y, r);
      const v = Math.random() < 0.5 ? 255 : 0;
      grad.addColorStop(0, `rgba(${v},${v},${v},0.05)`);
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = grad;
      g.fillRect(0, 0, size, size);
    }
    // Rayures fines horizontales (métal brossé)
    for (let i = 0; i < 900; i++) {
      const y = Math.random() * size;
      const v = 110 + Math.random() * 60;
      g.strokeStyle = `rgba(${v},${v},${v},0.08)`;
      g.beginPath();
      g.moveTo(Math.random() * size, y);
      g.lineTo(Math.random() * size, y + (Math.random() - 0.5) * 2);
      g.stroke();
    }
    // Joints de panneaux
    g.fillStyle = '#2a2a2a';
    g.fillRect(0, 0, size, 3);
    g.fillRect(0, 0, 3, size);
    g.fillRect(0, size / 2, size, 2);
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(0.45, 0.45);
    t.anisotropy = 8;
    return t;
  }, []);
  useEffect(() => () => tex.dispose(), [tex]);
  return tex;
}

function useInsideTexture() {
  const tex = useMemo(() => {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 512;
    const g = c.getContext('2d')!;
    const grad = g.createRadialGradient(128, 300, 10, 128, 300, 330);
    grad.addColorStop(0, '#ffffff');
    grad.addColorStop(0.35, '#d8f9ff');
    grad.addColorStop(0.75, '#56d8f0');
    grad.addColorStop(1, '#0d3a48');
    g.fillStyle = grad;
    g.fillRect(0, 0, 256, 512);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }, []);
  useEffect(() => () => tex.dispose(), [tex]);
  return tex;
}
