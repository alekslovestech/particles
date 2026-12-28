import type { Shot } from './types';

function stamp(seconds: number): string {
  return new Date(Math.round(seconds * 1000)).toISOString().slice(11, 23).replace('.', ',');
}

/** The spoken lines of all shots as an .srt file. A line lasts until the next one, or the end of its shot. */
export function subtitles(shots: Shot[]): string {
  const lines: string[] = [];
  let start = 0;
  for (const { seconds, say = [] } of shots) {
    say.forEach(([at, text], i) => {
      const end = say[i + 1]?.[0] ?? seconds;
      lines.push(`${lines.length + 1}\n${stamp(start + at)} --> ${stamp(start + end)}\n${text}\n`);
    });
    start += seconds;
  }
  return lines.join('\n');
}
