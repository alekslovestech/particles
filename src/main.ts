import { Vector3 } from 'three';
import './style.css';
import { PARABOLA_TRAP } from './presets/electricPresets';
import { ARROWS, type ArrowName } from './arrows';
import { hasEscaped, kineticEnergy, oppositeChargesMeet, potentialEnergy, type Particle, type Trap } from './physics';
import { advance, slowMotionRate } from './playback';
import type { Adjustment } from './adjustment';
import type { Capture } from './capture';
import { ADJUSTMENT_BY_PRESET, CONFIG, outline, ELECTRIC_SETTINGS_BY_PRESET, MAGNETIC_SETTINGS_BY_PRESET, PLAYBACK_SPEED_BY_PRESET, startPreset, type PresetName } from './presets';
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
const adjustmentSlider = element<HTMLInputElement>('adjustment-slider');
const eFieldSlider = element<HTMLInputElement>('e-field');
const eFieldAxisSelect = element<HTMLSelectElement>('e-field-axis');
const eFieldLinesBox = element<HTMLInputElement>('e-field-lines');
const arrowsBox = element<HTMLInputElement>('arrows');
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

/** The kinds of arrow that the user has switched on. Each preset offers some of them. The net force starts off. */
const chosenArrows = new Set<ArrowName>(['velocity', 'magnetic', 'field', 'charges']);

/** One legend entry per kind of arrow, which is also the checkbox that switches it. */
const legend = {} as Record<ArrowName, HTMLLIElement>;
const legendBoxes = {} as Record<ArrowName, HTMLInputElement>;
for (const name of Object.keys(ARROWS) as ArrowName[]) {
  const symbol = document.createElement('span');
  symbol.textContent = '→';
  symbol.style.color = ARROWS[name].color;
  symbol.ariaHidden = 'true';
  const box = document.createElement('input');
  box.type = 'checkbox';
  box.addEventListener('change', () => {
    if (box.checked) chosenArrows.add(name);
    else chosenArrows.delete(name);
    updateLegend();
    view.update(particles, params); // redraw the arrows, also while paused
  });
  const label = document.createElement('label');
  label.className = 'check';
  label.append(box, symbol, ARROWS[name].label);
  legendBoxes[name] = box;
  legend[name] = document.createElement('li');
  legend[name].append(label);
  element('arrow-legend').append(legend[name]);
}

const params = { k: CONFIG.k, softening: CONFIG.softening, magneticField: new Vector3(), electricField: new Vector3(), trap: undefined as Trap | undefined };
let speed = CONFIG.speed;
/** The amount of the preset's parameter, for presets that have one. */
let amount = 1;
/** The k slider's value. params.k is 0 instead while the electric force is off. */
let coulombK = CONFIG.k;
let running = true;
/** Hidden mode: the controls are hidden except Play / Pause, for a clean recording. The page layout follows from it. */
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
  return !!(MAGNETIC_SETTINGS_BY_PRESET[preset] || ELECTRIC_SETTINGS_BY_PRESET[preset]);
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

/**
 * The arrows that can appear now: the velocity, every force that is acting, and the net force
 * where it adds something, which is when more than one force acts or the preset is a field demo.
 */
function availableArrows(preset: PresetName): ArrowName[] {
  const forces: ArrowName[] = [];
  if (magneticBox.checked) forces.push('magnetic');
  if (ELECTRIC_SETTINGS_BY_PRESET[preset]) forces.push('field');
  if (params.k !== 0) forces.push('charges');
  return ['velocity', ...forces, ...(isDemo(preset) || forces.length > 1 ? (['net'] as const) : [])];
}

/** List the arrows that can appear now, ticked as the user chose, and tell the scene which to draw. */
function updateLegend(): void {
  const available = availableArrows(presetSelect.value as PresetName);
  for (const name of Object.keys(legend) as ArrowName[]) {
    legend[name].hidden = !available.includes(name);
    legendBoxes[name].checked = chosenArrows.has(name);
  }
  view.setArrowKinds(available.filter((name) => chosenArrows.has(name)));
}

/** Slow motion applies only while the charges act on each other. */
function slowMotion(): boolean {
  return slowMotionBox.checked && params.k !== 0;
}

/** Show the full text, or in hidden mode only the caption; without one, hidden mode shows nothing. */
function showNotice(text: string, kind: 'warning' | 'info', caption = ''): void {
  const parts = [['full', text], ['caption', caption]].filter(([, content]) => content);
  notice.replaceChildren(
    ...parts.map(([name, content]) => Object.assign(document.createElement('span'), { className: name, textContent: content })),
  );
  notice.className = kind;
  notice.hidden = false;
}

/** End the run until Reset. */
function stop(text: string, kind: 'warning' | 'info', caption: string): void {
  running = false;
  stopped = true;
  playButton.textContent = 'Play';
  playButton.disabled = true;
  showNotice(text, kind, caption);
}

