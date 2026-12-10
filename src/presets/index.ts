import { Vector3 } from 'three';
import { ELECTRIC_FIELDS, ELECTRIC_PRESETS, type ElectricPresetName } from './electricPresets';
import { MAGNETIC_FIELDS, MAGNETIC_PRESETS, type FieldSetting, type MagneticPresetName } from './magneticPresets';
import { computeAccelerations, type Particle, type PhysicsParams } from '../physics';
import { CONFIG, particle } from './presetBase';

export { CONFIG };

export type PresetName =
  | 'oscillating3'
  | 'oscillating4'
  | 'repel'
  | 'attract'
  | 'orbit'
  | 'square'
  | 'squareNudged'
  | 'tetrahedron'
  | 'collision'
  | MagneticPresetName
  | ElectricPresetName;

/** Electric field that a preset starts with. Presets not listed have none. */
export const PRESET_ELECTRIC_FIELDS: Partial<Record<PresetName, FieldSetting>> = ELECTRIC_FIELDS;

/** Magnetic field that a preset starts with. Presets not listed have none. */
export const PRESET_FIELDS: Partial<Record<PresetName, FieldSetting>> = MAGNETIC_FIELDS;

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
 * Perfectly balanced, so by symmetry it keeps rotating as a rigid shape.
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

/**
 * The same square with one corner offset slightly. The balance is unstable, so the
 * offset grows until the square breaks up and one charge is flung out.
 */
function nudgedSquare(params: PhysicsParams): Particle[] {
  const particles = spinningSquare(params);
  particles[0].position.x += 0.01;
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

/** Two orbiting pairs fired at each other, slightly off centre and at right angles. */
function collidingPairs(params: PhysicsParams): Particle[] {
  const move = (p: Particle, position: Vector3, drift: number): Particle => ({
    ...p,
    position,
    velocity: new Vector3(drift, 0, 0).add(p.velocity),
  });
  const left = orbitingPair(1, params).map((p) =>
    move(p, new Vector3(p.position.x - 3, p.position.y + 0.2, 0), 0.5),
  );
  // The second pair orbits in the XZ plane.
  const right = orbitingPair(1, params).map((p) => {
    const velocity = new Vector3(p.velocity.x, 0, p.velocity.y);
    return move({ ...p, velocity }, new Vector3(p.position.x + 3, -0.2, p.position.y), -0.5);
  });
  return [...left, ...right];
}

/** Two charges released at rest, side by side. */
function releasedPair(second: number): Particle[] {
  const h = CONFIG.distance / 2;
  return [particle(+1, new Vector3(-h, 0, 0)), particle(second, new Vector3(h, 0, 0))];
}

/** Edges of the starting shape, for presets that have one worth drawing. */
export function outline(name: PresetName, particles: Particle[]): [Vector3, Vector3][] {
  if (name !== 'tetrahedron') return [];

  const distance = (a: Particle, b: Particle) => a.position.distanceTo(b.position);
  // On a regular tetrahedron, the edges join the closest corners.
  const shortest = Math.min(...particles.slice(1).map((p) => distance(particles[0], p)));

  const edges: [Vector3, Vector3][] = [];
  particles.forEach((a, i) => {
    for (const b of particles.slice(i + 1)) {
      if (distance(a, b) < shortest * 1.001) {
        edges.push([a.position.clone(), b.position.clone()]);
      }
    }
  });
  return edges;
}

/** Presets get the current constants, so that orbital speeds can match them. */
export const PRESETS: Record<PresetName, (params: PhysicsParams) => Particle[]> = {
  oscillating3: triangle,
  oscillating4: alternating,
  repel: () => releasedPair(+1),
  attract: () => releasedPair(-1),

  orbit: (params) => orbitingPair(2, params),
  square: spinningSquare,
  squareNudged: nudgedSquare,
  tetrahedron,
  collision: collidingPairs,
  ...MAGNETIC_PRESETS,
  ...ELECTRIC_PRESETS,
};
