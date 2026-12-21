import { Vector3 } from 'three';
import { ELECTRIC_SETTINGS, ELECTRIC_BUILDERS, type ElectricPresetName } from './electricPresets';
import { MAGNETIC_SETTINGS, MAGNETIC_BUILDERS, type FieldSetting, type MagneticPresetName } from './magneticPresets';
import type { Particle, PhysicsParams } from '../physics';
import { PLAIN_LAUNCH_VARIANTS, PLAIN_BUILDERS, PLAIN_PLAYBACK_SPEEDS, type PlainPresetName } from './plainPresets';
import { CONFIG } from './presetBase';

export { CONFIG };

export type PresetName = PlainPresetName | MagneticPresetName | ElectricPresetName;

/** Launch speeds that a preset can start at, which the number keys jump between. Presets not listed have none. */
export const LAUNCH_VARIANTS_BY_PRESET: Partial<Record<PresetName, readonly number[]>> = PLAIN_LAUNCH_VARIANTS;

/** Whether a preset has launch speeds, and so the launch slider. */
export function hasLaunchVariants(name: PresetName): boolean {
  return name in LAUNCH_VARIANTS_BY_PRESET;
}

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
 * The particles of a preset as it starts. `launch` scales every starting velocity, for
 * the presets that offer it: 1 is the design, 0 starts from rest.
 */
export function startPreset(name: PresetName, params: PhysicsParams, launch = 1): Particle[] {
  const particles = PRESET_BUILDERS[name](params);
  if (hasLaunchVariants(name)) for (const p of particles) p.velocity.multiplyScalar(launch);
  return particles;
}
