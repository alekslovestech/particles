import { ADJUSTMENT_BY_PRESET, PRESET_BUILDERS, type PresetName } from '../src/presets';

/** One video: a preset, and the shots that are cut together. */
export interface VideoSpec {
  preset: PresetName;
  shots: Shot[];
}

/** One run of the preset, from its start or from later on. Times are in seconds of video. */
export interface Shot {
  /** The preset's parameter. Required if it has one. */
  amount?: number;
  /** How long the shot lasts. */
  seconds: number;
  /** How far into the run the shot begins. Default 0. */
  from?: number;
  /** Spoken lines, each with the second of the shot at which it starts. They go to the .srt file only. */
  say?: [at: number, text: string][];
  /** Short text on screen for the first moments of the shot. */
  note?: string;
  /** Flash the readout as the shot opens, to point out that the parameter changed. */
  highlight?: boolean;
  /** Show only the time, for before viewers know what the parameter means. */
  hideParameter?: boolean;
}

/** What is wrong with a spec; empty if nothing is. */
export function problems({ preset, shots }: VideoSpec): string[] {
  if (!(preset in PRESET_BUILDERS)) return [`there is no preset "${preset}"`];
  const adjustment = ADJUSTMENT_BY_PRESET[preset];
  const found: string[] = [];
  if (shots.length === 0) found.push('there are no shots');

  shots.forEach(({ amount, seconds, from = 0, say = [] }, i) => {
    const wrong = (what: string) => found.push(`shot ${i + 1}: ${what}`);
    if (!(seconds > 0)) wrong('seconds must be positive');
    if (!(from >= 0)) wrong('from must not be negative');

    if (!adjustment) {
      if (amount !== undefined) wrong(`${preset} has no parameter`);
    } else if (amount === undefined) {
      wrong('amount is missing');
    } else if (adjustment.control === 'buttons') {
      if (!adjustment.choices.includes(amount)) wrong(`amount must be one of ${adjustment.choices.join(', ')}`);
    } else if (amount < adjustment.min || amount > adjustment.max) {
      wrong(`amount must be from ${adjustment.min} to ${adjustment.max}`);
    }

    say.forEach(([at], line) => {
      const earliest = line === 0 ? 0 : say[line - 1][0];
      if (at < earliest || at >= seconds) wrong(`line ${line + 1} is out of order or outside the shot`);
    });
  });
  return found;
}
