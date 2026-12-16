import { Vector3 } from 'three';
import './style.css';
import { PARABOLA_TRAP } from './presets/electricPresets';
import { ARROWS, type ArrowName } from './arrows';
import { hasEscaped, kineticEnergy, oppositeChargesMeet, potentialEnergy, type Particle, type Trap } from './physics';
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
const notice = element('notice');
const presetSelect = element<HTMLSelectElement>('preset');
const categorySelect = element<HTMLSelectElement>('category');
const trailsBox = element<HTMLInputElement>('trails');
const slowMotionBox = element<HTMLInputElement>('slow-motion');
const fieldSlider = element<HTMLInputElement>('field');
const fieldAxisSelect = element<HTMLSelectElement>('field-axis');
const fieldLinesBox = element<HTMLInputElement>('field-lines');
const eFieldSlider = element<HTMLInputElement>('e-field');
const eFieldAxisSelect = element<HTMLSelectElement>('e-field-axis');
const eFieldLinesBox = element<HTMLInputElement>('e-field-lines');
const arrowsBox = element<HTMLInputElement>('arrows');
const netBox = element<HTMLInputElement>('net');
const negativeBox = element<HTMLInputElement>('negative');
const electricBox = element<HTMLInputElement>('electric');
const magneticBox = element<HTMLInputElement>('magnetic');

/** The categories and their presets, taken from the groups in the page. */
const menu = new Map<string, HTMLOptionElement[]>();
for (const group of presetSelect.querySelectorAll('optgroup')) {
  menu.set(group.label, [...group.querySelectorAll('option')]);
  categorySelect.add(new Option(group.label));
}

/**
 * List the presets of the chosen category. The page opens on the one marked selected
 * in the HTML; choosing a category afterwards starts at its first preset.
 */
function showCategory(opening = false): void {
  const options = menu.get(categorySelect.value)!;
  presetSelect.replaceChildren(...options);
  presetSelect.selectedIndex = opening ? Math.max(0, options.findIndex((o) => o.defaultSelected)) : 0;
}
showCategory(true);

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
/** Hidden mode: the controls panel is hidden, for a clean recording. The page layout follows from it. */
let hiddenMode = false;
/** Stopped by a collision or by everything escaping, until Reset. */
let stopped = false;
/** Which charges have escaped. Once escaped, always escaped. */
let escaped: boolean[] = [];
let particles: Particle[] = [];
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
  updateLegend();
  // Charges that do not interact have no close encounters to slow down for.
  element('slow-motion-row').hidden = !electric;
}

/** Plain presets show only the velocity. Field demos also show the forces, and the net force if asked. */
function arrowKinds(preset: PresetName): ArrowName[] {
  if (!isDemo(preset)) return ['velocity'];
  const kinds: ArrowName[] = ['velocity', 'magnetic', 'field', 'charges'];
  if (netBox.checked) kinds.push('net');
  return kinds;
}

/** Tell the scene and the legend which arrows to show. */
function showArrowKinds(): void {
  view.setArrowKinds(arrowKinds(presetSelect.value as PresetName));
  updateLegend();
}

/** List only the arrows that can appear now. */
function updateLegend(): void {
  const preset = presetSelect.value as PresetName;
  const kinds = arrowKinds(preset);
  for (const name of Object.keys(legend) as ArrowName[]) legend[name].hidden = !kinds.includes(name);
  if (!magneticBox.checked) legend.magnetic.hidden = true;
  if (params.k === 0) legend.charges.hidden = true;
  if (!PRESET_ELECTRIC_FIELDS[preset]) legend.field.hidden = true;
}

/** Slow motion applies only while the charges act on each other. */
function slowMotion(): boolean {
  return slowMotionBox.checked && params.k !== 0;
}

function showNotice(text: string, kind: 'warning' | 'info'): void {
  notice.textContent = text;
  notice.className = kind;
  notice.hidden = false;
}

/** End the run until Reset. */
function stop(text: string, kind: 'warning' | 'info'): void {
  running = false;
  stopped = true;
  playButton.textContent = 'Play';
  playButton.disabled = true;
  showNotice(text, kind);
}

/** Point charges feel an unbounded force when opposite charges meet, so the run ends there. */
function stopForCollision(): void {
  stop(
    'A positive and a negative charge have met. For point charges the force between them has no limit here, ' +
      'so the simulation stops. Press Reset (R) to run it again.',
    'warning',
  );
}

/** Escape means leaving the pull of the others, so it needs the charges to act on each other and no outside field. */
function escapeApplies(): boolean {
  return (
    particles.length > 1 &&
    params.k !== 0 &&
    !params.trap &&
    params.electricField.lengthSq() === 0 &&
    params.magneticField.lengthSq() === 0
  );
}

