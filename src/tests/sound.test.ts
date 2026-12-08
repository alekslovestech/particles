import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { peakAcceleration, soundLevel } from '../sound';

describe('sound', () => {
  it('follows the net acceleration, electric and magnetic together', () => {
    const particles = [{ charge: -1, mass: 1, position: new Vector3(), velocity: new Vector3(2, 0, 0) }];
    const params = { k: 1, softening: 0.15, magneticField: new Vector3(0, 0, 3) };
    expect(peakAcceleration(particles, params)).toBeCloseTo(6, 12);
  });

  it('is silent up to the threshold, then rises to a ceiling', () => {
    expect(soundLevel(0)).toBe(0);
    expect(soundLevel(4)).toBe(0);
    expect(soundLevel(10)).toBeGreaterThan(soundLevel(5));
    expect(soundLevel(5)).toBeGreaterThan(0);
    expect(soundLevel(1000)).toBe(1);
  });
});
