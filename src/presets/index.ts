import { Vector3 } from 'three';
import { ELECTRIC_FIELDS, ELECTRIC_PRESETS, type ElectricPresetName } from './electricPresets';
import { MAGNETIC_FIELDS, MAGNETIC_PRESETS, type FieldSetting, type MagneticPresetName } from './magneticPresets';
import { computeAccelerations, type Particle, type PhysicsParams } from '../physics';
import { CONFIG, particle } from './presetBase';

export { CONFIG };

export type PresetName =
  | 'rest'
  | 'swirl'
  | 'nudge'
  | 'orbit'
  | 'square'
  | 'tetrahedron'
  | 'collision'
  | 'cube'
  | 'octahedron'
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

function withVelocities(velocities: Vector3[]): Particle[] {
  return atRest().map((p, i) => ({ ...p, velocity: velocities[i] }));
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

/** Alternating charges on a square, rotating as a rigid shape until it breaks up. */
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
  // A perfectly symmetric square never breaks up in the simulation, so offset one corner slightly.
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

/** Alternating charges on the corners of a cube, like a fragment of a salt crystal. */
function cube(): Particle[] {
  const h = CONFIG.distance / 2;
  const particles: Particle[] = [];
  for (const x of [-1, 1]) {
    for (const y of [-1, 1]) {
      for (const z of [-1, 1]) particles.push(particle(x * y * z, new Vector3(x, y, z).multiplyScalar(h)));
    }
  }
  return particles;
}

/**
 * Positives on X, negatives on Y, and one of each on Z. Opposite charges share 8 of
 * the 12 edges, the most possible with three of each.
 */
function octahedron(): Particle[] {
  const d = CONFIG.distance;
  return [
    particle(+1, new Vector3(d, 0, 0)),
    particle(+1, new Vector3(-d, 0, 0)),
    particle(-1, new Vector3(0, d, 0)),
    particle(-1, new Vector3(0, -d, 0)),
    particle(+1, new Vector3(0, 0, d)),
    particle(-1, new Vector3(0, 0, -d)),
  ];
}

/** Edges of the starting shape, for presets that have one worth drawing. */
export function outline(name: PresetName, particles: Particle[]): [Vector3, Vector3][] {
  const solids: PresetName[] = ['tetrahedron', 'cube', 'octahedron'];
  if (!solids.includes(name)) return [];

  const distance = (a: Particle, b: Particle) => a.position.distanceTo(b.position);
  // On these solids, the edges join the closest corners.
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
  rest: atRest,

  // The velocities sum to zero, so the system as a whole does not drift.
  swirl: () =>
    withVelocities([
      new Vector3(0, 0.3, 0.25),
      new Vector3(0, -0.3, 0.25),
      new Vector3(-0.3, 0, -0.25),
      new Vector3(0.3, 0, -0.25),
    ]),

  nudge: () => {
    const random = atRest().map(() => new Vector3(spread(), spread(), spread()));
    const mean = random.reduce((sum, v) => sum.add(v), new Vector3()).divideScalar(random.length);
    return withVelocities(random.map((v) => v.sub(mean)));
  },

  orbit: (params) => orbitingPair(2, params),
  square: spinningSquare,
  tetrahedron,
  collision: collidingPairs,
  cube,
  octahedron,
  ...MAGNETIC_PRESETS,
  ...ELECTRIC_PRESETS,
};

function spread(): number {
  return (Math.random() - 0.5) * 0.4;
}
