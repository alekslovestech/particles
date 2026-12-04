import { Vector3 } from 'three';
import { describe, expect, it, vi } from 'vitest';
import { computeAccelerations, step, totalEnergy, totalMomentum, type Particle } from './physics';
import { CONFIG, outline, PRESETS, type PresetName } from './presets';

const params = { k: CONFIG.k, softening: CONFIG.softening };
// The long runs take many small steps.
vi.setConfig({ testTimeout: 60_000 });

function pair(q1: number, q2: number): Particle[] {
  return [
    { charge: q1, mass: 1, position: new Vector3(-1, 0, 0), velocity: new Vector3() },
    { charge: q2, mass: 1, position: new Vector3(1, 0, 0), velocity: new Vector3() },
  ];
}

function run(particles: Particle[], duration: number, each?: () => void): void {
  for (let i = 0; i < Math.round(duration / CONFIG.dt); i++) {
    step(particles, CONFIG.dt, params);
    each?.();
  }
}

describe('forces', () => {
  it.each([
    [1, 1],
    [-1, -1],
  ])('like charges (%i, %i) repel', (q1, q2) => {
    const [left, right] = computeAccelerations(pair(q1, q2), params);
    expect(left.x).toBeLessThan(0);
    expect(right.x).toBeGreaterThan(0);
  });

  it('opposite charges attract', () => {
    const [left, right] = computeAccelerations(pair(1, -1), params);
    expect(left.x).toBeGreaterThan(0);
    expect(right.x).toBeLessThan(0);
  });

  it('follows the inverse square law when softening is zero', () => {
    const [left] = computeAccelerations(pair(1, 1), { k: 3, softening: 0 });
    expect(left.x).toBeCloseTo(-3 / 2 ** 2, 12);
  });

  it('are equal and opposite, summing to zero', () => {
    const acc = computeAccelerations(PRESETS.nudge(params), params);
    const sum = acc.reduce((s, a) => s.add(a), new Vector3());
    for (const component of sum) expect(component).toBeCloseTo(0, 12);
  });

  it('stay finite when two charges coincide', () => {
    const particles = pair(1, -1);
    particles[1].position.copy(particles[0].position);
    expect(computeAccelerations(particles, params).flatMap((a) => a.toArray()).every(Number.isFinite)).toBe(true);
  });
});

describe.each(Object.keys(PRESETS) as PresetName[])('preset "%s" over 30 time units', (name) => {
  it('conserves momentum and energy', () => {
    const particles = PRESETS[name](params);
    const energy = totalEnergy(particles, params);
    let worst = 0;
    run(particles, 30, () => {
      worst = Math.max(worst, Math.abs(totalEnergy(particles, params) - energy));
    });

    for (const component of totalMomentum(particles)) expect(component).toBeCloseTo(0, 9);
    expect(worst / Math.abs(energy)).toBeLessThan(0.02);
  });
});

describe.each(['orbit', 'square'] as const)('preset "%s"', (name) => {
  it('turns as a rigid shape at first', () => {
    const particles = PRESETS[name](params);
    const radius = particles[1].position.length();
    run(particles, 5, () => {
      for (const p of particles) expect(p.position.length()).toBeCloseTo(radius, 1);
    });
  });
});

describe('outline', () => {
  it.each([
    ['tetrahedron', 6],
    ['cube', 12],
    ['octahedron', 12],
    ['rest', 0],
  ] as const)('of "%s" has %i edges of equal length', (name, count) => {
    const edges = outline(name, PRESETS[name](params));
    expect(edges).toHaveLength(count);
    const lengths = edges.map(([a, b]) => a.distanceTo(b));
    for (const length of lengths) expect(length).toBeCloseTo(lengths[0], 12);
  });
});

describe('preset "rest"', () => {
  it('keeps positives on X and negatives on Y while passing through the centre', () => {
    const particles = PRESETS.rest(params);
    let crossed = false;
    run(particles, 15, () => {
      const [p1, p2, n1, n2] = particles.map((p) => p.position);
      crossed ||= p1.x < 0;
      for (const off of [p1.y, p1.z, p2.y, p2.z, n1.x, n1.z, n2.x, n2.z]) {
        expect(Math.abs(off)).toBeLessThan(1e-6);
      }
    });
    expect(crossed).toBe(true);
  });
});
