import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { ARROWS, type ArrowName } from './arrows';
import { accelerationParts, type Particle, type PhysicsParams } from './physics';

const BACKGROUND = new THREE.Color(0x0b0e14);
const POSITIVE = new THREE.Color(0xff5a4f);
const NEGATIVE = new THREE.Color(0x4f9dff);
const HOME_POSITION = new THREE.Vector3(4.5, 3.2, 7.8);
/** How far the camera starts from what it looks at. */
const HOME_DISTANCE = HOME_POSITION.length();
const TRAIL_POINTS = 600;
/** Distance between trail points, so trails look the same at any playback rate. */
const TRAIL_SPACING = 0.02;

interface Body {
  mesh: THREE.Mesh;
  trail: THREE.Line;
  /** Trail positions, newest first. */
  history: Float32Array;
  arrows: Record<ArrowName, THREE.ArrowHelper>;
  material: THREE.MeshStandardMaterial;
}

export class SceneView {
  private renderer = new THREE.WebGLRenderer({ antialias: true });
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(50, 1, 0.1, 500);
  private controls: OrbitControls;
  private bodies: Body[] = [];
  private outline = new THREE.LineSegments(
    new THREE.BufferGeometry(),
    new THREE.LineBasicMaterial({ color: 0x8b93a7, transparent: true, opacity: 0.6 }),
  );
  private trailsVisible = true;
  private fieldLines = new THREE.LineSegments(
    fieldGeometry(),
    new THREE.LineBasicMaterial({ color: 0xa78bfa, transparent: true, depthWrite: false }),
  );
  private fieldVisible = true;
  private field = new THREE.Vector3();
  private arrowsVisible = false;
  private zoomedOut = false;
  private arrowKinds: readonly ArrowName[] = [];
  private electricLines = new THREE.LineSegments(
    fieldGeometry(),
    new THREE.LineBasicMaterial({ color: ARROWS.field.color, transparent: true, depthWrite: false }),
  );
  private electricLinesVisible = true;
  private electricField = new THREE.Vector3();
  private trapped = false;
  /** The X, Y and Z axes with their labels. */
  private axes = new THREE.Group();

  constructor(private container: HTMLElement) {
    this.scene.background = BACKGROUND;
    this.renderer.setPixelRatio(window.devicePixelRatio);
    container.appendChild(this.renderer.domElement);

    this.camera.position.copy(HOME_POSITION);
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;

    const grid = new THREE.GridHelper(10, 10, 0x2a3140, 0x1a1f2b);
    grid.rotation.x = Math.PI / 2; // lie in the XY plane, where the charges start
    this.axes.add(new THREE.AxesHelper(3));
    this.scene.add(grid, this.axes, this.outline, this.fieldLines, this.electricLines);
    const axisLabels: [string, THREE.Vector3Tuple][] = [
      ['X', [3.3, 0, 0]],
      ['Y', [0, 3.3, 0]],
      ['Z', [0, 0, 3.3]],
    ];
    for (const [text, position] of axisLabels) {
      const label = textSprite(text, '#8b93a7');
      label.position.set(...position);
      this.axes.add(label);
    }

    this.scene.add(new THREE.HemisphereLight(0xffffff, 0x223044, 1.6));
    const sun = new THREE.DirectionalLight(0xffffff, 1.4);
    sun.position.set(4, 6, 8);
    this.scene.add(sun);

    // Follow the container, not the window, so that CSS can place the view (see portrait mode).
    new ResizeObserver(() => this.resize()).observe(container);
    this.resize();
  }

  /** Draw a fixed wireframe made of the given edges; none clears it. */
  setAxesVisible(visible: boolean): void {
    this.axes.visible = visible;
  }

  setOutline(edges: [THREE.Vector3, THREE.Vector3][]): void {
    this.outline.geometry.dispose();
    this.outline.geometry = new THREE.BufferGeometry().setFromPoints(edges.flat());
    this.outline.visible = edges.length > 0;
  }

  /** Point the field lines along the field; stronger fields are drawn more solid. */
  setField(field: THREE.Vector3): void {
    this.field.copy(field);
    orientField(this.fieldLines, field);
    this.showField();
  }

  /** Show the uniform electric field, or the curved one of a trap if `trapped`. */
  setElectricField(field: THREE.Vector3, trapped = false): void {
    this.electricField.copy(field);
    this.trapped = trapped;
    this.electricLines.geometry.dispose();
    this.electricLines.geometry = trapped ? trapGeometry() : fieldGeometry();
    if (trapped) {
      this.electricLines.quaternion.identity();
      this.electricLines.material.opacity = 0.3;
    } else {
      orientField(this.electricLines, field);
    }
    this.showElectricField();
  }

  setElectricFieldVisible(visible: boolean): void {
    this.electricLinesVisible = visible;
    this.showElectricField();
  }