/** Point charges feel an unbounded force when opposite charges meet, so the run ends there. */
function stopForCollision(): void {
  stop(
    'A positive and a negative charge have met. For point charges the force between them has no limit here, ' +
      'so the simulation stops. Press Reset (R) to run it again.',
    'warning',
    'Collision!',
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
    stop(text, 'info', 'Charges never come back');
  } else {
    showNotice(text, 'info');
  }
}

function reset(): void {
  const preset = presetSelect.value as PresetName;
  particles = startPreset(preset, params, amount);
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
  view.setAxesVisible(preset !== 'xmas'); // the tree is drawn with its own horizontal planes
  view.update(particles, params);
  updateReadout();
}

function updateReadout(): void {
  const kinetic = kineticEnergy(particles);
  const potential = potentialEnergy(particles, params);
  const total = kinetic + potential;
  element('time').textContent = time.toFixed(1);
  // How fast the run is being watched: the chosen speed, times any slow motion.
  const rate = speed * (slowMotion() ? slowMotionRate(particles) : 1);
  element('rate').textContent = `${rate.toFixed(2)}×`;
  // Only for presets that have an adjustment.
  const adjustment = ADJUSTMENT_BY_PRESET[presetSelect.value as PresetName];
  element('adjustment-label').hidden = !adjustment;
  element('adjustment-readout').hidden = !adjustment;
  if (adjustment) {
    element('adjustment-label').textContent = adjustment.label;
    element('adjustment-readout').textContent = adjustment.format(amount);
  }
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

/** Set the speed and field controls to what the selected preset starts with, then restart. */
function choosePreset(): void {
  const preset = presetSelect.value as PresetName;
  element('preset-name').textContent = presetSelect.selectedOptions[0].textContent;
  const field = MAGNETIC_SETTINGS_BY_PRESET[preset];
  // Show only the controls that do something for this preset.
  const eField = ELECTRIC_SETTINGS_BY_PRESET[preset];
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
  const adjustment = ADJUSTMENT_BY_PRESET[preset];
  showControl(adjustment);
  if (adjustment) showAmount(adjustment, adjustment.variants[0]);
  const speedSlider = element<HTMLInputElement>('speed');
  speedSlider.value = String(PLAYBACK_SPEED_BY_PRESET[preset] ?? CONFIG.speed);
  // Setting the value from code fires no event, so send the one that applies it.
  speedSlider.dispatchEvent(new Event('input'));
  updateLegend();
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

bindSlider('speed', CONFIG.speed, (v) => {
  speed = v;
  updateReadout(); // the time rate changes, also while paused
});
/** The buttons of the current preset's parameter, with the amount that each one gives. */
let choiceButtons: { button: HTMLButtonElement; choice: number }[] = [];

function choiceButton(adjustment: Adjustment, choice: number): HTMLButtonElement {
  const button = document.createElement('button');
  button.type = 'button';
  button.role = 'radio';
  button.textContent = adjustment.format(choice);
  // A clicked button would keep the focus, and Space would press it again.
  button.addEventListener('mousedown', (event) => event.preventDefault());
  button.addEventListener('click', () => {
    showAmount(adjustment, choice);
    reset();
  });
  return button;
}

/** Build the slider or the buttons for a preset's parameter, or hide both if it has none. */
function showControl(adjustment: Adjustment | undefined): void {
  element('adjustment-slider-row').hidden = adjustment?.control !== 'slider';
  element('adjustment-button-row').hidden = adjustment?.control !== 'buttons';
  choiceButtons = [];
  if (adjustment?.control === 'slider') {
    element('adjustment-slider-label').textContent = adjustment.label;
    adjustmentSlider.min = String(adjustment.min);
    adjustmentSlider.max = String(adjustment.max);
    adjustmentSlider.step = String(adjustment.step);
  } else if (adjustment) {
    element('adjustment-button-label').textContent = adjustment.label;
    choiceButtons = adjustment.choices.map((choice) => ({ button: choiceButton(adjustment, choice), choice }));
  }
  element('adjustment-buttons').replaceChildren(...choiceButtons.map(({ button }) => button));
}

// A different amount of the parameter is a different run.
adjustmentSlider.addEventListener('input', () => {
  showAmount(ADJUSTMENT_BY_PRESET[presetSelect.value as PresetName]!, Number(adjustmentSlider.value));
  reset();
});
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

/** Pause or resume the run. */
function setRunning(value: boolean): void {
  running = value;
  playButton.textContent = running ? 'Pause' : 'Play';
}

/**
 * Switch to a preset of the current category, paused at its start. Does nothing past
 * either end, or if it is already chosen.
 */
function goToPreset(index: number): void {
  if (index < 0 || index >= presetSelect.options.length || index === presetSelect.selectedIndex) return;
  presetSelect.selectedIndex = index;
  choosePreset();
  setRunning(false);
}

/** The keys that go to a category, by the label of its group in the page. */
const CATEGORY_KEYS: Record<string, string> = { c: 'Charges only', e: 'Electric field', m: 'Magnetic field' };

/** Switch to the first preset of a category, paused at its start. Does nothing if already in that category. */
function goToCategory(label: string): void {
  if (categorySelect.value === label || !menu.has(label)) return;
  categorySelect.value = label;
  showCategory();
  choosePreset();
  setRunning(false);
}

/** Set the amount of the preset's parameter, and the control that shows it. */
function showAmount(adjustment: Adjustment, value: number): void {
  amount = value;
  if (adjustment.control === 'slider') {
    adjustmentSlider.value = String(value);
    element('adjustment-slider-value').textContent = adjustment.format(value);
  } else {
    for (const { button, choice } of choiceButtons) button.ariaChecked = String(choice === value);
  }
}

/** Start the preset again, paused, at one of the variants of its parameter. */
function chooseVariant(adjustment: Adjustment, value: number): void {
  showAmount(adjustment, value);
  reset();
  setRunning(false);
}

/** Move the speed slider by one of its steps. It stays within its range. */
function stepSpeed(direction: -1 | 1): void {
  const slider = element<HTMLInputElement>('speed');
  if (direction > 0) slider.stepUp();
  else slider.stepDown();
  // Setting the value from code fires no event, so send the one that applies it.
  slider.dispatchEvent(new Event('input'));
}

// H hides the controls (but not Play / Pause or the readout), for a clean recording.
// R restarts the run. C / E / M go to the charges-only / electric / magnetic presets. PgUp / PgDn step to the previous / next preset, Home goes to the first.
// Space or Pause pauses and resumes. Up / Down change the speed.
// 1, 2, 3... restart the preset, paused, at the first, second, third... variant of its parameter.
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
    // In the cases below, preventDefault stops a focused dropdown or slider from changing too.
    case 'home':
      event.preventDefault();
      goToPreset(0);
      break;
    case 'pageup':
      event.preventDefault();
      goToPreset(presetSelect.selectedIndex - 1);
      break;
    case 'pagedown':
      event.preventDefault();
      goToPreset(presetSelect.selectedIndex + 1);
      break;
    // A focused dropdown keeps the arrow keys, so that it can be used from the keyboard.
    case 'arrowup':
      if (event.target instanceof HTMLSelectElement) return;
      event.preventDefault();
      stepSpeed(1);
      break;
    case 'arrowdown':
      if (event.target instanceof HTMLSelectElement) return;
      event.preventDefault();
      stepSpeed(-1);
      break;
    case 'c':
    case 'e':
    case 'm':
      // Even in a dropdown, which would otherwise jump to an option that starts with the letter.
      if (event.target instanceof HTMLInputElement && event.target.type === 'text') return;
      event.preventDefault();
      goToCategory(CATEGORY_KEYS[key]);
      break;
    case ' ':
      if (typing) return;
      // Space would also press a focused button or tick a focused box, so take the focus away first.
      if (event.target instanceof HTMLElement) event.target.blur();
      event.preventDefault();
      if (!event.repeat) playButton.click();
      break;
    case 'pause':
      // A click does nothing while the button is disabled, so a stopped run stays stopped.
      if (!event.repeat) playButton.click();
      break;
    default: {
      if (typing || !/^[1-9]$/.test(key)) return;
      const adjustment = ADJUSTMENT_BY_PRESET[presetSelect.value as PresetName];
      const value = adjustment?.variants[Number(key) - 1];
      if (adjustment && value !== undefined) chooseVariant(adjustment, value);
    }
  }
});

