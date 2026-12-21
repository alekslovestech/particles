/**
 * Demos of the magnetic force, each showing one idea. The charges do not act on
 * each other unless the user switches the electric force on, which any demo with
 * more than one charge allows.
 */
import { Vector3 } from 'three';
import type { Particle } from '../physics';
import { particle } from './presetBase';

export type MagneticPresetName = 'single' | 'opposite' | 'speeds' | 'helix' | 'trap';

export interface FieldSetting {
  axis: 'x' | 'y' | 'z';
  strength: number;
  /** The demo starts with the electric force on. */
  electricOn?: boolean;
}

/** Magnetic field that each of these presets starts with. */
export const MAGNETIC_SETTINGS: Record<MagneticPresetName, FieldSetting> = {
  single: { axis: 'z', strength: 1 },
  opposite: { axis: 'z', strength: 1, electricOn: true },
  speeds: { axis: 'z', strength: 1 },
  // Along X, so that the helix is seen from the side.
  helix: { axis: 'x', strength: 2 },
  trap: { axis: 'z', strength: 3, electricOn: true },
};

/** One charge moving across the field: a circle of radius m v / (q B) around the origin. */
function single(): Particle[] {
  return [particle(+1, new Vector3(-1.5, 0, 0), new Vector3(0, 1.5, 0))];
}

/**
 * A positive and a negative charge circling each other, about 1 apart. The shared
 * -0.5 in their velocities stops the field from making the pair drift away. Without
 * the electric force they turn opposite ways, on circles with the same centre.
 */
function opposite(): Particle[] {
  return [+1, -1].map((charge) =>
    particle(charge, new Vector3(0.5 * charge, 0, 0), new Vector3(0, 0.85 * charge - 0.5, 0)),
  );
}

/** The faster charge makes the bigger circle, and both take the same time per lap. */
function speeds(): Particle[] {
  return [1, 2].map((speed) => particle(+1, new Vector3(-2, 0, 0), new Vector3(0, speed, 0)));
}

/** Moving partly along the field: that part carries on, while the rest circles. */
function helix(): Particle[] {
  return [particle(+1, new Vector3(-4, 0, 0.75), new Vector3(0.3, 1.5, 0))];
}

/** Two positive charges that would fly apart, held together by the field. */
function trap(): Particle[] {
  return [+1, -1].map((side) => particle(+1, new Vector3(0.75 * side, 0, 0)));
}

export const MAGNETIC_BUILDERS: Record<MagneticPresetName, () => Particle[]> = {
  single,
  opposite,
  speeds,
  helix,
  trap,
};
