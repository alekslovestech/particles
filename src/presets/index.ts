import { Vector3 } from 'three';
import { ELECTRIC_FIELDS, ELECTRIC_PRESETS, type ElectricPresetName } from './electricPresets';
import { MAGNETIC_FIELDS, MAGNETIC_PRESETS, type FieldSetting, type MagneticPresetName } from './magneticPresets';
import type { Particle, PhysicsParams } from '../physics';
import { LAUNCH_SCALED, LAUNCH_VARIANTS, PLAIN_PRESETS, PLAIN_SPEEDS, type PlainPresetName } from './plainPresets';
import { CONFIG } from './presetBase';

export { CONFIG };

export type PresetName = PlainPresetName | MagneticPresetName | ElectricPresetName;

/** Whether the user may scale the starting velocities of a preset. */
export function hasLaunchControl(name: PresetName): boolean {
  return (LAUNCH_SCALED as ReadonlySet<PresetName>).has(name);
}

/** Launch speeds that the number keys jump between, for presets that have a launch control. */
export const PRESET_LAUNCH_VARIANTS: Partial<Record<PresetName, readonly number[]>> = LAUNCH_VARIANTS;

/** Playback speed that a preset starts with. Presets not listed start at CONFIG.speed. */
export const PRESET_SPEEDS: Partial<Record<PresetName, number>> = PLAIN_SPEEDS;

/** Electric field that a preset starts with. Presets not listed have none. */
export const PRESET_ELECTRIC_FIELDS: Partial<Record<PresetName, FieldSetting>> = ELECTRIC_FIELDS;

/** Magnetic field that a preset starts with. Presets not listed have none. */
export const PRESET_FIELDS: Partial<Record<PresetName, FieldSetting>> = MAGNETIC_FIELDS;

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
export const PRESETS: Record<PresetName, (params: PhysicsParams) => Particle[]> = {
  ...PLAIN_PRESETS,
  ...MAGNETIC_PRESETS,
  ...ELECTRIC_PRESETS,
};

/**
 * The particles of a preset as it starts. `launch` scales every starting velocity, for
 * the presets that offer it: 1 is the design, 0 starts from rest.
 */
export function startPreset(name: PresetName, params: PhysicsParams, launch = 1): Particle[] {
  const particles = PRESETS[name](params);
  if (hasLaunchControl(name)) for (const p of particles) p.velocity.multiplyScalar(launch);
  return particles;
}
