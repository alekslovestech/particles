/** How the adjustments of a preset's start are shown. */
import type { Adjustment } from './presets';

/**
 * The nudges that have a button, in order. Each is one that is worth watching: the square breaks
 * up at about t = 34 for the smallest and at about t = 11 for the largest. A nudge much smaller
 * only takes longer to break, and it is the same story.
 */
export const NUDGE_CHOICES: readonly number[] = [0, 0.0001, 0.01, 0.1];

/** "none", or the nudge as a decimal: 0.0001, 0.01 and 0.1 are all written out by String. */
export function formatNudge(nudge: number): string {
  return nudge === 0 ? 'none' : String(nudge);
}

export function formatAmount(kind: Adjustment['kind'], amount: number): string {
  return kind === 'launch' ? `${amount.toFixed(2)}×` : formatNudge(amount);
}
