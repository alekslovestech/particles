# Charged particles

A 3D mock-up of point charges interacting through Coulomb's law, with convenient constants (k = 1, charge = ±1, mass = 1). Two positive charges start on the X axis and two negative charges on the Y axis.

```
yarn install
yarn dev        # open the printed URL
yarn test
yarn build
```

## Model

- Softened Coulomb force: `F = k q1 q2 r / (|r|² + ε²)^(3/2)`. Like charges repel, opposite charges attract. ε keeps the force finite when charges meet, so they pass through each other.
- Velocity Verlet integration with a fixed timestep.
- No magnetic effects, radiation, damping or walls.
- Slow motion (on by default) lowers the playback rate when any two charges are within 1 unit of each other, down to 0.1×. It does not change the physics. Settings are in `src/playback.ts`.

## Presets

- **At rest**: released with no velocity. By symmetry each charge stays on its own axis, so the motion is a flat in-and-out oscillation through the origin.
- **Swirl**: initial velocities with Z components, giving 3D motion.
- **Random nudge**: small random velocities, different on every reset.
- **Orbiting pair**: one positive and one negative charge circling each other.
- **Spinning square**: alternating charges rotating as a square. One corner is slightly offset, so it breaks up after a while.
- **Tetrahedron**: released at rest from the corners of a regular tetrahedron.
- **Colliding pairs**: two orbiting pairs fired at each other. At the default settings, two of the charges swap into a new pair and the other two fly off alone.
- **Cube**: eight alternating charges. It pulses symmetrically, then flies apart once rounding errors break the symmetry.
- **Octahedron**: positives on X, negatives on Y, and one of each on Z.

Tetrahedron, Cube and Octahedron also draw a wireframe of their starting shape.

Constants are in `src/presets.ts`.
