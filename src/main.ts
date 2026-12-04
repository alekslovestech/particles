import './style.css';
import { kineticEnergy, potentialEnergy, totalEnergy, type Particle } from './physics';
import { advance, slowMotionRate } from './playback';
import { CONFIG, outline, PRESETS, type PresetName } from './presets';
import { SceneView } from './scene';

function element<T extends HTMLElement>(id: string): T {
  return document.getElementById(id) as T;
}

const view = new SceneView(element('view'));
const playButton = element<HTMLButtonElement>('play');
const presetSelect = element<HTMLSelectElement>('preset');
const trailsBox = element<HTMLInputElement>('trails');
const slowMotionBox = element<HTMLInputElement>('slow-motion');

const params = { k: CONFIG.k, softening: CONFIG.softening };
let speed = CONFIG.speed;
let running = true;
let particles: Particle[] = [];
let initialEnergy = 0;
let time = 0;
/** Real seconds not yet used up by physics steps. */
let pending = 0;

function reset(): void {
  const preset = presetSelect.value as PresetName;
  particles = PRESETS[preset](params);
  initialEnergy = totalEnergy(particles, params);
  time = 0;
  pending = 0;
  view.setParticles(particles);
  view.setOutline(outline(preset, particles));
  updateReadout();
}

function updateReadout(): void {
  const kinetic = kineticEnergy(particles);
  const potential = potentialEnergy(particles, params);
  const total = kinetic + potential;
  element('time').textContent = time.toFixed(1);
  const rate = slowMotionBox.checked ? slowMotionRate(particles) : 1;
  element('rate').textContent = `${rate.toFixed(2)}×`;
  element('kinetic').textContent = kinetic.toFixed(4);
  element('potential').textContent = potential.toFixed(4);
  element('total').textContent = total.toFixed(4);
  element('drift').textContent = (total - initialEnergy).toExponential(1);
}

function bindSlider(id: string, initial: number, apply: (value: number) => void): void {
  const input = element<HTMLInputElement>(id);
  const output = element(`${id}-value`);
  input.value = String(initial);
  output.textContent = input.value;
  input.addEventListener('input', () => {
    output.textContent = input.value;
    apply(Number(input.value));
  });
}

bindSlider('speed', CONFIG.speed, (v) => (speed = v));
// k and softening change the energy of the system, so they restart the run.
bindSlider('k', CONFIG.k, (v) => {
  params.k = v;
  reset();
});
bindSlider('softening', CONFIG.softening, (v) => {
  params.softening = v;
  reset();
});

playButton.addEventListener('click', () => {
  running = !running;
  playButton.textContent = running ? 'Pause' : 'Play';
});
element('reset').addEventListener('click', reset);
presetSelect.addEventListener('change', reset);
trailsBox.addEventListener('change', () => view.setTrailsVisible(trailsBox.checked));

let last = performance.now();
function frame(now: number): void {
  // Capped so that returning to a background tab does not trigger a huge catch-up.
  const elapsed = Math.min(Math.max(now - last, 0) / 1000, 0.05);
  last = now;

  if (running) {
    const options = { dt: CONFIG.dt, speed, slowMotion: slowMotionBox.checked };
    pending = advance(particles, pending + elapsed, params, options, () => {
      time += CONFIG.dt;
      view.record(particles);
    });
    view.update(particles);
    updateReadout();
  }

  view.render();
  requestAnimationFrame(frame);
}

view.setTrailsVisible(trailsBox.checked);
reset();
requestAnimationFrame(frame);
