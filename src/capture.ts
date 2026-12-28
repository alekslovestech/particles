/**
 * What the video renderer drives the page through. It is offered only when the page
 * is opened with ?capture, and then nothing moves unless step is called.
 */
import type { PresetName } from './presets';

export interface Capture {
  /** Start a preset from the beginning, running, in hidden mode. */
  load(preset: PresetName, amount?: number): void;
  /** Advance by this many real seconds and draw the result. */
  step(seconds: number): void;
  /** How the run stands now. */
  status(): CaptureStatus;
}

export interface CaptureStatus {
  /** Simulation time, as the readout shows it. */
  time: number;
  /** How many charges have escaped. */
  escaped: number;
  /** The run has ended: nothing moves any more. */
  stopped: boolean;
}

declare global {
  interface Window {
    capture?: Capture;
  }
}
