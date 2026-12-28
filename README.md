# Charged particles

A 3D mock-up of point charges interacting through Coulomb's law, with convenient constants (k = 1, charge = ±1, mass = 1). Two positive charges start on the X axis and two negative charges on the Y axis.

```
yarn install
yarn dev        # open the printed URL
yarn test
yarn build
```

## Model

- Softened Coulomb force: `F = k q1 q2 r / (|r|² + ε²)^(3/2)`. Same-sign charges repel, opposite charges attract. ε keeps the force finite when charges meet, so they pass through each other.
- Velocity Verlet integration with a fixed timestep.
- Optional uniform external electric field, along X, Y or Z.
- The Parabola preset instead uses a field that grows with distance from a centre.
- Optional uniform external magnetic field, along X, Y or Z. The magnetic fields made by the moving charges are ignored.
- No radiation, damping or walls.
- Slow motion (on by default) lowers the playback rate when any two charges are within 1 unit of each other, down to 0.1×. It does not change the physics. Settings are in `src/playback.ts`.
- The Time rate readout is the chosen speed times the slow-motion factor.

## Sound

Off by default. A tone is heard only while the net acceleration of some charge is above a threshold (4), mostly in close encounters. It gets louder and higher as the acceleration grows. Settings are in `src/sound.ts`.

## Presets

Choosing a preset sets the playback speed to its own default (the speed slider can still change it):

- 5: spinning square
- 2.5: 1 positive, 1 negative, moving
- 2: 3 charges
- 1.5: 2 positive charges
- 0.5: 1 positive, 1 negative
- 1: all the others

Two dropdowns: a category (charges only, electric field or magnetic field) and the presets in it. Field controls appear only for the field categories. Arrows show each charge's velocity and every force acting on it, as separate arrows: the magnetic force, the force from the electric field and the force from the other charges. The net force is offered too, where more than one force acts or in a field demo, and starts off. Each kind has a checkbox in the legend, and the choice carries over from one preset to the next. The spring that holds each anchor in place is not drawn separately, but it is part of the net force. Whenever a positive and a negative charge get closer than the softening length (with the force between charges on), the run stops with a message, since point charges feel an unbounded force there. In hidden mode (H) the messages that end a run are shortened to a caption, "Collision!" or "Charges never come back", and the others are left out. Reset starts it again. In the charges-only presets, a charge that is far from the centre, moving outward, and has more energy than the pull of the others can take back is marked as escaped: it fades, a note gives the speed it will coast at, the camera keeps zooming out until then, and the run stops once at most one charge is left that can still interact. This does not apply with an outside field, where "escaping" has no fixed meaning.

- **2 positive charges**: two positive charges released at rest. They push each other apart and keep gaining speed, which levels off as they go to infinity.
- **1 positive, 1 negative**: a positive and a negative charge released at rest. They fall together, and the simulation stops with a message when they meet.
- **1 positive, 1 negative, moving**: one positive and one negative charge circling each other. A Launch speed slider scales their starting speed, where 1 is the speed that holds a circle: below 1 they swing in on an ellipse, at 0 they fall straight in, above 1 they swing further out, and from about 1.4 they escape. Changing it restarts the run.
- **3 charges** (the default): two positive charges and one negative, released at rest. The negative swings in towards the pair while the pair spreads apart, then they swap back, and no two charges get close.
- **4 charges**: released with no velocity, the positive charges half as far out as the negative ones. By symmetry each charge stays on its own axis, and the two pairs take turns swinging in towards the centre.
- **Spinning square**: alternating charges rotating as a symmetric square. The One particle moved buttons push one charge outward by 0%, 0.005%, 0.5% or 5% of its distance from the centre (0, 0.0001, 0.01 or 0.1 length units); choosing one restarts the run. With nothing moved it keeps its shape for a long time, but balanced does not mean stable: any offset grows exponentially, and even the rounding error of the computer breaks the square up at around 107 time units. A smaller move only delays the breakup: it comes at about 11 for 5%, 18 for 0.5%, 34 for 0.005%, and 107 for 0%, so a move a hundred times smaller takes about twice as long, and each factor of ten adds about 7 time units. Once it breaks, one charge is flung out.
- **Tetrahedron**: released at rest from the corners of a regular tetrahedron.

Electric field demos. The charges do not act on each other unless you switch the electric force between charges on (Dipole starts with it on).

1. **Parabola**: one charge swinging back and forth along a parabola, low at both ends and high in the middle. Its field is not uniform: it pulls back towards a centre, twice as fast in Y as in X, so it has no strength or axis controls. Its field lines curve in towards that centre. Electric field lines are green, like the electric field force arrows.
2. **Parabola with anchors**: the same swing, with a charge circling under each end. Each of those is held by its own spring-like trap and is shielded from the parabola's field. The electric force between charges starts on. The base charges are only 0.01 in size, so the swinging charge drifts slowly from the exact parabola; switch it off to see the exact one.
3. **Opposite signs**: the field bends the positive and negative charges opposite ways.
4. **Launch angles**: three charges with the same speed at 30°, 45° and 60°.
5. **Dipole**: a bound positive and negative pair circling in a weak field, which stretches and tilts the orbit. The field is just under what it takes to pull the pair apart: raise it a little and the pair breaks up after a delay that is hard to predict.

Magnetic field demos, each showing one idea. The charges do not act on each other unless you switch the electric force on, which every demo with more than one charge allows. The magnetic force can be switched off too. Each force's arrows and legend entry appear only while it is on.

1. **One charge**: goes round a circle, because the force is at right angles to its motion. A checkbox flips the sign of the charge.
2. **Opposite signs**: a positive and a negative charge circling each other. The electric force starts on; switch it off and they turn opposite ways on separate circles.
3. **Fast and slow**: the faster charge makes the bigger circle, and both take the same time per lap.
4. **Helix**: the motion along the field carries on, while the motion across it circles.
5. **Trap**: two positive charges that would fly apart are held together by the field, tracing a scalloped ring. The electric force starts on.

Tetrahedron also draws a wireframe of its starting shape.

## Videos

Vertical videos are rendered from the app itself, frame by frame, so they look the same on every render. Each video is one file in `video/specs/`: the preset, and a list of shots with their parameter, length and spoken lines. The spoken lines are not drawn; they go to an `.srt` file.

- `yarn video:probe square 0.0001` prints at which second of video charges escape and the run ends, for timing a script.
- `yarn video square --draft` makes a quick 540×960 rough cut.
- `yarn video square` makes the final 1080×1920, 30 fps video.

The output goes to `video/out/`. Rendering uses the installed Chrome; set `CHROME_PATH` if it is not in the usual Windows place. `yarn test` checks every spec against the presets.

## Keys

- H hides or shows the controls, for a clean recording; the readout then shows only the time and the preset's parameter. Space or Pause pauses and resumes. R restarts.
- PgUp / PgDn step to the previous / next preset, Home goes to the first. C, E and M go to the first preset of the charges-only, electric field and magnetic field category. Up / Down change the speed, except in a focused dropdown, where they move through its options.
- 1, 2, 3 restart the preset, paused, at its first, second, third variant of its parameter, where it has one: the orbit has launch speeds 1, 0.7 and 1.45, and the square moves one particle by 0%, 0.5% and 0.005%. The Simulation readout shows the current one.

Constants are in `src/presets/presetBase.ts`. Charges-only presets are in `src/presets/plainPresets.ts`, magnetic ones in `src/presets/magneticPresets.ts`, electric field ones in `src/presets/electricPresets.ts`.
