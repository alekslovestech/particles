import { describe, expect, it, vi } from 'vitest';
import { computeAccelerations, step, totalEnergy, totalMomentum, type Particle } from './physics';
import { CONFIG, outline, PRESETS, type PresetName } from './presets';

const params = { k: CONFIG.k, softening: CONFIG.softening };
// The long runs take many small steps.
vi.setConfig({ testTimeout: 60_000 });

function pair(q1: number, q2: number): Particle[] {
  return [
    { charge: q1, mass: 1, position: [-1, 0, 0], velocity: [0, 0, 0] },
    { charge: q2, mass: 1, position: [1, 0, 0], velocity: [0, 0, 0] },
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
    expect(left[0]).toBeLessThan(0);
    expect(right[0]).toBeGreaterThan(0);
  });

  it('opposite charges attract', () => {
    const [left, right] = computeAccelerations(pair(1, -1), params);
    expect(left[0]).toBeGreaterThan(0);
    expect(right[0]).toBeLessThan(0);
  });

  it('follows the inverse square law when softening is zero', () => {
    const [left] = computeAccelerations(pair(1, 1), { k: 3, softening: 0 });
    expect(left[0]).toBeCloseTo(-3 / 2 ** 2, 12);
  });

  it('are equal and opposite, summing to zero', () => {
    const acc = computeAccelerations(PRESETS.nudge(params), params);
    for (let axis = 0; axis < 3; axis++) {
      expect(acc.reduce((s, a) => s + a[axis], 0)).toBeCloseTo(0, 12);
    }
  });

  it('stay finite when two charges coincide', () => {
    const particles = pair(1, -1);
    particles[1].position = [-1, 0, 0];
    expect(computeAccelerations(particles, params).flat().every(Number.isFinite)).toBe(true);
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
    const radius = Math.hypot(...particles[1].position);
    run(particles, 5, () => {
      for (const p of particles) expect(Math.hypot(...p.position)).toBeCloseTo(radius, 1);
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
    const lengths = edges.map(([a, b]) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]));
    for (const length of lengths) expect(length).toBeCloseTo(lengths[0], 12);
  });
});

describe('preset "rest"', () => {
  it('keeps positives on X and negatives on Y while passing through the centre', () => {
    const particles = PRESETS.rest(params);
    let crossed = false;
    run(particles, 15, () => {
      const [p1, p2, n1, n2] = particles.map((p) => p.position);
      crossed ||= p1[0] < 0;
      for (const off of [p1[1], p1[2], p2[1], p2[2], n1[0], n1[2], n2[0], n2[2]]) {
        expect(Math.abs(off)).toBeLessThan(1e-6);
      }
    });
    expect(crossed).toBe(true);
  });
});
