import type { Vector3Tuple } from 'three';

export interface Particle {
  charge: number;
  mass: number;
  position: Vector3Tuple;
  velocity: Vector3Tuple;
}

export interface PhysicsParams {
  /** Coulomb constant. */
  k: number;
  /** Softening length: keeps the force finite when two charges meet. */
  softening: number;
}

/** Acceleration of every particle due to all the others. */
export function computeAccelerations(particles: Particle[], { k, softening }: PhysicsParams): Vector3Tuple[] {
  const acc: Vector3Tuple[] = particles.map(() => [0, 0, 0]);

  for (let i = 0; i < particles.length; i++) {
    for (let j = i + 1; j < particles.length; j++) {
      const a = particles[i];
      const b = particles[j];
      const dx = a.position[0] - b.position[0];
      const dy = a.position[1] - b.position[1];
      const dz = a.position[2] - b.position[2];
      const r2 = dx * dx + dy * dy + dz * dz + softening * softening;
      // Positive for like charges (repel), negative for opposite charges (attract).
      const s = (k * a.charge * b.charge) / (r2 * Math.sqrt(r2));
      const f: Vector3Tuple = [s * dx, s * dy, s * dz];

      for (let axis = 0; axis < 3; axis++) {
        acc[i][axis] += f[axis] / a.mass;
        acc[j][axis] -= f[axis] / b.mass;
      }
    }
  }
  return acc;
}

/** Advance the system by dt (velocity Verlet). Mutates the particles. */
export function step(particles: Particle[], dt: number, params: PhysicsParams): void {
  const kick = (acc: Vector3Tuple[]) => {
    particles.forEach((p, i) => {
      for (let axis = 0; axis < 3; axis++) p.velocity[axis] += 0.5 * dt * acc[i][axis];
    });
  };

  kick(computeAccelerations(particles, params));
  for (const p of particles) {
    for (let axis = 0; axis < 3; axis++) p.position[axis] += dt * p.velocity[axis];
  }
  kick(computeAccelerations(particles, params));
}

export function kineticEnergy(particles: Particle[]): number {
  return particles.reduce((sum, p) => {
    const [vx, vy, vz] = p.velocity;
    return sum + 0.5 * p.mass * (vx * vx + vy * vy + vz * vz);
  }, 0);
}

export function potentialEnergy(particles: Particle[], { k, softening }: PhysicsParams): number {
  let total = 0;
  for (let i = 0; i < particles.length; i++) {
    for (let j = i + 1; j < particles.length; j++) {
      const a = particles[i];
      const b = particles[j];
      const r = Math.hypot(
        a.position[0] - b.position[0],
        a.position[1] - b.position[1],
        a.position[2] - b.position[2],
        softening,
      );
      total += (k * a.charge * b.charge) / r;
    }
  }
  return total;
}

export function totalEnergy(particles: Particle[], params: PhysicsParams): number {
  return kineticEnergy(particles) + potentialEnergy(particles, params);
}

export function totalMomentum(particles: Particle[]): Vector3Tuple {
  const total: Vector3Tuple = [0, 0, 0];
  for (const p of particles) {
    for (let axis = 0; axis < 3; axis++) total[axis] += p.mass * p.velocity[axis];
  }
  return total;
}
