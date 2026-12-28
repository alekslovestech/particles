import { describe, expect, it } from 'vitest';
import { formatMultiple, formatPercent } from '../adjustment';
import { ADJUSTMENT_BY_PRESET, CONFIG } from '../presets';

const adjustments = Object.values(ADJUSTMENT_BY_PRESET);

describe('preset parameters', () => {
  it('include every variant in the range or the buttons of their control', () => {
    for (const adjustment of adjustments) {
      for (const v of adjustment.variants) {
        if (adjustment.control === 'buttons') expect(adjustment.choices).toContain(v);
        else {
          expect(v).toBeGreaterThanOrEqual(adjustment.min);
          expect(v).toBeLessThanOrEqual(adjustment.max);
        }
      }
    }
  });

  it('start their buttons with the design and rise from there', () => {
    for (const adjustment of adjustments) {
      if (adjustment.control !== 'buttons') continue;
      expect(adjustment.choices[0]).toBe(adjustment.variants[0]);
      expect([...adjustment.choices]).toEqual([...adjustment.choices].sort((a, b) => a - b));
    }
  });

  it('are written plainly', () => {
    expect(formatMultiple(1.25)).toBe('1.25×');
    expect([0, 0.0001, 0.01, 0.1].map((v) => formatPercent(v, CONFIG.distance))).toEqual(['0%', '0.005%', '0.5%', '5%']);
  });
});
