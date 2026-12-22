import { describe, expect, it } from 'vitest';
import { formatAmount, formatNudge, NUDGE_CHOICES } from '../adjustment';
import { ADJUSTMENT_BY_PRESET } from '../presets';

describe('nudge buttons', () => {
  it('start with none and rise from there', () => {
    expect(NUDGE_CHOICES[0]).toBe(0);
    expect([...NUDGE_CHOICES]).toEqual([...NUDGE_CHOICES].sort((a, b) => a - b));
  });

  it('include every nudge that a number key gives, so that its button lights up', () => {
    for (const { kind, variants } of Object.values(ADJUSTMENT_BY_PRESET)) {
      if (kind === 'nudge') for (const v of variants) expect(NUDGE_CHOICES).toContain(v);
    }
  });

  it('are written plainly', () => {
    expect(formatNudge(0)).toBe('none');
    expect(NUDGE_CHOICES.map(formatNudge)).toEqual(['none', '0.0001', '0.01', '0.1']);
    expect(formatAmount('launch', 1.25)).toBe('1.25×');
    expect(formatAmount('nudge', 0)).toBe('none');
  });
});