/** Mark the charges that will never return, say so, and stop when nothing is left to interact. */
function checkEscapes(): void {
  const before = escaped.filter(Boolean).length;
  particles.forEach((_, i) => {
    if (escaped[i] || !hasEscaped(particles, i, params)) return;
    escaped[i] = true;
  });
  const count = escaped.filter(Boolean).length;
  if (count === before) return;

  view.setEscaped(escaped);
  const who = count === 1 ? 'A charge has' : `${count} charges have`;
  let text =
    `${who} escaped. ${count === 1 ? 'It has' : 'They have'} more energy than the pull of the others can take back, ` +
    `so ${count === 1 ? 'it' : 'they'} will never return, coasting indefinitely at constant speed.`;
  if (particles.length - count <= 1) {
    text += ' Nothing is left to interact with, so the simulation stops. Press Reset (R) to run it again.';
    stop(text, 'info');
  } else {
    showNotice(text, 'info');
  }
}

function reset(): void {
  const preset = presetSelect.value as PresetName;
  particles = PRESETS[preset](params);
  element('electric-row').hidden = !isDemo(preset) || particles.length < 2;
  // A field demo with only one charge lets the user choose its sign.
  const signOption = isDemo(preset) && particles.length === 1 && !params.trap;
  element('negative-row').hidden = !signOption;
  if (signOption && negativeBox.checked) particles[0].charge = -1;
  // A restart resumes a run that was stopped, but keeps a pause that the user chose.
  if (stopped) {
    running = true;
    stopped = false;
    playButton.textContent = 'Pause';
    playButton.disabled = false;
  }
  notice.hidden = true;
  escaped = particles.map(() => false);
  time = 0;
  pending = 0;
  view.setParticles(particles);
  view.resetZoom();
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
  updateLegend();
  view.setField(params.magneticField);
  view.update(particles, params); // redraw the arrows, also while paused
}

/** Set the field controls to what the selected preset starts with, then restart. */
function choosePreset(): void {
  const preset = presetSelect.value as PresetName;
  element('preset-name').textContent = presetSelect.selectedOptions[0].textContent;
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
  arrowsBox.checked = true;
  netBox.checked = false;
  element('net-row').hidden = !isDemo(preset);
  showArrowKinds();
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

/** Move to the previous (-1) or next (+1) preset of the current category. Does nothing at either end. */
function stepPreset(direction: -1 | 1): void {
  const index = presetSelect.selectedIndex + direction;
  if (index < 0 || index >= presetSelect.options.length) return;
  presetSelect.selectedIndex = index;
  choosePreset();
}

// H hides the controls (but not the readout), for a clean recording.
// R restarts the run. PgUp / PgDn step to the previous / next preset.
window.addEventListener('keydown', (event) => {
  if (event.ctrlKey || event.metaKey || event.altKey) return;
  const typing = event.target instanceof HTMLElement && event.target.matches('input[type="text"], select');
  const key = event.key.toLowerCase();
  switch (key) {
    case 'h':
      if (typing) return;
      hiddenMode = !hiddenMode;
      document.body.classList.toggle('clean', hiddenMode);
      break;
    case 'r':
      if (typing) return;
      reset();
      break;
    case 'pageup':
    case 'pagedown':
      // A focused dropdown would otherwise jump by its own amount.
      event.preventDefault();
      stepPreset(key === 'pagedown' ? 1 : -1);
      break;
  }
});

playButton.addEventListener('click', () => {
  running = !running;
  playButton.textContent = running ? 'Pause' : 'Play';
});
element('reset').addEventListener('click', reset);
presetSelect.addEventListener('change', choosePreset);
categorySelect.addEventListener('change', () => {
  showCategory();
  choosePreset();
});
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
// Switching the force mid-flight keeps the charges where they are; only the forces change from here on.
electricBox.addEventListener('change', () => {
  applyElectric();
  view.update(particles, params); // redraw the arrows, also while paused
  updateReadout();
});
netBox.addEventListener('change', () => {
  showArrowKinds();
  view.update(particles, params);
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
    let collided = false;
    pending = advance(particles, pending + elapsed, params, options, () => {
      time += CONFIG.dt;
      view.record(particles);
      // Only while the charges act on each other. The softening length is the size of a charge.
      collided = params.k !== 0 && oppositeChargesMeet(particles, params.softening);
      return collided;
    });
    if (collided) stopForCollision();
    else if (escapeApplies()) {
      checkEscapes();
      view.zoomToFit(particles, escaped);
    }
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
