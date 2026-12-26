import { Vector3 } from 'three';
import type { Adjustment } from '../adjustment';
import { ELECTRIC_SETTINGS, ELECTRIC_BUILDERS, type ElectricPresetName } from './electricPresets';
import { MAGNETIC_SETTINGS, MAGNETIC_BUILDERS, type FieldSetting, type MagneticPresetName } from './magneticPresets';
import type { Particle, PhysicsParams } from '../physics';
import { PLAIN_ADJUSTMENTS, PLAIN_BUILDERS, PLAIN_PLAYBACK_SPEEDS, type PlainPresetName } from './plainPresets';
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

/**
 * The tree's horizontal planes: charges at about the same height are joined into a ring, in the order that they
 * go around the vertical axis. The negative charges, the star and the skirts, are also joined down the edges
 * of the tree, each to the charge above it that is nearest around the axis. The trunk, a positive charge alone
 * at its height, is joined to nothing.
 */
function xmasOutline(particles: Particle[]): [Vector3, Vector3][] {
  const sameHeight = 0.05;
  const levels: Particle[][] = [];
  for (const p of [...particles].sort((a, b) => b.position.y - a.position.y)) {
    const level = levels.find((l) => Math.abs(l[0].position.y - p.position.y) < sameHeight);
    if (level) level.push(p);
    else levels.push([p]);
  }

  const edge = (a: Particle, b: Particle): [Vector3, Vector3] => [a.position.clone(), b.position.clone()];
  const turn = (p: Particle) => Math.atan2(p.position.z, p.position.x);
  const apart = (a: Particle, b: Particle) => {
    const difference = Math.abs(turn(a) - turn(b)) % (2 * Math.PI);
    return Math.min(difference, 2 * Math.PI - difference);
  };

  const edges: [Vector3, Vector3][] = [];
  for (const ring of levels.filter((l) => l.length > 1)) {
    ring.sort((a, b) => turn(a) - turn(b));
    ring.forEach((p, i) => {
      if (ring.length > 2 || i === 0) edges.push(edge(p, ring[(i + 1) % ring.length]));
    });
  }

  const edgeLevels = levels.filter((l) => l[0].charge < 0);
  edgeLevels.slice(1).forEach((lower, i) => {
    const upper = edgeLevels[i];
    for (const p of lower) {
      edges.push(edge(p, upper.reduce((best, q) => (apart(p, q) < apart(p, best) ? q : best))));
    }
  });
  return edges;
}

/** Edges of the starting shape, for presets that have one worth drawing. */
export function outline(name: PresetName, particles: Particle[]): [Vector3, Vector3][] {
  if (name === 'xmas') return xmasOutline(particles);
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
  if (adjustment.effect === 'scaleVelocities') for (const p of particles) p.velocity.multiplyScalar(value);
  else particles[0].position.x += value;
  return particles;
}