playButton.addEventListener('click', () => setRunning(!running));
element('reset').addEventListener('click', reset);
// A clicked button would keep the focus, and the browser outlines it at the next key press.
// Buttons reached with Tab are still outlined.
for (const button of [playButton, element('reset')]) {
  button.addEventListener('mousedown', (event) => event.preventDefault());
}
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
  step(elapsed);
  requestAnimationFrame(frame);
}

/** Advance the run by `elapsed` real seconds and draw it. */
function step(elapsed: number): void {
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
}

/** Lets the video renderer drive the page. See capture.ts. */
const capture: Capture = {
  load(preset, value) {
    categorySelect.value = [...menu].find(([, options]) => options.some((o) => o.value === preset))![0];
    showCategory();
    presetSelect.value = preset;
    choosePreset();
    const adjustment = ADJUSTMENT_BY_PRESET[preset];
    if (adjustment && value !== undefined) {
      showAmount(adjustment, value);
      reset();
    }
    hiddenMode = true;
    document.body.classList.add('clean');
    setRunning(true);
  },
  step,
  status: () => ({ time, escaped: escaped.filter(Boolean).length, stopped }),
};

view.setTrailsVisible(trailsBox.checked);
view.setFieldVisible(fieldLinesBox.checked);
view.setElectricFieldVisible(eFieldLinesBox.checked);
choosePreset();
// With ?capture the renderer moves time itself.
if (new URLSearchParams(location.search).has('capture')) window.capture = capture;
else requestAnimationFrame(frame);
