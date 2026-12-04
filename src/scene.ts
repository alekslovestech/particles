import * as THREE from 'three';
import type { Vector3Tuple } from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import type { Particle } from './physics';

const BACKGROUND = new THREE.Color(0x0b0e14);
const POSITIVE = new THREE.Color(0xff5a4f);
const NEGATIVE = new THREE.Color(0x4f9dff);
const TRAIL_POINTS = 600;
/** Distance between trail points, so trails look the same at any playback rate. */
const TRAIL_SPACING = 0.02;

interface Body {
  mesh: THREE.Mesh;
  trail: THREE.Line;
  /** Trail positions, newest first. */
  history: Float32Array;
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

  constructor(container: HTMLElement) {
    this.scene.background = BACKGROUND;
    this.renderer.setPixelRatio(window.devicePixelRatio);
    container.appendChild(this.renderer.domElement);

    this.camera.position.set(4.5, 3.2, 7.8);
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;

    const grid = new THREE.GridHelper(10, 10, 0x2a3140, 0x1a1f2b);
    grid.rotation.x = Math.PI / 2; // lie in the XY plane, where the charges start
    this.scene.add(grid, new THREE.AxesHelper(3), this.outline);
    const axisLabels: [string, Vector3Tuple][] = [
      ['X', [3.3, 0, 0]],
      ['Y', [0, 3.3, 0]],
      ['Z', [0, 0, 3.3]],
    ];
    for (const [text, position] of axisLabels) {
      const label = textSprite(text, '#8b93a7');
      label.position.set(...position);
      this.scene.add(label);
    }

    this.scene.add(new THREE.HemisphereLight(0xffffff, 0x223044, 1.6));
    const sun = new THREE.DirectionalLight(0xffffff, 1.4);
    sun.position.set(4, 6, 8);
    this.scene.add(sun);

    window.addEventListener('resize', () => this.resize());
    this.resize();
  }

  /** Draw a fixed wireframe made of the given edges; none clears it. */
  setOutline(edges: [Vector3Tuple, Vector3Tuple][]): void {
    this.outline.geometry.dispose();
    this.outline.geometry = new THREE.BufferGeometry().setFromPoints(
      edges.flat().map((point) => new THREE.Vector3(...point)),
    );
    this.outline.visible = edges.length > 0;
  }

  /** Replace all bodies, clearing their trails. */
  setParticles(particles: Particle[]): void {
    for (const { mesh, trail } of this.bodies) this.scene.remove(mesh, trail);

    this.bodies = particles.map((p) => {
      const color = p.charge > 0 ? POSITIVE : NEGATIVE;

      const mesh = new THREE.Mesh(
        new THREE.SphereGeometry(0.14, 32, 16),
        new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.35 }),
      );
      mesh.position.set(...p.position);
      const sign = textSprite(p.charge > 0 ? '+' : '−', '#ffffff');
      sign.position.y = 0.3;
      mesh.add(sign);

      const history = new Float32Array(TRAIL_POINTS * 3);
      for (let i = 0; i < TRAIL_POINTS; i++) history.set(p.position, i * 3);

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

      this.scene.add(mesh, trail);
      return { mesh, trail, history };
    });
  }

  /** Extend the trails. Call after every physics step so that tight turns stay smooth. */
  record(particles: Particle[]): void {
    this.bodies.forEach(({ history }, i) => {
      const [x, y, z] = particles[i].position;
      // Point 0 follows the particle; it is kept once it is far enough from point 1.
      history.set(particles[i].position, 0);
      if (Math.hypot(x - history[3], y - history[4], z - history[5]) >= TRAIL_SPACING) {
        history.copyWithin(3, 0, history.length - 3);
      }
    });
  }

  /** Move the spheres to the particles' positions and redraw the trails. */
  update(particles: Particle[]): void {
    this.bodies.forEach(({ mesh, trail }, i) => {
      mesh.position.set(...particles[i].position);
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

  private resize(): void {
    this.camera.aspect = window.innerWidth / window.innerHeight;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(window.innerWidth, window.innerHeight);
  }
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
