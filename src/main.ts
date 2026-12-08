import { Vector3 } from 'three';
import './style.css';
import { PARABOLA_TRAP } from './presets/electricPresets';
import { ARROWS, type ArrowName } from './arrows';
import { kineticEnergy, potentialEnergy, totalEnergy, type Particle, type Trap } from './physics';
import { advance, slowMotionRate } from './playback';
import { CONFIG, outline, PRESET_ELECTRIC_FIELDS, PRESET_FIELDS, PRESETS, type PresetName } from './presets';
import { SceneView } from './scene';
import { peakAcceleration, Sound, soundLevel } from './sound';

function element<T extends HTMLElement>(id: string): T {
  return document.getElementById(id) as T;
}

const view = new SceneView(element('view'));
const sound = new Sound();
const soundBox = element<HTMLInputElement>('sound');
const playButton = element<HTMLButtonElement>('play');
const presetSelect = element<HTMLSelectElement>('preset');
const trailsBox = element<HTMLInputElement>('trails');
const slowMotionBox = element<HTMLInputElement>('slow-motion');
const fieldSlider = element<HTMLInputElement>('field');
const fieldAxisSelect = element<HTMLSelectElement>('field-axis');
const fieldLinesBox = element<HTMLInputElement>('field-lines');
const eFieldSlider = element<HTMLInputElement>('e-field');
const eFieldAxisSelect = element<HTMLSelectElement>('e-field-axis');
const eFieldLinesBox = element<HTMLInputElement>('e-field-lines');
const arrowsBox = element<HTMLInputElement>('arrows');
const negativeBox = element<HTMLInputElement>('negative');
const electricBox = element<HTMLInputElement>('electric');
const magneticBox = element<HTMLInputElement>('magnetic');

/** One legend entry per kind of arrow. */
const legend = {} as Record<ArrowName, HTMLLIElement>;
for (const name of Object.keys(ARROWS) as ArrowName[]) {
  const symbol = document.createElement('span');
  symbol.textContent = '→';
  symbol.style.color = ARROWS[name].color;
  symbol.ariaHidden = 'true';
  legend[name] = document.createElement('li');
  legend[name].append(symbol, ` ${ARROWS[name].label}`);
  element('arrow-legend').append(legend[name]);
}

const params = { k: CONFIG.k, softening: CONFIG.softening, magneticField: new Vector3(), electricField: new Vector3(), trap: undefined as Trap | undefined };
let speed = CONFIG.speed;
/** The k slider's value. params.k is 0 instead while the electric force is off. */
let coulombK = CONFIG.k;
let running = true;
let particles: Particle[] = [];
let initialEnergy = 0;
let time = 0;
/** Real seconds not yet used up by physics steps. */
let pending = 0;

/** Field demos are those with an external field; their charges need not interact. */
function isDemo(preset: PresetName): boolean {
  return !!(PRESET_FIELDS[preset] || PRESET_ELECTRIC_FIELDS[preset]);
}

/** Switch the electric force as the preset asks, and show the controls that go with it. */
function applyElectric(): void {
  const preset = presetSelect.value as PresetName;
  // In field demos the box decides. It is only offered with more than one charge.
  const electric = !isDemo(preset) || electricBox.checked;
  params.k = electric ? coulombK : 0;
  element('coulomb-controls').hidden = !electric;
  legend.electric.hidden = !electric && !PRESET_ELECTRIC_FIELDS[preset];
  // Charges that do not interact have no close encounters to slow down for.
  element('slow-motion-row').hidden = !electric;
}

/** Slow motion applies only while the charges act on each other. */
function slowMotion(): boolean {
  return slowMotionBox.checked && params.k !== 0;
}

function reset(): void {
  const preset = presetSelect.value as PresetName;
  particles = PRESETS[preset](params);
  element('electric-row').hidden = !isDemo(preset) || particles.length < 2;
  // A field demo with only one charge lets the user choose its sign.
  const signOption = isDemo(preset) && particles.length === 1 && !params.trap;
  element('negative-row').hidden = !signOption;
  if (signOption && negativeBox.checked) particles[0].charge = -1;
  initialEnergy = totalEnergy(particles, params);
  time = 0;
  pending = 0;
  view.setParticles(particles);
  view.setOutline(outline(preset, particles));
  view.update(particles, params);
  updateReadout();
}

function updateReadout(): void {
  const kinetic = kineticEnergy(particles);
  const potential = potentialEnergy(particles, params);
  const total = kinetic + potential;
  element('time').textContent = time.toFixed(1);
  const rate = slowMotion() ? slowMotionRate(particles) : 1;
  element('rate').textContent = `${rate.toFixed(2)}×`;
  element('kinetic').textContent = kinetic.toFixed(4);
  element('potential').textContent = potential.toFixed(4);
  element('total').textContent = total.toFixed(4);
  element('drift').textContent = (total - initialEnergy).toExponential(1);
}

