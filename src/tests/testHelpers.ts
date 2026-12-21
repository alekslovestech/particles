import { Vector3 } from 'three';
import { expect } from 'vitest';
import { step, totalEnergy, totalMomentum, type Particle, type PhysicsParams } from '../physics';
import { PARABOLA_TRAP } from '../presets/electricPresets';
import { CONFIG, ELECTRIC_SETTINGS_BY_PRESET, MAGNETIC_SETTINGS_BY_PRESET, PRESET_BUILDERS, type PresetName } from '../presets';

export const params = { k: CONFIG.k, softening: CONFIG.softening };

export function run(particles: Particle[], duration: number, each?: () => void, physics: PhysicsParams = params): void {
  for (let i = 0; i < Math.round(duration / CONFIG.dt); i++) {
    step(particles, CONFIG.dt, physics);
    each?.();
  }
}

export function expectConservation(name: PresetName): void {
  const field = MAGNETIC_SETTINGS_BY_PRESET[name];
  // Every preset is checked with the electric force between charges switched on.
  const particles = PRESET_BUILDERS[name](params);
  let worst = 0;
  const magneticField = new Vector3();
  if (field) magneticField[field.axis] = field.strength;
  const eSetting = ELECTRIC_SETTINGS_BY_PRESET[name];
  const electricField = new Vector3();
  if (eSetting) electricField[eSetting.axis] = eSetting.strength;
  const trap = name === 'parabola' || name === 'anchored' ? PARABOLA_TRAP : undefined;
  const full = { ...params, magneticField, electricField, trap };
  const initial = totalEnergy(particles, full);
  run(particles, 30, () => {
    worst = Math.max(worst, Math.abs(totalEnergy(particles, full) - initial));
  }, full);

  // An external field pushes on the system, so momentum is only conserved without one.
  if (!field && !eSetting) for (const component of totalMomentum(particles)) expect(component).toBeCloseTo(0, 9);
  expect(worst / Math.abs(initial)).toBeLessThan(0.02);
}
