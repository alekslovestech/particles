import { Vector3 } from 'three';
import { ELECTRIC_SETTINGS, ELECTRIC_BUILDERS, type ElectricPresetName } from './electricPresets';
import { MAGNETIC_SETTINGS, MAGNETIC_BUILDERS, type FieldSetting, type MagneticPresetName } from './magneticPresets';
import type { Particle, PhysicsParams } from '../physics';
import { PLAIN_ADJUSTMENTS, PLAIN_BUILDERS, PLAIN_PLAYBACK_SPEEDS, type Adjustment, type PlainPresetName } from './plainPresets';
import { CONFIG } from './presetBase';

export { CONFIG };
export type { Adjustment };

export type PresetName = PlainPresetName | MagneticPresetName | ElectricPresetName;

/** What the user can change about how a preset starts. Presets not listed have nothing. */
export const ADJUSTMENT_BY_PRESET: Partial<Record<PresetName, Adjustment>> = PLAIN_ADJUSTMENTS;

/** Playback speed that a preset starts with. Presets not listed start at CONFIG.speed. */
export const PLAYBACK_SPEED_BY_PRESET: Partial<Record<PresetName, number>> = PLAIN_PLAYBACK_SPEEDS;

/** Electric field that a preset starts with. Presets not listed have none. */
export const ELECTRIC_SETTINGS_BY_PRESET: Partial<Record<PresetName, FieldSetting>> = ELECTRIC_SETTINGS;

/** Magnetic field that a preset starts with. Presets not listed have none. */
export const MAGNETIC_SETTINGS_BY_PRESET: Partial<Record<PresetName, FieldSetting>> = MAGNETIC_SETTINGS;

/** Edges of the starting shape, for presets that have one worth drawing. */
export function outline(name: PresetName, particles: Particle[]): [Vector3, Vector3][] {
  if (name !== 'tetrahedron') return [];

  const distance = (a: Particle, b: Particle) => a.position.distanceTo(b.position);
  // On a regular tetrahedron, the edges join the closest corners.
  const shortest = Math.min(...particles.slice(1).map((p) => distance(particles[0], p)));

  const edges: [Vector3, Vector3][] = [];
  particles.forEach((a, i) => {
    for (const b of particles.slice(i + 1)) {
      if (distance(a, b) < shortest * 1.001) {
        edges.push([a.position.clone(), b.position.clone()]);
      }
    }
  });
  return edges;
}

/** Presets get the current constants, so that orbital speeds can match them. */
export const PRESET_BUILDERS: Record<PresetName, (params: PhysicsParams) => Particle[]> = {
  ...PLAIN_BUILDERS,
  ...MAGNETIC_BUILDERS,
  ...ELECTRIC_BUILDERS,
};

/**
 * The particles of a preset as it starts. `amount` is for the presets that have an
 * adjustment, and defaults to its first variant, the preset as designed.
 */
export function startPreset(name: PresetName, params: PhysicsParams, amount?: number): Particle[] {
  const particles = PRESET_BUILDERS[name](params);
  const adjustment = ADJUSTMENT_BY_PRESET[name];
  if (!adjustment) return particles;

  const value = amount ?? adjustment.variants[0];
  if (adjustment.kind === 'launch') for (const p of particles) p.velocity.multiplyScalar(value);
  else particles[0].position.x += value;
  return particles;
}
