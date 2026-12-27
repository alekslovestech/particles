import { describe, expect, it } from 'vitest';
import { subtitles } from './subtitles';
import { problems, type VideoSpec } from './types';

const specs = import.meta.glob<VideoSpec>('./specs/*.ts', { eager: true, import: 'default' });

describe.each(Object.entries(specs))('%s', (_, spec) => {
  it('fits the app', () => expect(problems(spec)).toEqual([]));
});

describe('problems', () => {
  it('rejects an amount that the preset does not offer and a line outside its shot', () => {
    const found = problems({ preset: 'square', shots: [{ amount: 0.5, seconds: 2, say: [[3, 'late']] }] });
    expect(found).toHaveLength(2);
  });

  it('asks for the amount of a preset that has a parameter', () => {
    expect(problems({ preset: 'square', shots: [{ seconds: 2 }] })).toEqual(['shot 1: amount is missing']);
  });
});

describe('subtitles', () => {
  it('times each line within the whole video', () => {
    const shots = [{ seconds: 2, say: [[0, 'one']] }, { seconds: 3, say: [[1, 'two']] }] satisfies VideoSpec['shots'];
    expect(subtitles(shots)).toBe(
      '1\n00:00:00,000 --> 00:00:02,000\none\n\n2\n00:00:03,000 --> 00:00:05,000\ntwo\n',
    );
  });
});
