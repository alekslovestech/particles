/** The arrows drawn on each charge. The scene and the legend both take their colours from here. */
export const ARROWS = {
  velocity: { label: 'Velocity', color: '#ffffff' },
  magnetic: { label: 'Magnetic force', color: '#ffd24a' },
  electric: { label: 'Electric force', color: '#4ade80' },
} as const;

export type ArrowName = keyof typeof ARROWS;
