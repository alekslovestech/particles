/** yarn video <spec> [--draft]: render video/specs/<spec>.ts to video/out, as .mp4 and .srt. */
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import ffmpeg from 'ffmpeg-static';
import { FPS, loadRun, openApp } from './app';
import { subtitles } from './subtitles';
import { problems, type VideoSpec } from './types';

const args = process.argv.slice(2);
const draft = args.includes('--draft');
const name = args.find((a) => !a.startsWith('--'));
if (!name) throw new Error('Usage: yarn video <spec> [--draft]');

const spec: VideoSpec = (await import(`./specs/${name}.ts`)).default;
const wrong = problems(spec);
if (wrong.length) throw new Error(`video/specs/${name}.ts:\n${wrong.join('\n')}`);

const out = fileURLToPath(new URL('out/', import.meta.url));
mkdirSync(out, { recursive: true });
const base = `${out}${name}${draft ? '-draft' : ''}`;
writeFileSync(`${base}.srt`, subtitles(spec.shots));

// A draft is half the size and compressed quickly, with the same timing.
const { page, close } = await openApp(draft ? 1 : 2);
await page.addStyleTag({ content: readFileSync(new URL('video.css', import.meta.url), 'utf8') });
await page.evaluate(() => document.body.append(Object.assign(document.createElement('div'), { id: 'video-note' })));

const quality = draft ? ['-preset', 'veryfast', '-crf', '26'] : ['-preset', 'slow', '-crf', '16'];
const encoder = spawn(
  ffmpeg!,
  ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', String(FPS), '-i', '-',
    '-c:v', 'libx264', ...quality, '-pix_fmt', 'yuv420p', '-movflags', '+faststart', `${base}.mp4`],
  { stdio: ['pipe', 'inherit', 'inherit'] },
);
const encoded = once(encoder, 'close');

for (const [index, shot] of spec.shots.entries()) {
  console.log(`shot ${index + 1} of ${spec.shots.length}`);
  await loadRun(page, spec.preset, shot.amount, shot.from);
  const frames = Math.round(shot.seconds * FPS);
  for (let i = 0; i < frames; i++) {
    await page.evaluate(
      (seconds, note, lit, hideParameter) => {
        document.body.classList.toggle('no-parameter', hideParameter);
        document.getElementById('readout')!.classList.toggle('flash', lit);
        document.getElementById('video-note')!.textContent = note;
        window.capture!.step(seconds);
      },
      1 / FPS,
      i < 2.5 * FPS ? (shot.note ?? '') : '',
      !!shot.highlight && i < 1.2 * FPS && i % 18 < 12,
      !!shot.hideParameter,
    );
    const frame = await page.screenshot({ type: 'png' });
    if (!encoder.stdin.write(frame)) await once(encoder.stdin, 'drain');
  }
  const { stopped } = await page.evaluate(() => window.capture!.status());
  if (stopped) console.warn(`shot ${index + 1}: the run ended during the shot, so its last frames are still`);
}

encoder.stdin.end();
const [code] = await encoded;
await close();
if (code !== 0) throw new Error(`ffmpeg failed with code ${code}`);
console.log(`${base}.mp4\n${base}.srt`);
