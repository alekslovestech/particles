import { Vector3 } from 'three';
import { describe, expect, it, vi } from 'vitest';
import { computeAccelerations, escapeSpeed, hasEscaped, oppositeChargesMeet, step, type Particle } from '../physics';
import { ELECTRIC_BUILDERS } from '../presets/electricPresets';
import { MAGNETIC_BUILDERS } from '../presets/magneticPresets';
import { expectConservation, params, run } from './testHelpers';
import { ADJUSTMENT_BY_PRESET, CONFIG, outline, PRESET_BUILDERS, startPreset, type PresetName } from '../presets';

// The long runs take many small steps.
vi.setConfig({ testTimeout: 60_000 });

const plain = (Object.keys(PRESET_BUILDERS) as PresetName[]).filter(
  (name) => !(name in ELECTRIC_BUILDERS) && !(name in MAGNETIC_BUILDERS),
);

function pair(q1: number, q2: number): Particle[] {
  return [
    { charge: q1, mass: 1, position: new Vector3(-1, 0, 0), velocity: new Vector3() },
    { charge: q2, mass: 1, position: new Vector3(1, 0, 0), velocity: new Vector3() },
  ];
}

describe.each(plain)('preset "%s" over 30 time units', (name) => {
  it('conserves momentum and energy', () => expectConservation(name));
});

describe('forces', () => {
  it.each([
    [1, 1],
    [-1, -1],
  ])('same-sign charges (%i, %i) repel', (q1, q2) => {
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
    const acc = computeAccelerations(PRESET_BUILDERS.oscillating4(params), params);
    const sum = acc.reduce((s, a) => s.add(a), new Vector3());
    for (const component of sum) expect(component).toBeCloseTo(0, 12);
  });

  it('stay finite when two charges coincide', () => {
    const particles = pair(1, -1);
    particles[1].position.copy(particles[0].position);
    expect(computeAccelerations(particles, params).flatMap((a) => a.toArray()).every(Number.isFinite)).toBe(true);
  });
});

describe.each([
  ['orbit', 1],
  ['square', 0],
  ['square', 0.01],
] as const)('preset "%s" with adjustment %s', (name, amount) => {
  it('turns as a rigid shape at first', () => {
    const particles = startPreset(name, params, amount);
    const radius = particles[1].position.length();
    run(particles, 5, () => {
      for (const p of particles) expect(p.position.length()).toBeCloseTo(radius, 1);
    });
  });
});

describe('outline', () => {
  it.each([
    ['tetrahedron', 6],
    ['oscillating4', 0],
  ] as const)('of "%s" has %i edges of equal length', (name, count) => {
    const edges = outline(name, PRESET_BUILDERS[name](params));
    expect(edges).toHaveLength(count);
    const lengths = edges.map(([a, b]) => a.distanceTo(b));
    for (const length of lengths) expect(length).toBeCloseTo(lengths[0], 12);
  });
});

describe('preset "oscillating4"', () => {
  it('keeps each pair on its axis, taking turns on the inside', () => {
    const particles = PRESET_BUILDERS.oscillating4(params);
    let positivesInside = true;
    let swaps = 0;
    run(particles, 30, () => {
      const [p1, p2, n1, n2] = particles.map((p) => p.position);
      for (const off of [p1.y, p1.z, p2.y, p2.z, n1.x, n1.z, n2.x, n2.z]) {
        expect(Math.abs(off)).toBeLessThan(1e-6);
      }
      // The two pairs are never both near the centre.
      expect(Math.hypot(p1.x, n1.y)).toBeGreaterThan(0.5);
      if (Math.abs(p1.x) < Math.abs(n1.y) !== positivesInside) {
        positivesInside = !positivesInside;
        swaps++;
      }
    });
    expect(swaps).toBeGreaterThan(3);
  });
});

