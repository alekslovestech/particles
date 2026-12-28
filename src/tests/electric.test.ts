import { Vector3 } from 'three';
import { describe, expect, it, vi } from 'vitest';
import { accelerationParts, computeAccelerations } from '../physics';
import { ELECTRIC_BUILDERS, PARABOLA_TRAP, type ElectricPresetName } from '../presets/electricPresets';
import { expectConservation, params, run } from './testHelpers';
import { PRESET_BUILDERS } from '../presets';

// The long runs take many small steps.
vi.setConfig({ testTimeout: 60_000 });

describe.each(Object.keys(ELECTRIC_BUILDERS) as ElectricPresetName[])('preset "%s" over 30 time units', (name) => {
  it('conserves momentum and energy', () => expectConservation(name));
});

describe('preset "parabola"', () => {
  it('swings back and forth along the same parabola', () => {
    const particles = PRESET_BUILDERS.parabola(params);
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
    const particles = PRESET_BUILDERS.anchored(params);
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

describe('preset "dipole"', () => {
  const field = new Vector3(0, -0.11, 0);

  it('stays bound for a long time without the charges meeting', () => {
    const particles = PRESET_BUILDERS.dipole(params);
    let closest = Infinity;
    let widest = 0;
    run(particles, 100, () => {
      const separation = particles[0].position.distanceTo(particles[1].position);
      closest = Math.min(closest, separation);
      widest = Math.max(widest, separation);
    }, { ...params, electricField: field });
    expect(closest).toBeGreaterThan(0.25);
    expect(widest).toBeLessThan(3);
    // The orbit changes shape, so the separation does not stay at its starting value.
    expect(widest - closest).toBeGreaterThan(0.5);
  });

  it('is pulled apart by a stronger field', () => {
    const particles = PRESET_BUILDERS.dipole(params);
    run(particles, 100, undefined, { ...params, electricField: new Vector3(0, -0.2, 0) });
    expect(particles[0].position.distanceTo(particles[1].position)).toBeGreaterThan(8);
  });
});

describe('acceleration parts', () => {
  const field = new Vector3(0, -0.5, 0);

  it('add up to the whole acceleration', () => {
    for (const name of ['dipole', 'anchored'] as const) {
      const particles = PRESET_BUILDERS[name](params);
      const physics = name === 'anchored' ? { ...params, trap: PARABOLA_TRAP } : { ...params, electricField: field };
      const { field: f, charges, spring } = accelerationParts(particles, physics);
      computeAccelerations(particles, physics).forEach((total, i) => {
        const sum = new Vector3().add(f[i]).add(charges[i]).add(spring[i]);
        expect(sum.distanceTo(total)).toBeCloseTo(0, 12);
      });
    }
  });

  it('keep the field and the charges apart', () => {
    const particles = PRESET_BUILDERS.dipole(params);
    const noField = accelerationParts(particles, params);
    const noCharges = accelerationParts(particles, { ...params, k: 0, electricField: field });
    for (const a of [...noField.field, ...noCharges.charges, ...noField.spring]) expect(a.length()).toBe(0);
    expect(noField.charges[0].length()).toBeGreaterThan(0);
    // Each charge is pushed along or against the field, according to its sign.
    expect(noCharges.field[0].y).toBeCloseTo(-0.5, 12);
    expect(noCharges.field[1].y).toBeCloseTo(0.5, 12);
  });

  it('leave the tethered charges out of the field and the swinging charge out of the spring', () => {
    const particles = PRESET_BUILDERS.anchored(params);
    const { field: f, spring } = accelerationParts(particles, { ...params, trap: PARABOLA_TRAP });
    expect(f[0].length()).toBeGreaterThan(0);
    expect(spring[0].length()).toBe(0);
    for (const i of [1, 2]) {
      expect(f[i].length()).toBe(0);
      expect(spring[i].length()).toBeGreaterThan(0);
    }
  });
});

describe('preset "xmas"', () => {
  it('has equal numbers of both signs and keeps its shape', () => {
    const particles = PRESET_BUILDERS.xmas(params);
    expect(particles.reduce((sum, p) => sum + p.charge, 0)).toBe(0);
    let wander = 0;
    run(particles, 10, () => {
      for (const p of particles) wander = Math.max(wander, p.position.distanceTo(p.tether!.home));
    }, params);
    expect(wander).toBeLessThan(0.3);
  });
});
