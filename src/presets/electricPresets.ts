/**
 * Demos of an external electric field, uniform except for the parabola. The charges do not act on each other unless
 * the user switches that force on. A negative strength points down the axis.
 */
import { Vector3 } from 'three';
import type { FieldSetting } from './magneticPresets';
import type { Particle, Trap } from '../physics';
import { particle } from './presetBase';

export type ElectricPresetName = 'parabola' | 'anchored' | 'mirrored' | 'angles' | 'dipole' | 'xmas';

export const ELECTRIC_SETTINGS: Record<ElectricPresetName, FieldSetting> = {
  // No uniform field: this one uses PARABOLA_TRAP.
  parabola: { axis: 'y', strength: 0 },
  anchored: { axis: 'y', strength: 0, electricOn: true },
  mirrored: { axis: 'y', strength: -0.5 },
  angles: { axis: 'y', strength: -1 },
  dipole: { axis: 'y', strength: -0.11, electricOn: true },
  xmas: { axis: 'y', strength: 0, electricOn: true },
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

/**
 * A Christmas tree in three dimensions, shaped like an elongated square pyramid with the star at its apex. Each
 * of its three tiers has a skirt of four negative charges, on the four edges of the pyramid, and a ring of four
 * positive charges inside and above it, on the lines that run down the middle of its faces. Every charge
 * is on a straight line from the star, so the skirts give the tree its outline, getting wider towards the bottom.
 * A positive trunk charge on the vertical axis below makes the signs balance. The charges are held
 * by tethers, but act on each other: the skirts are pulled in by the positives and pushed apart by each other,
 * so the tree shimmers.
 */
function xmas(): Particle[] {
  const stiffness = 100;
  const apex = 2.6;
  const widening = 0.45; // how far a pyramid edge moves out for each unit that it goes down
  const faceRatio = 0.7; // the middle of a face is this fraction of the way to an edge
  const sides = 4;
  const depths = [2, 3.2, 4.4]; // of each skirt below the star
  const tethered = (charge: number, x: number, y: number, z: number, kick = 0): Particle => {
    const home = new Vector3(x, y, z);
    return { ...particle(charge, home.clone(), new Vector3(0, kick, 0)), tether: { home, stiffness } };
  };

  const particles: Particle[] = [];
  const ring = (depth: number, radius: number, charge: number, turn: number, kick: number) => {
    for (let c = 0; c < sides; c++) {
      const angle = turn + (2 * Math.PI * c) / sides;
      const sign = c % 2 === 0 ? 1 : -1;
      particles.push(tethered(charge, radius * Math.cos(angle), apex - depth, radius * Math.sin(angle), kick * sign));
    }
  };
  for (const depth of depths) {
    ring(depth, widening * depth, -1, 0, 0.4);
    const inner = depth - 0.6;
    ring(inner, faceRatio * widening * inner, +1, Math.PI / sides, 0);
  }
  particles.push(tethered(+1, 0, -3, 0));
  particles.push(tethered(-1, 0, apex, 0));
  return particles;
}

export const ELECTRIC_BUILDERS: Record<ElectricPresetName, () => Particle[]> = {
  xmas,
  parabola,
  anchored,
  mirrored,
  angles,
  dipole,
};
