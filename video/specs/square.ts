/** The spinning square: what does it take to break it up? */
import type { VideoSpec } from '../types';

export default {
  preset: 'square',
  shots: [
    {
      amount: 0,
      seconds: 6,
      hideParameter: true,
      say: [
        [0, 'What if instead of 2 charged particles, we have 4?'],
        [3, 'They seem to spin around in a circle, happily ever after.'],
      ],
    },
    {
      amount: 0.1,
      seconds: 6,
      highlight: true,
      say: [
        [0, 'Move one particle out just 5%.'],
        [2.5, "It doesn't even finish a turn."],
      ],
    },
    {
      amount: 0.0001,
      seconds: 14,
      highlight: true,
      say: [
        [0, 'Now move it a thousand times less.'],
        [3, 'It looks fine...'],
        [5, 'but the error is growing...'],
        [7.5, 'and there it goes.'],
        [9.3, 'A thousand times less only bought it three times longer.'],
        [12.3, "Small errors don't stay small."],
      ],
    },
    {
      amount: 0,
      seconds: 6,
      highlight: true,
      say: [
        [0, 'So what about the first one, where nothing moved?'],
        [3.5, 'What if we just wait?'],
      ],
    },
    {
      amount: 0,
      from: 15,
      seconds: 12.5,
      note: 'a few turns later...',
      say: [
        [7.5, 'Nobody touched it.'],
        [9, "That's unstable equilibrium: balanced, but not stable."],
      ],
    },
  ],
} satisfies VideoSpec;
