/** yarn video:probe <preset> [amount] [seconds]: at which second of video things happen in a run. */
import { PRESET_BUILDERS, type PresetName } from '../src/presets';
import { FPS, loadRun, openApp } from './app';

const [preset, amount, seconds = '60'] = process.argv.slice(2);
if (!preset || !(preset in PRESET_BUILDERS)) {
  throw new Error(`Usage: yarn video:probe <preset> [amount] [seconds]. Presets: ${Object.keys(PRESET_BUILDERS).join(', ')}`);
}

const { page, close } = await openApp(1);
await loadRun(page, preset as PresetName, amount === undefined ? undefined : Number(amount));
let escaped = 0;
for (let frame = 1; frame <= Number(seconds) * FPS; frame++) {
  const status = await page.evaluate((s) => {
    window.capture!.step(s);
    return window.capture!.status();
  }, 1 / FPS);
  const at = `${(frame / FPS).toFixed(1)} s (simulation time ${status.time.toFixed(1)})`;
  if (status.escaped > escaped) console.log(`${at}: ${status.escaped} escaped`);
  escaped = status.escaped;
  if (status.stopped) {
    console.log(`${at}: the run ends`);
    break;
  }
}
console.log('done');
await close();
