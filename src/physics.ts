import { Vector3 } from 'three';

export interface Particle {
  charge: number;
  mass: number;
  position: Vector3;
  velocity: Vector3;
}

export interface PhysicsParams {
  /** Coulomb constant. */
  k: number;
  /** Softening length: keeps the force finite when two charges meet. */
  softening: number;
  /** Uniform external magnetic field; none if left out. */
  magneticField?: Vector3;
}

/** Scratch vector, reused so that the pair loop does not allocate. */
const offset = new Vector3();

/** Acceleration of every particle due to all the others. */
export function computeAccelerations(particles: Particle[], { k, softening }: PhysicsParams): Vector3[] {
  const acc = particles.map(() => new Vector3());

  for (let i = 0; i < particles.length; i++) {
    for (let j = i + 1; j < particles.length; j++) {
      const a = particles[i];
      const b = particles[j];
      offset.subVectors(a.position, b.position);
      const r2 = offset.lengthSq() + softening * softening;
      // Positive for like charges (repel), negative for opposite charges (attract).
      const s = (k * a.charge * b.charge) / (r2 * Math.sqrt(r2));

      acc[i].addScaledVector(offset, s / a.mass);
      acc[j].addScaledVector(offset, -s / b.mass);
    }
  }
  return acc;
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

export function potentialEnergy(particles: Particle[], { k, softening }: PhysicsParams): number {
  let total = 0;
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

export function totalEnergy(particles: Particle[], params: PhysicsParams): number {
  return kineticEnergy(particles) + potentialEnergy(particles, params);
}

export function totalMomentum(particles: Particle[]): Vector3 {
  const total = new Vector3();
  for (const p of particles) total.addScaledVector(p.velocity, p.mass);
  return total;
}
