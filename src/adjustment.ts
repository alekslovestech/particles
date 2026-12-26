/**
 * Something that the user can change about how a preset starts. A preset that has one
 * describes it here, and the page builds its control and its readout from that.
 */
interface Parameter {
  /** What the control and the readout are called. */
  label: string;
  /** How an amount is written. */
  format: (amount: number) => string;
  /**
   * The amounts that the number keys jump between, in the order of the keys. The first is
   * the preset as designed.
   */
  variants: readonly number[];
  /** What an amount does to the start: scale every velocity, or move the first charge along X. */
  effect: 'scaleVelocities' | 'moveFirst';
}

/** A slider over a range, or one button for each of a few amounts. */
export type Adjustment = Parameter &
  (
    | { control: 'slider'; min: number; max: number; step: number }
    | { control: 'buttons'; choices: readonly number[] }
  );

/** A multiple of the designed amount, such as 1.45×. */
export function formatMultiple(amount: number): string {
  return `${amount.toFixed(2)}×`;
}

/** An amount as a percentage of a whole, such as 0.005%. */
export function formatPercent(amount: number, whole: number): string {
  // Rounded so that binary fractions do not show as 0.005000000000000001.
  return `${Number(((100 * amount) / whole).toPrecision(3))}%`;
}
