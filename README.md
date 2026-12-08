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
- Optional uniform external electric field, along X, Y or Z.
- The Parabola preset instead uses a field that grows with distance from a centre.
- Optional uniform external magnetic field, along X, Y or Z. The magnetic fields made by the moving charges are ignored.
- No radiation, damping or walls.
- Slow motion (on by default) lowers the playback rate when any two charges are within 1 unit of each other, down to 0.1×. It does not change the physics. Settings are in `src/playback.ts`.

## Sound

Off by default. A tone is heard only while the net acceleration of some charge is above a threshold (4), mostly in close encounters. It gets louder and higher as the acceleration grows. Settings are in `src/sound.ts`.

## Presets

The dropdown groups them into charges only, electric field and magnetic field. Field controls appear only for the matching group.

- **At rest**: released with no velocity. By symmetry each charge stays on its own axis, so the motion is a flat in-and-out oscillation through the origin.
- **Swirl**: initial velocities with Z components, giving 3D motion.
- **Random nudge**: small random velocities, different on every reset.
- **Orbiting pair**: one positive and one negative charge circling each other.
- **Spinning square**: alternating charges rotating as a square. One corner is slightly offset, so it breaks up after a while.
- **Tetrahedron**: released at rest from the corners of a regular tetrahedron.
- **Colliding pairs**: two orbiting pairs fired at each other. At the default settings, two of the charges swap into a new pair and the other two fly off alone.
- **Cube**: eight alternating charges. It pulses symmetrically, then flies apart once rounding errors break the symmetry.
- **Octahedron**: positives on X, negatives on Y, and one of each on Z.

Electric field demos. The charges do not act on each other unless you switch the electric force between charges on (Dipole starts with it on).

1. **Parabola**: one charge swinging back and forth along a parabola, low at both ends and high in the middle. Its field is not uniform: it pulls back towards a centre, twice as fast in Y as in X, so it has no strength or axis controls. Its field lines curve in towards that centre. Electric field lines are green, like the electric force arrows.
2. **Parabola with anchors**: the same swing, with a charge circling under each end. Each of those is held by its own spring-like trap and is shielded from the parabola's field. The electric force between charges starts on. The base charges are only 0.01 in size, so the swinging charge drifts slowly from the exact parabola; switch it off to see the exact one.
3. **Opposite signs**: the field bends the positive and negative charges opposite ways.
4. **Launch angles**: three charges with the same speed at 30°, 45° and 60°.
5. **Dipole**: a bound positive and negative pair that the field twists back and forth.

Magnetic field demos, each showing one idea. The charges do not act on each other unless you switch the electric force on, which every demo with more than one charge allows. The magnetic force can be switched off too. Each force's arrows and legend entry appear only while it is on.

1. **One charge**: goes round a circle, because the force is at right angles to its motion. A checkbox flips the sign of the charge.
2. **Opposite signs**: a positive and a negative charge circling each other. The electric force starts on; switch it off and they turn opposite ways on separate circles.
3. **Fast and slow**: the faster charge makes the bigger circle, and both take the same time per lap.
4. **Helix**: the motion along the field carries on, while the motion across it circles.
5. **Trap**: two positive charges that would fly apart are held together by the field, tracing a scalloped ring. The electric force starts on.

Tetrahedron, Cube and Octahedron also draw a wireframe of their starting shape.

Constants are in `src/presets/presetBase.ts`. Electric presets are in `src/presets/index.ts`, magnetic ones in `src/presets/magneticPresets.ts`, electric field ones in `src/presets/electricPresets.ts`.