describe('preset "oscillating3"', () => {
  it('has the negative and the pair trade places without any two charges coming close', () => {
    const particles = PRESET_BUILDERS.oscillating3(params);
    const [p1, p2, n] = particles.map((p) => p.position);
    let pairWider = true;
    let swaps = 0;
    run(particles, 30, () => {
      const across = p1.distanceTo(p2);
      const toNegative = p1.distanceTo(n);
      expect(Math.min(across, toNegative)).toBeGreaterThan(1);
      if (across > toNegative !== pairWider) {
        pairWider = !pairWider;
        swaps++;
      }
      expect(Math.abs(p1.z) + Math.abs(p2.z) + Math.abs(n.z)).toBe(0);
    });
    expect(swaps).toBeGreaterThan(3);
  });
});

describe('preset "repel"', () => {
  it('pushes the charges apart for good, towards a steady speed', () => {
    const particles = PRESET_BUILDERS.repel(params);
    let gap = particles[0].position.distanceTo(particles[1].position);
    run(particles, 30, () => {
      const next = particles[0].position.distanceTo(particles[1].position);
      expect(next).toBeGreaterThanOrEqual(gap);
      gap = next;
    });
    expect(gap).toBeGreaterThan(20);
    // Energy 1/2 shared between two equal speeds: v = sqrt(k / 2) at infinity.
    expect(particles[1].velocity.length()).toBeCloseTo(Math.sqrt(params.k / 2), 1);
  });
});

describe('preset "attract"', () => {
  it('brings the charges together along the line joining them, until they meet', () => {
    const particles = PRESET_BUILDERS.attract(params);
    expect(oppositeChargesMeet(particles, params.softening)).toBe(false);
    let met = false;
    run(particles, 30, () => {
      met ||= oppositeChargesMeet(particles, params.softening);
    });
    expect(met).toBe(true);
    for (const p of particles) expect(Math.abs(p.position.y) + Math.abs(p.position.z)).toBe(0);
  });

  it('is not a meeting for charges of the same sign, or too far apart', () => {
    expect(oppositeChargesMeet(PRESET_BUILDERS.repel(params), 10)).toBe(false);
    expect(oppositeChargesMeet(PRESET_BUILDERS.attract(params), 1.9)).toBe(false);
    expect(oppositeChargesMeet(PRESET_BUILDERS.attract(params), 2.1)).toBe(true);
  });
});

describe('escape', () => {
  it('is reported for charges that fly apart for good, with the speed they settle at', () => {
    const particles = PRESET_BUILDERS.repel(params);
    expect(particles.some((_, i) => hasEscaped(particles, i, params))).toBe(false);
    const predicted = escapeSpeed(particles, 0, params);
    // The softening trims the starting energy a little, so this is just under sqrt(k / 2).
    expect(predicted).toBeCloseTo(Math.sqrt(params.k / 2), 2);
    run(particles, 30, undefined);
    expect(particles.map((_, i) => hasEscaped(particles, i, params))).toEqual([true, true]);
    expect(particles[0].velocity.length()).toBeCloseTo(predicted, 1);
  });

  it.each(['oscillating3', 'oscillating4', 'attract', 'orbit'] as const)('is never reported for "%s"', (name) => {
    const particles = PRESET_BUILDERS[name](params);
    run(particles, 30, () => {
      expect(particles.some((_, i) => hasEscaped(particles, i, params))).toBe(false);
    });
  });

  it('needs the charge to be moving outward', () => {
    const particles = PRESET_BUILDERS.repel(params);
    particles[0].position.set(-50, 0, 0);
    particles[0].velocity.set(5, 0, 0);
    expect(hasEscaped(particles, 0, params)).toBe(false);
    particles[0].velocity.set(-5, 0, 0);
    expect(hasEscaped(particles, 0, params)).toBe(true);
  });
});

