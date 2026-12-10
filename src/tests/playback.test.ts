import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import type { Particle } from '../physics';
import { advance, SLOW_MOTION, slowMotionRate } from '../playback';

const params = { k: 1, softening: 0.15 };

function pair(separation: number): Particle[] {
  return [
    { charge: 1, mass: 1, position: new Vector3(), velocity: new Vector3() },
    { charge: -1, mass: 1, position: new Vector3(separation, 0, 0), velocity: new Vector3() },
  ];
}

function stepsIn(particles: Particle[], seconds: number, slowMotion: boolean): number {
  let steps = 0;
  advance(particles, seconds, params, { dt: 0.001, speed: 1, slowMotion }, () => { steps++; });
  return steps;
}

describe('advance', () => {
  it('stops when the step callback asks, dropping the rest of the budget', () => {
    let steps = 0;
    const left = advance(pair(5), 1, params, { dt: 0.001, speed: 1, slowMotion: false }, () => ++steps === 10);
    expect(steps).toBe(10);
    expect(left).toBe(0);
  });
});

describe('slow motion', () => {
  it('depends on the closest pair and stays within its limits', () => {
    expect(slowMotionRate(pair(5))).toBe(1);
    expect(slowMotionRate(pair(SLOW_MOTION.radius / 2))).toBeCloseTo(0.5);
    expect(slowMotionRate(pair(0))).toBe(SLOW_MOTION.minRate);
  });

  it('takes fewer steps per real second when charges are close', () => {
    const normal = stepsIn(pair(0.5), 0.0505, false);
    const slowed = stepsIn(pair(0.5), 0.0505, true);
    expect(normal).toBe(50);
    expect(slowed).toBeLessThan(0.6 * normal);
  });

  it('follows the same trajectory, only slower', () => {
    const run = (slowMotion: boolean) => {
      const particles = pair(0.8);
      let steps = 0;
      while (steps < 500) {
        // A budget this small allows at most one step per call.
        advance(particles, 0.001 / (slowMotion ? slowMotionRate(particles) : 1) + 1e-12, params,
          { dt: 0.001, speed: 1, slowMotion }, () => { steps++; });
      }
      return particles;
    };
    expect(run(true)).toEqual(run(false));
  });
});
