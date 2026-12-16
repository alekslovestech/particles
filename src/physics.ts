import { Vector3 } from 'three';

export interface Particle {
  charge: number;
  mass: number;
  position: Vector3;
  velocity: Vector3;
  /**
   * A local trap pulling this particle back to `home` like a spring. A particle
   * with one is shielded from the external electric fields.
   */
  tether?: { home: Vector3; stiffness: number };
}

/**
 * External electric field that grows with the distance from a centre:
 * E = -strength (x, 4y, -5z). It pulls a positive charge back in X and Y, twice
 * as fast in Y, and pushes it away in Z, as a field in empty space must somewhere.
 */
export interface Trap {
  strength: number;
  center: Vector3;
}

/** How strongly the trap acts along each axis. */
const TRAP_SHAPE = new Vector3(1, 4, -5);

export interface PhysicsParams {
  /** Coulomb constant. */
  k: number;
  /** Softening length: keeps the force finite when two charges meet. */
  softening: number;
  /** Uniform external magnetic field; none if left out. */
  magneticField?: Vector3;
  /** Uniform external electric field; none if left out. */
  electricField?: Vector3;
  /** Non-uniform external electric field; none if left out. */
  trap?: Trap;
}

/** Scratch vector, reused so that the pair loop does not allocate. */
const offset = new Vector3();

const zeros = (n: number): Vector3[] => Array.from({ length: n }, () => new Vector3());

/** Add the pull of each particle's tether, if it has one. */
function addSprings(acc: Vector3[], particles: Particle[]): void {
  particles.forEach((p, i) => {
    if (p.tether) acc[i].addScaledVector(offset.subVectors(p.position, p.tether.home), -p.tether.stiffness / p.mass);
  });
}

/** Add the external electric field's push. Tethered particles are shielded from it. */
function addField(acc: Vector3[], particles: Particle[], { electricField, trap }: PhysicsParams): void {
  particles.forEach((p, i) => {
    if (p.tether) return;
    if (electricField) acc[i].addScaledVector(electricField, p.charge / p.mass);
    if (trap) {
      const pull = offset.subVectors(p.position, trap.center).multiply(TRAP_SHAPE);
      acc[i].addScaledVector(pull, (-trap.strength * p.charge) / p.mass);
    }
  });
}

/** Add what the particles do to each other. */
function addCharges(acc: Vector3[], particles: Particle[], { k, softening }: PhysicsParams): void {
  for (let i = 0; i < particles.length; i++) {
    for (let j = i + 1; j < particles.length; j++) {
      const a = particles[i];
      const b = particles[j];
      offset.subVectors(a.position, b.position);
      const r2 = offset.lengthSq() + softening * softening;
      // Positive for same-sign charges (repel), negative for opposite charges (attract).
      const s = (k * a.charge * b.charge) / (r2 * Math.sqrt(r2));

      acc[i].addScaledVector(offset, s / a.mass);
      acc[j].addScaledVector(offset, -s / b.mass);
    }
  }
}

/** Acceleration of every particle due to all the others and the external electric field. */
export function computeAccelerations(particles: Particle[], params: PhysicsParams): Vector3[] {
  const acc = zeros(particles.length);
  addSprings(acc, particles);
  addField(acc, particles, params);
  addCharges(acc, particles, params);
  return acc;
}

/** The accelerations of computeAccelerations, split by where they come from. */
export interface AccelerationParts {
  /** The external electric field, uniform or the trap. */
  field: Vector3[];
  /** The other particles. */
  charges: Vector3[];
  /** The tether holding a particle near its home. */
  spring: Vector3[];
}

/** Slower than computeAccelerations, and meant for display. */
export function accelerationParts(particles: Particle[], params: PhysicsParams): AccelerationParts {
  const parts = { field: zeros(particles.length), charges: zeros(particles.length), spring: zeros(particles.length) };
  addField(parts.field, particles, params);
  addCharges(parts.charges, particles, params);
  addSprings(parts.spring, particles);
  return parts;
}

const axis = new Vector3();

/**
 * Turn each velocity as the magnetic force q v × B would over dt. This is an exact
 * rotation, so the field never changes a particle's speed.
 */
function turn(particles: Particle[], dt: number, field: Vector3): void {
  const strength = field.length();
  if (strength === 0) return;
  axis.copy(field).divideScalar(strength);
  for (const p of particles) p.velocity.applyAxisAngle(axis, -(p.charge / p.mass) * strength * dt);
}

/**
 * Advance the system by dt. Mutates the particles. This is velocity Verlet, with
 * the magnetic rotation split into two halves around the position update.
 */
