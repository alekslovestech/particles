/**
 * How fast simulation time is played back. This never changes the physics: every
 * step uses the same dt, and only the real time spent showing a step varies.
 */
import { step, type Particle, type PhysicsParams } from './physics';

export const SLOW_MOTION = {
  /** Slow motion starts when any two charges are closer than this. */
  radius: 1,
  /** Slowest playback, as a fraction of the normal speed. */
  minRate: 0.1,
};

/** Playback rate (minRate to 1), falling with the distance of the closest pair. */
export function slowMotionRate(particles: Particle[]): number {
  let closest = Infinity;
  for (let i = 0; i < particles.length; i++) {
    for (let j = i + 1; j < particles.length; j++) {
      const a = particles[i].position;
      const b = particles[j].position;
      closest = Math.min(closest, Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]));
    }
  }
  return Math.min(1, Math.max(SLOW_MOTION.minRate, closest / SLOW_MOTION.radius));
}

export interface PlaybackOptions {
  dt: number;
  /** Simulation time units per real second, outside slow motion. */
  speed: number;
  slowMotion: boolean;
}

/**
 * Take as many physics steps as fit into `budget` real seconds. The rate is
 * checked before every step, so a fast approach cannot skip past the slow zone.
 * Returns the unused real time, to be added to the next budget.
 */
export function advance(
  particles: Particle[],
  budget: number,
  params: PhysicsParams,
  { dt, speed, slowMotion }: PlaybackOptions,
  onStep: () => void,
): number {
  for (;;) {
    const rate = slowMotion ? slowMotionRate(particles) : 1;
    const cost = dt / (speed * rate);
    if (budget < cost) return budget;
    step(particles, dt, params);
    budget -= cost;
    onStep();
  }
}
