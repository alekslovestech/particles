/** The charges-only presets: no external field, just the charges acting on each other. */
import { Vector3 } from 'three';
import { formatMultiple, formatPercent, type Adjustment } from '../adjustment';
import { computeAccelerations, type Particle, type PhysicsParams } from '../physics';
import { CONFIG, particle } from './presetBase';

export type PlainPresetName =
  | 'oscillating3'
  | 'oscillating4'
  | 'repel'
  | 'attract'
  | 'orbit'
  | 'square'
  | 'tetrahedron';

/** The adjustments of these presets. Presets listed here get a control and the number keys. */
export const PLAIN_ADJUSTMENTS: Partial<Record<PlainPresetName, Adjustment>> = {
  // 1 is the speed that holds a circle.
  orbit: {
    control: 'slider',
    min: 0,
    max: 1.6,
    step: 0.05,
    label: 'Launch speed',
    format: formatMultiple,
    variants: [1, 0.7, 1.45],
    effect: 'scaleVelocities',
  },
  // 0 is perfectly balanced. Each other amount is worth watching: the square breaks up at about
  // t = 34 for the smallest and at about t = 11 for the largest.
  square: {
    control: 'buttons',
    choices: [0, 0.0001, 0.01, 0.1],
    label: 'One particle moved',
    // Of its distance from the centre.
    format: (amount) => formatPercent(amount, CONFIG.distance),
    variants: [0, 0.01, 0.0001],
    effect: 'moveFirst',
  },
};

/** Playback speed that each of these presets starts with. Presets not listed start at CONFIG.speed. */
export const PLAIN_PLAYBACK_SPEEDS: Partial<Record<PlainPresetName, number>> = {
  oscillating3: 2,
  repel: 1.5,
  attract: 0.5,
  orbit: 2.5,
  square: 5,
};

/** Two positive charges on the X axis, two negative charges on the Y axis. */
function atRest(): Particle[] {
  const d = CONFIG.distance;
  return [
    particle(+1, new Vector3(0.5*d, 0, 0)),
    particle(+1, new Vector3(-0.5*d, 0, 0)),
    particle(-1, new Vector3(0, d, 0)),
    particle(-1, new Vector3(0, -d, 0)),
  ];
}

/**
 * Two positives and one negative, released at rest, centred on the origin. The
 * negative swings in towards the pair while the pair spreads apart, then they
 * swap back, and no two charges ever come close.
 */
function triangle(): Particle[] {
  const half = 0.6 * CONFIG.distance;
  const height = 1.4 * CONFIG.distance;
  return [
    particle(+1, new Vector3(half, -height / 3, 0)),
    particle(+1, new Vector3(-half, -height / 3, 0)),
    particle(-1, new Vector3(0, (2 * height) / 3, 0)),
  ];
}

/**
 * The same cross with the positives much closer in. The two pairs then take turns
 * on the inside, so all four never crowd the centre together.
 */
function alternating(): Particle[] {
  return atRest().map((p) => (p.charge > 0 ? { ...p, position: p.position.multiplyScalar(0.5) } : p));
}

/**
 * Give each particle the sideways speed that holds it on a circle around the
 * Z axis. Only valid for arrangements where every net force points at that axis.
 */
function spinning(particles: Particle[], params: PhysicsParams): Particle[] {
  const accelerations = computeAccelerations(particles, params);
  return particles.map((p, i) => {
    const { x, y } = p.position;
    const radius = Math.hypot(x, y);
    const speed = Math.sqrt(-(accelerations[i].x * x + accelerations[i].y * y));
    return { ...p, velocity: new Vector3(-y, x, 0).multiplyScalar(speed / radius) };
  });
}

/** A positive and a negative charge circling each other. */
function orbitingPair(separation: number, params: PhysicsParams): Particle[] {
  const r = separation / 2;
  return spinning([particle(+1, new Vector3(r, 0, 0)), particle(-1, new Vector3(-r, 0, 0))], params);
}

/**
 * Alternating charges on a square, each given the speed that keeps it on a circle.
 * Perfectly balanced, so by symmetry it keeps rotating as a rigid shape. The balance is
 * unstable though: any offset, even the rounding error of the computer, grows until the
 * square breaks up and a charge is flung out.
 */
function spinningSquare(params: PhysicsParams): Particle[] {
  const d = CONFIG.distance;
  const particles = spinning(
    [
      particle(+1, new Vector3(d, 0, 0)),
      particle(-1, new Vector3(0, d, 0)),
      particle(+1, new Vector3(-d, 0, 0)),
      particle(-1, new Vector3(0, -d, 0)),
    ],
    params,
  );
  return particles;
}

/** Positives above the XY plane and negatives below it, at the corners of a regular tetrahedron. */
function tetrahedron(): Particle[] {
  const a = 0.8 * CONFIG.distance;
  const h = a / Math.SQRT2;
  return [
    particle(+1, new Vector3(a, 0, h)),
    particle(+1, new Vector3(-a, 0, h)),
    particle(-1, new Vector3(0, a, -h)),
    particle(-1, new Vector3(0, -a, -h)),
  ];
}

/** Two charges released at rest, side by side. */
function releasedPair(second: number): Particle[] {
  const h = CONFIG.distance / 2;
  return [particle(+1, new Vector3(-h, 0, 0)), particle(second, new Vector3(h, 0, 0))];
}

export const PLAIN_BUILDERS: Record<PlainPresetName, (params: PhysicsParams) => Particle[]> = {
  oscillating3: triangle,
  oscillating4: alternating,
  repel: () => releasedPair(+1),
  attract: () => releasedPair(-1),

  orbit: (params) => orbitingPair(2, params),
  square: spinningSquare,
  tetrahedron,
};
