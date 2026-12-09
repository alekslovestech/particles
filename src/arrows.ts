/** The arrows drawn on each charge. The scene and the legend both take their colours from here. */
export const ARROWS = {
  velocity: { label: 'Velocity', color: '#ffffff' },
  magnetic: { label: 'Magnetic force', color: '#ffd24a' },
  field: { label: 'Electric field force', color: '#4ade80' },
  charges: { label: 'Force from other charges', color: '#38bdf8' },
  net: { label: 'Net force', color: '#f472b6' },
} as const;

export type ArrowName = keyof typeof ARROWS;
