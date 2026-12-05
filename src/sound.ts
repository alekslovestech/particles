/** A tone heard while some charge is accelerating hard. */
import { Vector3 } from 'three';
import { computeAccelerations, type Particle, type PhysicsParams } from './physics';

/** Accelerations up to THRESHOLD are silent; at or above LOUD the tone is at its peak. */
const THRESHOLD = 4;
const LOUD = 20;
const LOW_HZ = 110;
const HIGH_HZ = 880;

/** Largest size of the electric plus magnetic acceleration among the particles. */
export function peakAcceleration(particles: Particle[], params: PhysicsParams): number {
  const magnetic = new Vector3();
  return computeAccelerations(particles, params).reduce((peak, acceleration, i) => {
    const p = particles[i];
    if (params.magneticField) {
      magnetic.crossVectors(p.velocity, params.magneticField);
      acceleration.addScaledVector(magnetic, p.charge / p.mass);
    }
    return Math.max(peak, acceleration.length());
  }, 0);
}

/** Where an acceleration falls between THRESHOLD (0) and LOUD (1), on a logarithmic scale. */
export function soundLevel(acceleration: number): number {
  const level = Math.log(acceleration / THRESHOLD) / Math.log(LOUD / THRESHOLD);
  return Math.min(Math.max(level, 0), 1);
}

export class Sound {
  private context?: AudioContext;
  private tone?: OscillatorNode;
  private gain?: GainNode;
  private volume = 0;

  /** Create the audio nodes or resume them. Call from a click, as browsers require. */
  start(): void {
    if (!this.context) {
      this.context = new AudioContext();
      this.tone = this.context.createOscillator();
      this.tone.type = 'triangle';
      this.gain = this.context.createGain();
      this.gain.gain.value = 0;
      this.tone.connect(this.gain).connect(this.context.destination);
      this.tone.start();
    }
    void this.context.resume();
  }

  setVolume(volume: number): void {
    this.volume = volume;
  }

  /** Move towards the given level, from 0 (silent) to 1. Smoothed to avoid clicks. */
  play(level: number): void {
    if (!this.context || !this.tone || !this.gain) return;
    const now = this.context.currentTime;
    this.tone.frequency.setTargetAtTime(LOW_HZ * (HIGH_HZ / LOW_HZ) ** level, now, 0.03);
    this.gain.gain.setTargetAtTime(0.3 * this.volume * level, now, 0.03);
  }
}
