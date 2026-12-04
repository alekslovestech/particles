import type { Vector3Tuple } from 'three';
import { computeAccelerations, type Particle, type PhysicsParams } from './physics';

export const CONFIG = {
  k: 1,
  softening: 0.15,
  /** Initial distance of each charge from the origin. */
  distance: 2,
  /** Fixed physics timestep, in simulation time units. */
  dt: 0.0002,
  /** Simulation time units per real second. */
  speed: 1,
};

export type PresetName =
  | 'rest'
  | 'swirl'
  | 'nudge'
  | 'orbit'
  | 'square'
  | 'tetrahedron'
  | 'collision'
  | 'cube'
  | 'octahedron';

function particle(charge: number, position: Vector3Tuple, velocity: Vector3Tuple = [0, 0, 0]): Particle {
  return { charge, mass: 1, position, velocity };
}

/** Two positive charges on the X axis, two negative charges on the Y axis. */
function atRest(): Particle[] {
  const d = CONFIG.distance;
  return [
    particle(+1, [0.5*d, 0, 0]),
    particle(+1, [-0.5*d, 0, 0]),
    particle(-1, [0, d, 0]),
    particle(-1, [0, -d, 0]),
  ];
}

function withVelocities(velocities: Vector3Tuple[]): Particle[] {
  return atRest().map((p, i) => ({ ...p, velocity: velocities[i] }));
}

/**
 * Give each particle the sideways speed that holds it on a circle around the
 * Z axis. Only valid for arrangements where every net force points at that axis.
 */
function spinning(particles: Particle[], params: PhysicsParams): Particle[] {
  const accelerations = computeAccelerations(particles, params);
  return particles.map((p, i) => {
    const [x, y] = p.position;
    const radius = Math.hypot(x, y);
    const speed = Math.sqrt(-(accelerations[i][0] * x + accelerations[i][1] * y));
    return { ...p, velocity: [(-y / radius) * speed, (x / radius) * speed, 0] };
  });
}

/** A positive and a negative charge circling each other. */
function orbitingPair(separation: number, params: PhysicsParams): Particle[] {
  const r = separation / 2;
  return spinning([particle(+1, [r, 0, 0]), particle(-1, [-r, 0, 0])], params);
}

/** Alternating charges on a square, rotating as a rigid shape until it breaks up. */
function spinningSquare(params: PhysicsParams): Particle[] {
  const d = CONFIG.distance;
  const particles = spinning(
    [
      particle(+1, [d, 0, 0]),
      particle(-1, [0, d, 0]),
      particle(+1, [-d, 0, 0]),
      particle(-1, [0, -d, 0]),
    ],
    params,
  );
  // A perfectly symmetric square never breaks up in the simulation, so offset one corner slightly.
  particles[0].position = [d + 0.01, 0, 0];
  return particles;
}

/** Positives above the XY plane and negatives below it, at the corners of a regular tetrahedron. */
function tetrahedron(): Particle[] {
  const a = 0.8 * CONFIG.distance;
  const h = a / Math.SQRT2;
  return [
    particle(+1, [a, 0, h]),
    particle(+1, [-a, 0, h]),
    particle(-1, [0, a, -h]),
    particle(-1, [0, -a, -h]),
  ];
}

/** Two orbiting pairs fired at each other, slightly off centre and at right angles. */
function collidingPairs(params: PhysicsParams): Particle[] {
  const move = (p: Particle, position: Vector3Tuple, drift: number): Particle => ({
    ...p,
    position,
    velocity: [p.velocity[0] + drift, p.velocity[1], p.velocity[2]],
  });
  const left = orbitingPair(1, params).map((p) =>
    move(p, [p.position[0] - 3, p.position[1] + 0.2, 0], 0.5),
  );
  // The second pair orbits in the XZ plane.
  const right = orbitingPair(1, params).map((p) => {
    const [vx, vy] = p.velocity;
    return move({ ...p, velocity: [vx, 0, vy] }, [p.position[0] + 3, -0.2, p.position[1]], -0.5);
  });
  return [...left, ...right];
}

/** Alternating charges on the corners of a cube, like a fragment of a salt crystal. */
function cube(): Particle[] {
  const h = CONFIG.distance / 2;
  const particles: Particle[] = [];
  for (const x of [-1, 1]) {
    for (const y of [-1, 1]) {
      for (const z of [-1, 1]) particles.push(particle(x * y * z, [x * h, y * h, z * h]));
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
    particle(+1, [d, 0, 0]),
    particle(+1, [-d, 0, 0]),
    particle(-1, [0, d, 0]),
    particle(-1, [0, -d, 0]),
    particle(+1, [0, 0, d]),
    particle(-1, [0, 0, -d]),
  ];
}

/** Edges of the starting shape, for presets that have one worth drawing. */
export function outline(name: PresetName, particles: Particle[]): [Vector3Tuple, Vector3Tuple][] {
  const solids: PresetName[] = ['tetrahedron', 'cube', 'octahedron'];
  if (!solids.includes(name)) return [];

  const distance = (a: Particle, b: Particle) =>
    Math.hypot(...a.position.map((x, axis) => x - b.position[axis]));
  // On these solids, the edges join the closest corners.
  const shortest = Math.min(...particles.slice(1).map((p) => distance(particles[0], p)));

  const edges: [Vector3Tuple, Vector3Tuple][] = [];
  particles.forEach((a, i) => {
    for (const b of particles.slice(i + 1)) {
      if (distance(a, b) < shortest * 1.001) {
        edges.push([[...a.position], [...b.position]]);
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
      [0, 0.3, 0.25],
      [0, -0.3, 0.25],
      [-0.3, 0, -0.25],
      [0.3, 0, -0.25],
    ]),

  nudge: () => {
    const random = atRest().map((): Vector3Tuple => [spread(), spread(), spread()]);
    const mean = [0, 1, 2].map((axis) => random.reduce((s, v) => s + v[axis], 0) / random.length);
    return withVelocities(random.map((v): Vector3Tuple => [v[0] - mean[0], v[1] - mean[1], v[2] - mean[2]]));
  },

  orbit: (params) => orbitingPair(2, params),
  square: spinningSquare,
  tetrahedron,
  collision: collidingPairs,
  cube,
  octahedron,
};

function spread(): number {
  return (Math.random() - 0.5) * 0.4;
}