  private showElectricField(): void {
    this.electricLines.visible = this.electricLinesVisible && (this.trapped || this.electricField.lengthSq() > 0);
  }

  setFieldVisible(visible: boolean): void {
    this.fieldVisible = visible;
    this.showField();
  }

  private showField(): void {
    this.fieldLines.visible = this.fieldVisible && this.field.lengthSq() > 0;
  }

  setArrowsVisible(visible: boolean): void {
    this.arrowsVisible = visible;
  }

  /** Which of the arrows are drawn, when arrows are on. */
  setArrowKinds(kinds: readonly ArrowName[]): void {
    this.arrowKinds = kinds;
  }

  /** Replace all bodies, clearing their trails. */
  setParticles(particles: Particle[]): void {
    for (const { mesh, trail, arrows } of this.bodies) this.scene.remove(mesh, trail, ...Object.values(arrows));

    this.bodies = particles.map((p) => {
      const color = p.charge > 0 ? POSITIVE : NEGATIVE;

      const material = new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.35 });
      const mesh = new THREE.Mesh(new THREE.SphereGeometry(0.14, 32, 16), material);
      mesh.position.copy(p.position);
      const sign = textSprite(p.charge > 0 ? '+' : '−', '#ffffff');
      sign.position.y = 0.3;
      mesh.add(sign);

      const history = new Float32Array(TRAIL_POINTS * 3);
      for (let i = 0; i < TRAIL_POINTS; i++) p.position.toArray(history, i * 3);

      // Fade each trail into the background towards its oldest point.
      const colors = new Float32Array(TRAIL_POINTS * 3);
      const faded = new THREE.Color();
      for (let i = 0; i < TRAIL_POINTS; i++) {
        faded.copy(color).lerp(BACKGROUND, i / (TRAIL_POINTS - 1)).toArray(colors, i * 3);
      }

      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', new THREE.BufferAttribute(history, 3));
      geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
      const trail = new THREE.Line(geometry, new THREE.LineBasicMaterial({ vertexColors: true }));
      trail.frustumCulled = false;
      trail.visible = this.trailsVisible;

      const arrows = Object.fromEntries(
        (Object.keys(ARROWS) as ArrowName[]).map((name) => [name, arrowHelper(name)]),
      ) as Record<ArrowName, THREE.ArrowHelper>;

      this.scene.add(mesh, trail, ...Object.values(arrows));
      return { mesh, trail, history, arrows, material };
    });
  }

  /** Fade the charges that have escaped, to show that they are left behind. */
  setEscaped(escaped: readonly boolean[]): void {
    this.bodies.forEach(({ material }, i) => {
      material.transparent = !!escaped[i];
      material.opacity = escaped[i] ? 0.35 : 1;
      material.needsUpdate = true;
    });
  }

  /**
   * Move the camera back, never in, so that the charges stay in view. Charges that
   * are ignored do not count, so the camera stops following those that escaped.
   */
  zoomToFit(particles: Particle[], ignore: readonly boolean[]): void {
    let radius = 0;
    particles.forEach((p, i) => {
      if (!ignore[i]) radius = Math.max(radius, p.position.distanceTo(this.controls.target));
    });
    const half = Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2)) * Math.min(1, this.camera.aspect);
    const wanted = (radius * 1.15) / half;
    const offset = this.camera.position.clone().sub(this.controls.target);
    const distance = offset.length();
    if (wanted <= distance) return;
    offset.multiplyScalar((distance + (wanted - distance) * 0.05) / distance);
    this.camera.position.copy(this.controls.target).add(offset);
    this.zoomedOut = true;
  }

  /** Undo the zoom of zoomToFit, keeping the direction that the user is looking from. */
  resetZoom(): void {
    if (!this.zoomedOut) return;
    const offset = this.camera.position.clone().sub(this.controls.target);
    this.camera.position.copy(this.controls.target).add(offset.setLength(HOME_DISTANCE));
    this.zoomedOut = false;
  }

  /** Extend the trails. Call after every physics step so that tight turns stay smooth. */
  record(particles: Particle[]): void {
    this.bodies.forEach(({ history }, i) => {
      const { x, y, z } = particles[i].position;
      // Point 0 follows the particle; it is kept once it is far enough from point 1.
      particles[i].position.toArray(history, 0);
      if (Math.hypot(x - history[3], y - history[4], z - history[5]) >= TRAIL_SPACING) {
        history.copyWithin(3, 0, history.length - 3);
      }
    });
  }

  /** Move the spheres to the particles' positions and redraw the trails. */
  update(particles: Particle[], params: PhysicsParams): void {
    // The charges' part is all zero while their force is off (k = 0).
    const parts = accelerationParts(particles, params);
    this.bodies.forEach(({ mesh, trail, arrows }, i) => {
      const p = particles[i];
      mesh.position.copy(p.position);
      const magnetic = new THREE.Vector3().crossVectors(p.velocity, this.field).multiplyScalar(p.charge);
      const field = parts.field[i].multiplyScalar(p.mass);
      const charges = parts.charges[i].multiplyScalar(p.mass);
      const net = magnetic.clone().add(field).add(charges).addScaledVector(parts.spring[i], p.mass);
      this.showArrow('velocity', arrows.velocity, p.position, p.velocity);
      this.showArrow('magnetic', arrows.magnetic, p.position, magnetic);
      this.showArrow('field', arrows.field, p.position, field);
      this.showArrow('charges', arrows.charges, p.position, charges);
      this.showArrow('net', arrows.net, p.position, net);
      trail.geometry.attributes.position.needsUpdate = true;
    });
  }

  setTrailsVisible(visible: boolean): void {
    this.trailsVisible = visible;
    for (const { trail } of this.bodies) trail.visible = visible;
  }

  render(): void {
    this.controls.update();
    this.renderer.render(this.scene, this.camera);
  }

  /** Draw a vector starting at a particle; hidden when switched off or negligible. */
  private showArrow(name: ArrowName, arrow: THREE.ArrowHelper, from: THREE.Vector3, vector: THREE.Vector3): void {
    const length = vector.length();
    arrow.visible = this.arrowsVisible && this.arrowKinds.includes(name) && length > 0.01;
    if (!arrow.visible) return;
    arrow.position.copy(from);
    arrow.setDirection(vector.clone().divideScalar(length));
    arrow.setLength(length, Math.min(0.2, length / 3), Math.min(0.12, length / 5));
  }

  private resize(): void {
    const { clientWidth: width, clientHeight: height } = this.container;
    if (!width || !height) return;
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
  }
}

