import { Vector3 } from 'three';
import { describe, expect, it, vi } from 'vitest';
import { step, type Particle } from '../physics';
import { MAGNETIC_BUILDERS, type MagneticPresetName } from '../presets/magneticPresets';
import { expectConservation, params, run } from './testHelpers';
import { PRESET_BUILDERS } from '../presets';

// The long runs take many small steps.
vi.setConfig({ testTimeout: 60_000 });

describe.each(Object.keys(MAGNETIC_BUILDERS) as MagneticPresetName[])('preset "%s" over 30 time units', (name) => {
  it('conserves momentum and energy', () => expectConservation(name));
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

describe('preset "opposite"', () => {
  it('keeps the two charges circling each other', () => {
    const particles = PRESET_BUILDERS.opposite(params);
    run(particles, 40, () => {
      const [a, b] = particles;
      expect(a.position.distanceTo(b.position)).toBeCloseTo(1, 1);
      expect(a.position.length()).toBeLessThan(1.5);
    }, { ...params, magneticField: new Vector3(0, 0, 1) });
  });
});

describe('preset "trap"', () => {
  const distances = (magnetic: number) => {
    const particles = PRESET_BUILDERS.trap(params);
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
