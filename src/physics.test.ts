import { Vector3 } from 'three';
import { describe, expect, it, vi } from 'vitest';
import { computeAccelerations, step, totalEnergy, totalMomentum, type Particle, type PhysicsParams } from './physics';
import { PARABOLA_TRAP } from './electricPresets';
import { CONFIG, outline, PRESET_ELECTRIC_FIELDS, PRESET_FIELDS, PRESETS, type PresetName } from './presets';

const params = { k: CONFIG.k, softening: CONFIG.softening };
// The long runs take many small steps.
vi.setConfig({ testTimeout: 60_000 });

function pair(q1: number, q2: number): Particle[] {
  return [
    { charge: q1, mass: 1, position: new Vector3(-1, 0, 0), velocity: new Vector3() },
    { charge: q2, mass: 1, position: new Vector3(1, 0, 0), velocity: new Vector3() },
  ];
}

function run(particles: Particle[], duration: number, each?: () => void, physics: PhysicsParams = params): void {
  for (let i = 0; i < Math.round(duration / CONFIG.dt); i++) {
    step(particles, CONFIG.dt, physics);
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
    const field = PRESET_FIELDS[name];
    // Magnetic demos with several charges are checked with the electric force switched on.
    const physics = params;
    const particles = PRESETS[name](physics);
    let worst = 0;
    const magneticField = new Vector3();
    if (field) magneticField[field.axis] = field.strength;
    const eSetting = PRESET_ELECTRIC_FIELDS[name];
    const electricField = new Vector3();
    if (eSetting) electricField[eSetting.axis] = eSetting.strength;
    const trap = name === 'parabola' || name === 'anchored' ? PARABOLA_TRAP : undefined;
    const full = { ...physics, magneticField, electricField, trap };
    const initial = totalEnergy(particles, full);
    run(particles, 30, () => {
      worst = Math.max(worst, Math.abs(totalEnergy(particles, full) - initial));
    }, full);

    // An external field pushes on the system, so momentum is only conserved without one.
    if (!field && !eSetting) for (const component of totalMomentum(particles)) expect(component).toBeCloseTo(0, 9);
    expect(worst / Math.abs(initial)).toBeLessThan(0.02);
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

describe('magnetic field', () => {
  const physics = { k: 0, softening: 0.15, magneticField: new Vector3(0, 0, 2) };
  const moving = (charge: number): Particle[] => [
    { charge, mass: 1, position: new Vector3(), velocity: new Vector3(1, 0, 0.5) },
  ];

  it.each([1, -1])('turns a charge of %i the right way without changing its speed', (charge) => {
    const particles = moving(charge);
    // A quarter turn takes (π / 2) / (|q| B / m).
    const steps = 4000;
    for (let i = 0; i < steps; i++) step(particles, Math.PI / 4 / steps, physics);
    const { velocity, position } = particles[0];
    // q v × B points to -Y for a positive charge moving along +X in a +Z field.
    expect(velocity.x).toBeCloseTo(0, 9);
    expect(velocity.y).toBeCloseTo(-charge, 9);
    expect(velocity.z).toBeCloseTo(0.5, 12);
    // Radius of the circle is m v / (|q| B).
    expect(position.x).toBeCloseTo(0.5, 6);
    expect(position.y).toBeCloseTo(-0.5 * charge, 6);
  });
});

describe('preset "parabola"', () => {
  it('swings back and forth along the same parabola', () => {
    const particles = PRESETS.parabola(params);
    const { position } = particles[0];
    let left = 0;
    let right = 0;
    run(particles, 30, () => {
      left = Math.min(left, position.x);
      right = Math.max(right, position.x);
      expect(position.y).toBeCloseTo(2 - 4 * position.x ** 2, 4);
    }, { ...params, k: 0, trap: PARABOLA_TRAP });
    expect(left).toBeCloseTo(-1, 4);
    expect(right).toBeCloseTo(1, 4);
  });
});

describe('preset "anchored"', () => {
  it('keeps the base charges near home and the swinging charge close to its parabola', () => {
    const particles = PRESETS.anchored(params);
    const [swinger, ...base] = particles;
    let wander = 0;
    let width = 0;
    let offCurve = 0;
    run(particles, 30, () => {
      for (const p of base) wander = Math.max(wander, p.position.distanceTo(p.tether!.home));
      const { x, y } = swinger.position;
      width = Math.max(width, Math.abs(x));
      offCurve = Math.max(offCurve, Math.abs(y - (2 - 4 * x * x)));
    }, { ...params, trap: PARABOLA_TRAP });
    expect(wander).toBeLessThan(1);
    expect(width).toBeLessThan(1.05);
    expect(offCurve).toBeLessThan(0.2);
  });
});

describe('preset "opposite"', () => {
  it('keeps the two charges circling each other', () => {
    const particles = PRESETS.opposite(params);
    run(particles, 40, () => {
      const [a, b] = particles;
      expect(a.position.distanceTo(b.position)).toBeCloseTo(1, 1);
      expect(a.position.length()).toBeLessThan(1.5);
    }, { ...params, magneticField: new Vector3(0, 0, 1) });
  });
});

describe('preset "trap"', () => {
  const distances = (magnetic: number) => {
    const particles = PRESETS.trap(params);
    run(particles, 40, undefined, { ...params, magneticField: new Vector3(0, 0, magnetic) });
    return particles.map((p) => p.position.length());
  };

  it('holds the charges together with the field', () => {
    for (const r of distances(3)) expect(r).toBeLessThan(1.5);
  });

  it('lets them fly apart without it', () => {
    for (const r of distances(0)) expect(r).toBeGreaterThan(5);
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