/** A hidden arrow in the colour that the legend shows for it. */
function arrowHelper(name: ArrowName): THREE.ArrowHelper {
  const arrow = new THREE.ArrowHelper();
  arrow.setColor(ARROWS[name].color);
  arrow.visible = false;
  return arrow;
}

/** Point the lines along the field; stronger fields are drawn more solid. */
function orientField(lines: THREE.LineSegments<THREE.BufferGeometry, THREE.LineBasicMaterial>, field: THREE.Vector3): void {
  const strength = field.length();
  if (strength > 0) lines.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), field.clone().normalize());
  lines.material.opacity = Math.min(0.35, 0.1 + 0.08 * strength);
}

/** A lattice of lines along +Z, each with an arrowhead showing the direction. */
function fieldGeometry(): THREE.BufferGeometry {
  const points: THREE.Vector3[] = [];
  for (const x of [-4.5, -1.5, 1.5, 4.5]) {
    for (const y of [-4.5, -1.5, 1.5, 4.5]) {
      const tip = new THREE.Vector3(x, y, 1.5);
      points.push(new THREE.Vector3(x, y, -4), new THREE.Vector3(x, y, 4));
      for (const side of [-0.12, 0.12]) {
        points.push(tip, new THREE.Vector3(x + side, y, 1.2), tip, new THREE.Vector3(x, y + side, 1.2));
      }
    }
  }
  return new THREE.BufferGeometry().setFromPoints(points);
}

/**
 * Field lines of the parabola's trap in the XY plane, centred on the origin.
 * With E proportional to -(x, 4y) they are the curves y = c x⁴, pointing inwards.
 */
function trapGeometry(): THREE.BufferGeometry {
  const size = 4;
  const steps = 40;
  // Where each line starts, in the upper right quarter.
  const starts = [[size, 0], [size, 0.5], [size, 1.5], [size, 3], [3, size], [2, size], [1, size], [0, size]];
  const points: THREE.Vector3[] = [];
  for (const [startX, startY] of starts) {
    for (const sx of startX ? [-1, 1] : [1]) {
      for (const sy of startY ? [-1, 1] : [1]) {
        const at = (t: number) => {
          // t runs from 0 at the centre to 1 at the start of the line.
          const y = startX ? startY * t ** 4 : startY * t;
          return new THREE.Vector3(sx * startX * t, sy * y, 0);
        };
        for (let i = 0; i < steps; i++) points.push(at(i / steps), at((i + 1) / steps));

        const tip = at(0.75);
        const back = at(0.8).sub(tip).setLength(0.25);
        const across = new THREE.Vector3(-back.y, back.x, 0).multiplyScalar(0.5);
        points.push(tip, tip.clone().add(back).add(across), tip, tip.clone().add(back).sub(across));
      }
    }
  }
  return new THREE.BufferGeometry().setFromPoints(points);
}

function textSprite(text: string, color: string): THREE.Sprite {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  ctx.font = 'bold 52px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = color;
  ctx.fillText(text, 32, 32);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, depthTest: false }));
  sprite.scale.set(0.32, 0.32, 1);
  return sprite;
}
