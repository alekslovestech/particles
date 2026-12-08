/** What the electric and magnetic presets share. */
import { Vector3 } from 'three';
import type { Particle } from '../physics';

export const CONFIG = {
  k: 1,
  softening: 0.15,
  /** Initial distance of each charge from the origin. */
  distance: 2,
  /** Fixed physics timestep, in simulation time units. */
  dt: 0.0002,
  /** Simulation time units per real second. */
  speed: 1,
};

export function particle(charge: number, position: Vector3, velocity = new Vector3()): Particle {
  return { charge, mass: 1, position, velocity };
}
