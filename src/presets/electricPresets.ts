/**
 * Demos of an external electric field, uniform except for the parabola. The charges do not act on each other unless
 * the user switches that force on. A negative strength points down the axis.
 */
import { Vector3 } from 'three';
import type { FieldSetting } from './magneticPresets';
import type { Particle, Trap } from '../physics';
import { particle } from './presetBase';

export type ElectricPresetName = 'parabola' | 'anchored' | 'mirrored' | 'angles' | 'dipole';

export const ELECTRIC_SETTINGS: Record<ElectricPresetName, FieldSetting> = {
  // No uniform field: this one uses PARABOLA_TRAP.
  parabola: { axis: 'y', strength: 0 },
  anchored: { axis: 'y', strength: 0, electricOn: true },
  mirrored: { axis: 'y', strength: -0.5 },
  angles: { axis: 'y', strength: -1 },
  dipole: { axis: 'y', strength: -0.11, electricOn: true },
};

export const PARABOLA_TRAP: Trap = { strength: 1, center: new Vector3() };

/**
 * Swings along y = 2 - 4x² between (-1, -2) and (1, -2), starting at the
 * top. One round trip takes 2π time units.
 */
function parabola(): Particle[] {
  return [particle(+1, new Vector3(0, 2, 0), new Vector3(1, 0, 0))];
}

/**
 * The parabola, with a charge under each of its ends circling in its own local
 * trap. The two circle in opposite directions, as mirror images.
 *
 * Their charge is small so that they barely disturb the swinging one. Mass and
 * stiffness are small in the same proportion, so their own motion is unaffected.
 */
function anchored(): Particle[] {
  const size = 0.01; // charge and mass
  const frequencySquared = 20;
  const stiffness = frequencySquared * size;
  const radius = 0.4;
  const base = [-1, 1].map((side) => {
    const home = new Vector3(side, -2.7, 0);
    const position = home.clone().add(new Vector3(radius * side, 0, 0));
    const velocity = new Vector3(0, radius * Math.sqrt(frequencySquared) * side, 0);
    return { ...particle(size, position, velocity), mass: size, tether: { home, stiffness } };
  });
  return [...parabola(), ...base];
}

/** The same launch for both signs: the field bends them opposite ways. */
function mirrored(): Particle[] {
  return [+1, -1].map((charge) => particle(charge, new Vector3(-3, -0.25 * charge, 0), new Vector3(1.5, 0, 0)));
}

/** One speed, three angles: 45 degrees goes furthest, 30 and 60 land together. */
function angles(): Particle[] {
  return [30, 45, 60].map((degrees) => {
    const velocity = new Vector3(2.5, 0, 0).applyAxisAngle(new Vector3(0, 0, 1), (degrees * Math.PI) / 180);
    return particle(+1, new Vector3(-3, -1.5, 0), velocity);
  });
}

/**
 * A bound pair circling in a plane tilted 45 degrees from the one at right angles to the field. The field
 * stretches and tilts the orbit and keeps changing its shape. It is weak enough that the pair stays bound
 * for a long time, but only just: a little more field pulls the pair apart, after a delay that is hard to predict.
 * Keeping the orbit away from the field's own plane stops the pair from ever meeting head on,
 * as the angular momentum along the field cannot change.
 */
function dipole(): Particle[] {
  const speed = 0.707; // a circular orbit for a separation of 1
  const tilt = Math.PI / 4;
  return [+1, -1].map((charge) =>
    particle(
      charge,
      new Vector3(0.5 * charge, 0, 0),
      new Vector3(0, speed * Math.sin(tilt) * charge, speed * Math.cos(tilt) * charge),
    ),
  );
}

export const ELECTRIC_BUILDERS: Record<ElectricPresetName, () => Particle[]> = {
  parabola,
  anchored,
  mirrored,
  angles,
  dipole,
};