export function step(particles: Particle[], dt: number, params: PhysicsParams): void {
  const kick = (acc: Vector3[]) => {
    particles.forEach((p, i) => p.velocity.addScaledVector(acc[i], 0.5 * dt));
  };

  kick(computeAccelerations(particles, params));
  const { magneticField } = params;
  if (magneticField) turn(particles, 0.5 * dt, magneticField);
  for (const p of particles) p.position.addScaledVector(p.velocity, dt);
  if (magneticField) turn(particles, 0.5 * dt, magneticField);
  kick(computeAccelerations(particles, params));
}

export function kineticEnergy(particles: Particle[]): number {
  return particles.reduce((sum, p) => sum + 0.5 * p.mass * p.velocity.lengthSq(), 0);
}

export function potentialEnergy(particles: Particle[], { k, softening, electricField, trap }: PhysicsParams): number {
  let total = 0;
  for (const p of particles) {
    if (p.tether) total += 0.5 * p.tether.stiffness * p.position.distanceToSquared(p.tether.home);
  }
  const exposed = particles.filter((p) => !p.tether);
  if (electricField) {
    for (const p of exposed) total -= p.charge * electricField.dot(p.position);
  }
  if (trap) {
    for (const p of exposed) {
      const { x, y, z } = offset.subVectors(p.position, trap.center);
      total += 0.5 * p.charge * trap.strength * (TRAP_SHAPE.x * x * x + TRAP_SHAPE.y * y * y + TRAP_SHAPE.z * z * z);
    }
  }
  for (let i = 0; i < particles.length; i++) {
    for (let j = i + 1; j < particles.length; j++) {
      const a = particles[i];
      const b = particles[j];
      const r = Math.sqrt(a.position.distanceToSquared(b.position) + softening * softening);
      total += (k * a.charge * b.charge) / r;
    }
  }
  return total;
}

/** Whether a positive and a negative charge are closer than `distance`. */
export function oppositeChargesMeet(particles: Particle[], distance: number): boolean {
  for (let i = 0; i < particles.length; i++) {
    for (let j = i + 1; j < particles.length; j++) {
      const a = particles[i];
      const b = particles[j];
      if (a.charge * b.charge < 0 && a.position.distanceTo(b.position) < distance) return true;
    }
  }
  return false;
}

/** Charges further than this from the centre of mass may have escaped. */
export const ESCAPE_RADIUS = 5;

/**
 * Energy of one particle, measured from the centre of mass: its kinetic energy plus
 * half of the potential energy of each pair it is in. Positive means the pull of
 * the others cannot hold it. Exact when the particles leave symmetrically, and a
 * good guide otherwise.
 */
export function escapeEnergy(particles: Particle[], index: number, { k, softening }: PhysicsParams): number {
  const mass = particles.reduce((sum, p) => sum + p.mass, 0);
  const drift = new Vector3();
  for (const p of particles) drift.addScaledVector(p.velocity, p.mass / mass);

  const me = particles[index];
  let energy = 0.5 * me.mass * me.velocity.distanceToSquared(drift);
  particles.forEach((other, j) => {
    if (j === index) return;
    const r = Math.sqrt(me.position.distanceToSquared(other.position) + softening * softening);
    energy += (0.5 * k * me.charge * other.charge) / r;
  });
  return energy;
}

/** The speed an escaping particle settles at, far away, relative to the centre of mass. */
export function escapeSpeed(particles: Particle[], index: number, params: PhysicsParams): number {
  return Math.sqrt((2 * Math.max(escapeEnergy(particles, index, params), 0)) / particles[index].mass);
}

/**
 * Whether a particle is far from the centre of mass, moving away from it, and has
 * more energy than the pull of the others can take back: it will never return.
 */
export function hasEscaped(particles: Particle[], index: number, params: PhysicsParams): boolean {
  const mass = particles.reduce((sum, p) => sum + p.mass, 0);
  const centre = new Vector3();
  const drift = new Vector3();
  for (const p of particles) {
    centre.addScaledVector(p.position, p.mass / mass);
    drift.addScaledVector(p.velocity, p.mass / mass);
  }
  const away = particles[index].position.clone().sub(centre);
  const moving = particles[index].velocity.clone().sub(drift);
  return away.length() > ESCAPE_RADIUS && away.dot(moving) > 0 && escapeEnergy(particles, index, params) > 0;
}

export function totalEnergy(particles: Particle[], params: PhysicsParams): number {
  return kineticEnergy(particles) + potentialEnergy(particles, params);
}

export function totalMomentum(particles: Particle[]): Vector3 {
  const total = new Vector3();
  for (const p of particles) total.addScaledVector(p.velocity, p.mass);
  return total;
}
