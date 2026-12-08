import { describe, expect, it, vi } from 'vitest';
import { ELECTRIC_PRESETS, PARABOLA_TRAP, type ElectricPresetName } from '../presets/electricPresets';
import { expectConservation, params, run } from './testHelpers';
import { PRESETS } from '../presets';

// The long runs take many small steps.
vi.setConfig({ testTimeout: 60_000 });

describe.each(Object.keys(ELECTRIC_PRESETS) as ElectricPresetName[])('preset "%s" over 30 time units', (name) => {
  it('conserves momentum and energy', () => expectConservation(name));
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
