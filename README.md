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
- Optional uniform external magnetic field, along X, Y or Z. The magnetic fields made by the moving charges are ignored.
- No radiation, damping or walls.
- Slow motion (on by default) lowers the playback rate when any two charges are within 1 unit of each other, down to 0.1×. It does not change the physics. Settings are in `src/playback.ts`.

## Sound

Off by default. A tone is heard only while the net acceleration of some charge is above a threshold (4), mostly in close encounters. It gets louder and higher as the acceleration grows. Settings are in `src/sound.ts`.

## Presets

The dropdown groups them into electric-only and magnetic. The field controls appear only for the magnetic ones.

- **At rest**: released with no velocity. By symmetry each charge stays on its own axis, so the motion is a flat in-and-out oscillation through the origin.
- **Swirl**: initial velocities with Z components, giving 3D motion.
- **Random nudge**: small random velocities, different on every reset.
- **Orbiting pair**: one positive and one negative charge circling each other.
- **Spinning square**: alternating charges rotating as a square. One corner is slightly offset, so it breaks up after a while.
- **Tetrahedron**: released at rest from the corners of a regular tetrahedron.
- **Colliding pairs**: two orbiting pairs fired at each other. At the default settings, two of the charges swap into a new pair and the other two fly off alone.
- **Cube**: eight alternating charges. It pulses symmetrically, then flies apart once rounding errors break the symmetry.
- **Octahedron**: positives on X, negatives on Y, and one of each on Z.

Magnetic field demos, each showing one idea. The charges do not act on each other unless you switch the electric force on, which every demo with more than one charge allows. The magnetic force can be switched off too. Each force's arrows and legend entry appear only while it is on.

1. **One charge**: goes round a circle, because the force is at right angles to its motion. A checkbox flips the sign of the charge.
2. **Opposite signs**: a positive and a negative charge circling each other. The electric force starts on; switch it off and they turn opposite ways on separate circles.
3. **Fast and slow**: the faster charge makes the bigger circle, and both take the same time per lap.
4. **Helix**: the motion along the field carries on, while the motion across it circles.
5. **Trap**: two positive charges that would fly apart are held together by the field, tracing a scalloped ring. The electric force starts on.

Tetrahedron, Cube and Octahedron also draw a wireframe of their starting shape.

Constants are in `src/presetBase.ts`. Electric presets are in `src/presets.ts`, magnetic ones in `src/magneticPresets.ts`.