describe('spinning square', () => {
  const spread = (particles: Particle[]) => {
    const radii = particles.map((p) => p.position.length());
    return Math.max(...radii) - Math.min(...radii);
  };

  it('stays a rigid square for as long as it is perfectly balanced', () => {
    const particles = PRESET_BUILDERS.square(params);
    run(particles, 60, () => expect(spread(particles)).toBeLessThan(0.01));
  });

  it('breaks up once a corner is nudged', () => {
    const particles = startPreset('square', params, 0.01);
    run(particles, 30);
    expect(spread(particles)).toBeGreaterThan(1);
  });

  it('is the balanced square when the nudge is 0, and moves only the first charge otherwise', () => {
    const design = PRESET_BUILDERS.square(params);
    const same = startPreset('square', params, 0);
    const nudged = startPreset('square', params, 0.01);
    design.forEach((p, i) => {
      expect(same[i].position.distanceTo(p.position)).toBe(0);
      expect(nudged[i].velocity.distanceTo(p.velocity)).toBe(0);
      expect(nudged[i].position.distanceTo(p.position)).toBeCloseTo(i === 0 ? 0.01 : 0, 12);
    });
  });

  it('breaks later for a smaller nudge, but still breaks', () => {
    const timeToBreak = (nudge: number) => {
      const particles = startPreset('square', params, nudge);
      for (let t = 0; t < 150; t += CONFIG.dt) {
        step(particles, CONFIG.dt, params);
        if (spread(particles) > 0.5) return t;
      }
      return Infinity;
    };
    const big = timeToBreak(0.01);
    const small = timeToBreak(0.0001);
    expect(big).toBeLessThan(small);
    expect(small).toBeLessThan(150);
  });
});

describe('launch speed of the orbit', () => {
  const apart = (particles: Particle[]) => particles[0].position.distanceTo(particles[1].position);

  it('lists the design first, and no negative amount', () => {
    for (const { effect, variants } of Object.values(ADJUSTMENT_BY_PRESET)) {
      expect(variants[0]).toBe(effect === 'scaleVelocities' ? 1 : 0);
      for (const v of variants) expect(v).toBeGreaterThanOrEqual(0);
    }
  });

  it('is offered for the orbit and the square only among the plain presets', () => {
    expect(plain.filter((name) => name in ADJUSTMENT_BY_PRESET)).toEqual(['orbit', 'square']);
  });

  it('at 1 is the circular orbit, and scales the velocities otherwise', () => {
    const design = PRESET_BUILDERS.orbit(params);
    const same = startPreset('orbit', params, 1);
    const half = startPreset('orbit', params, 0.5);
    design.forEach((p, i) => {
      expect(same[i].velocity.distanceTo(p.velocity)).toBe(0);
      expect(half[i].velocity.length()).toBeCloseTo(p.velocity.length() / 2, 12);
    });
  });

  it('leaves presets without the control alone', () => {
    const design = PRESET_BUILDERS.repel(params);
    expect(startPreset('repel', params, 0.5).map((p) => p.velocity.length())).toEqual(design.map((p) => p.velocity.length()));
  });

  it('gives a wider or narrower ellipse when it is faster or slower', () => {
    const gap = (launch: number) => {
      const particles = startPreset('orbit', params, launch);
      let min = Infinity;
      let max = 0;
      run(particles, 30, () => {
        min = Math.min(min, apart(particles));
        max = Math.max(max, apart(particles));
      });
      return { min, max };
    };
    expect(gap(1).max - gap(1).min).toBeLessThan(0.05);
    expect(gap(1.2).max).toBeGreaterThan(2.5);
    expect(gap(0.8).min).toBeLessThan(1.5);
  });

  it('lets the charges escape when fast enough', () => {
    const particles = startPreset('orbit', params, 1.5);
    run(particles, 60, undefined);
    expect(particles.some((_, i) => hasEscaped(particles, i, params))).toBe(true);
  });

  it('falls straight in from rest', () => {
    const particles = startPreset('orbit', params, 0);
    let met = false;
    run(particles, 30, () => {
      met ||= oppositeChargesMeet(particles, params.softening);
    });
    expect(met).toBe(true);
  });
});