/** Read the electric field controls. */
function applyElectricField(): void {
  const axis = eFieldAxisSelect.value as 'x' | 'y' | 'z';
  element('e-field-value').textContent = eFieldSlider.value;
  params.electricField.set(0, 0, 0)[axis] = Number(eFieldSlider.value);
  view.setElectricField(params.electricField, !!params.trap);
}

/** Read the magnetic field controls. */
function applyField(): void {
  const axis = fieldAxisSelect.value as 'x' | 'y' | 'z';
  element('field-value').textContent = fieldSlider.value;
  // The field is the only source of the magnetic force, so switching that off removes it.
  const on = magneticBox.checked;
  params.magneticField.set(0, 0, 0)[axis] = on ? Number(fieldSlider.value) : 0;
  element('field-controls').hidden = !on;
  legend.magnetic.hidden = !on;
  view.setField(params.magneticField);
  view.update(particles, params); // redraw the arrows, also while paused
}

/** Set the field controls to what the selected preset starts with, then restart. */
function choosePreset(): void {
  const preset = presetSelect.value as PresetName;
  const field = PRESET_FIELDS[preset];
  // Show only the controls that do something for this preset.
  const eField = PRESET_ELECTRIC_FIELDS[preset];
  element('demo-controls').hidden = !isDemo(preset);
  params.trap = preset === 'parabola' || preset === 'anchored' ? PARABOLA_TRAP : undefined;
  element('electric-field-controls').hidden = !eField;
  // The parabola's field has no single strength or axis to choose.
  element('e-field-strength-row').hidden = !!params.trap;
  element('e-field-axis-row').hidden = !!params.trap;
  eFieldSlider.value = String(eField?.strength ?? 0);
  eFieldAxisSelect.value = eField?.axis ?? 'y';
  applyElectricField();
  element('magnetic-row').hidden = !field;
  magneticBox.checked = !!field;
  electricBox.checked = !!(field ?? eField)?.electricOn;
  applyElectric();
  fieldSlider.value = String(field?.strength ?? 0);
  fieldAxisSelect.value = field?.axis ?? 'z';
  applyField();
  // Field demos start with the force arrows on.
  arrowsBox.checked = isDemo(preset);
  view.setArrowsVisible(arrowsBox.checked);
  reset();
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
  coulombK = v;
  applyElectric();
  reset();
});
bindSlider('softening', CONFIG.softening, (v) => {
  params.softening = v;
  reset();
});

bindSlider('volume', 0.5, (v) => sound.setVolume(v));
sound.setVolume(0.5);
soundBox.addEventListener('change', () => {
  element('volume-row').hidden = !soundBox.checked;
  if (soundBox.checked) sound.start();
});

playButton.addEventListener('click', () => {
  running = !running;
  playButton.textContent = running ? 'Pause' : 'Play';
});
element('reset').addEventListener('click', reset);
presetSelect.addEventListener('change', choosePreset);
fieldSlider.addEventListener('input', applyField);
fieldAxisSelect.addEventListener('change', () => {
  applyField();
  reset();
});
for (const control of [eFieldSlider, eFieldAxisSelect]) {
  control.addEventListener('input', () => {
    applyElectricField();
    reset();
  });
}
eFieldLinesBox.addEventListener('change', () => view.setElectricFieldVisible(eFieldLinesBox.checked));
negativeBox.addEventListener('change', reset);
magneticBox.addEventListener('change', () => {
  applyField();
  reset();
});
electricBox.addEventListener('change', () => {
  applyElectric();
  reset();
});
arrowsBox.addEventListener('change', () => {
  view.setArrowsVisible(arrowsBox.checked);
  view.update(particles, params);
});
fieldLinesBox.addEventListener('change', () => view.setFieldVisible(fieldLinesBox.checked));
trailsBox.addEventListener('change', () => view.setTrailsVisible(trailsBox.checked));

let last = performance.now();
function frame(now: number): void {
  // Capped so that returning to a background tab does not trigger a huge catch-up.
  const elapsed = Math.min(Math.max(now - last, 0) / 1000, 0.05);
  last = now;

  if (running) {
    const options = { dt: CONFIG.dt, speed, slowMotion: slowMotion() };
    pending = advance(particles, pending + elapsed, params, options, () => {
      time += CONFIG.dt;
      view.record(particles);
    });
    view.update(particles, params);
    updateReadout();
  }

  // Silent while paused or switched off.
  sound.play(running && soundBox.checked ? soundLevel(peakAcceleration(particles, params)) : 0);
  view.render();
  requestAnimationFrame(frame);
}

view.setTrailsVisible(trailsBox.checked);
view.setFieldVisible(fieldLinesBox.checked);
view.setElectricFieldVisible(eFieldLinesBox.checked);
choosePreset();
requestAnimationFrame(frame);
