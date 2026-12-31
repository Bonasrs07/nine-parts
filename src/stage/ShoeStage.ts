import {
  AmbientLight,
  Box3,
  Color,
  DirectionalLight,
  Group,
  Mesh,
  MeshStandardMaterial,
  NeutralToneMapping,
  PerspectiveCamera,
  PlaneGeometry,
  PMREMGenerator,
  Raycaster,
  Scene,
  ShadowMaterial,
  Vector2,
  Vector3,
  WebGLRenderer,
} from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { isPartId, PART_IDS, type Colors, type PartId } from '../../engine/parts';
import { materialsFor } from '../../engine/materials';

/** Where each part goes when the shoe is taken apart, in metres. */
const APART: Record<PartId, readonly [number, number, number]> = {
  laces: [0, 0.155, 0],
  eyestay: [0, 0.122, 0],
  lining: [0, 0.088, 0],
  upper: [0, 0, 0],
  saddle: [0, 0, 0],
  toe: [0.07, -0.005, 0],
  heel: [-0.07, 0.005, 0],
  midsole: [0, -0.045, 0],
  outsole: [0, -0.08, 0],
};

/** Nudges a number off its neighbours, from the middle of its part, in metres. */
const MARKER_SHIFT: Partial<Record<PartId, readonly [number, number, number]>> = {
  upper: [0.07, 0, 0.03],
  saddle: [-0.01, 0, 0.045],
  midsole: [-0.08, 0, 0.03],
};

const COVERED_ON_PHONE = { top: 58, bottom: 62 };

/**
 * Chrome takes a quick flick for the start of a scroll, and then uses up the next tap to stop
 * that scroll. The tap never reaches the button it landed on.
 */
const ignoreFlick = (event: TouchEvent): void => event.preventDefault();

export interface Marker {
  readonly part: PartId;
  readonly x: number;
  readonly y: number;
}

interface StageOptions {
  readonly reducedMotion: boolean;
  readonly onPick: (part: PartId) => void;
  /** Called while the shoe is apart, with the screen position of every part. */
  readonly onMarkers: (markers: readonly Marker[]) => void;
}

/**
 * The 3D view. It knows how to show a GLB and repaint it, and nothing about how the shoe
 * is made: a file built in this browser and a file sent by the API go through the same
 * `show`. It draws a frame only when something changed.
 */
export class ShoeStage {
  private readonly renderer: WebGLRenderer;
  private readonly scene = new Scene();
  private readonly camera = new PerspectiveCamera(26, 1, 0.05, 6);
  private readonly controls: OrbitControls;
  private readonly floor: Mesh;
  private readonly resizing: ResizeObserver;
  private readonly parts = new Map<PartId, Mesh<never, MeshStandardMaterial>>();
  private readonly anchors = new Map<PartId, Vector3>();
  private model: Group | null = null;
  private apart = 0;
  private apartGoal = 0;
  private glow: { part: PartId; left: number } | null = null;
  private frame = 0;
  private lastTime = 0;
  private pressedAt: Vector2 | null = null;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly options: StageOptions,
  ) {
    this.renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true });
    this.renderer.toneMapping = NeutralToneMapping;
    this.renderer.shadowMap.enabled = true;
    this.renderer.setPixelRatio(Math.min(2, window.devicePixelRatio));

    const studio = new PMREMGenerator(this.renderer);
    this.scene.environment = studio.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environmentIntensity = 0.55;
    studio.dispose();

    const key = new DirectionalLight('#ffffff', 2.1);
    key.position.set(0.22, 0.9, 0.36);
    key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048);
    key.shadow.radius = 9;
    key.shadow.bias = -0.0012;
    key.shadow.normalBias = 0.0014;
    const view = key.shadow.camera;
    [view.left, view.right, view.top, view.bottom, view.near, view.far] = [-0.3, 0.3, 0.3, -0.3, 0.1, 2];
    this.scene.add(key, new AmbientLight('#ffffff', 0.15));

    this.floor = new Mesh(new PlaneGeometry(4, 4), new ShadowMaterial({ opacity: 0.2 }));
    this.floor.rotation.x = -Math.PI / 2;
    this.floor.receiveShadow = true;
    this.scene.add(this.floor);

    this.controls = new OrbitControls(this.camera, canvas);
    this.controls.enablePan = false;
    this.controls.enableDamping = !options.reducedMotion;
    this.controls.minPolarAngle = 0.2;
    this.controls.maxPolarAngle = 2.4;
    this.controls.addEventListener('change', this.requestFrame);
    this.resetView();

    canvas.addEventListener('pointerdown', this.onPointerDown);
    canvas.addEventListener('pointerup', this.onPointerUp);
    canvas.addEventListener('touchmove', ignoreFlick, { passive: false });
    this.resizing = new ResizeObserver(() => this.resize());
    this.resizing.observe(canvas);
  }

  /** Replaces the shoe on stage with the one in `glb`. */
  async show(glb: Uint8Array<ArrayBuffer>): Promise<void> {
    const { scene: model } = await new GLTFLoader().parseAsync(glb.buffer, '');
    if (this.model) this.discard(this.model);
    this.parts.clear();
    this.anchors.clear();
    model.traverse((node) => {
      if (!(node instanceof Mesh) || !isPartId(node.name)) return;
      node.castShadow = true;
      node.receiveShadow = true;
      this.parts.set(node.name, node as Mesh<never, MeshStandardMaterial>);
      const middle = new Box3().setFromObject(node).getCenter(new Vector3());
      this.anchors.set(node.name, middle.add(new Vector3(...(MARKER_SHIFT[node.name] ?? [0, 0, 0]))));
    });
    if (this.parts.size !== PART_IDS.length) throw new Error('The file is not a complete sneaker.');
    model.position.set(-0.147, 0, 0);
    this.model = model;
    this.scene.add(model);
    this.requestFrame();
  }

  /** Recolours the shoe on stage from the same material list the GLB is written from. */
  paint(colors: Colors): void {
    for (const { part, baseColor } of materialsFor(colors)) {
      this.parts.get(part)?.material.color.setRGB(...baseColor);
    }
    this.requestFrame();
  }

  setApart(apart: boolean): void {
    this.apartGoal = apart ? 1 : 0;
    if (this.options.reducedMotion) this.apart = this.apartGoal;
    this.frameShoe();
    this.requestFrame();
  }

  /** A short glow that answers "which one is that?". */
  pointOut(part: PartId): void {
    if (this.options.reducedMotion) return;
    if (this.glow) this.parts.get(this.glow.part)?.material.emissive.set('#000000');
    this.glow = { part, left: 1 };
    this.requestFrame();
  }

  resetView(): void {
    // A swipe leaves the shoe coasting, which would carry it away from the view set here.
    // Updating once without damping makes the controls drop what is left of it.
    const { enableDamping } = this.controls;
    this.controls.enableDamping = false;
    this.controls.update();
    this.controls.enableDamping = enableDamping;
    this.camera.position.set(0.42, 0.34, 0.95);
    this.controls.target.set(0, 0.055, 0);
    this.frameShoe();
  }

  /** Turns the shoe from the keyboard. */
  turn(degrees: number): void {
    const offset = this.camera.position.clone().sub(this.controls.target);
    offset.applyAxisAngle(new Vector3(0, 1, 0), (degrees * Math.PI) / 180);
    this.camera.position.copy(this.controls.target).add(offset);
    this.controls.update();
    this.requestFrame();
  }

  dispose(): void {
    cancelAnimationFrame(this.frame);
    this.resizing.disconnect();
    this.canvas.removeEventListener('pointerdown', this.onPointerDown);
    this.canvas.removeEventListener('pointerup', this.onPointerUp);
    this.canvas.removeEventListener('touchmove', ignoreFlick);
    this.controls.dispose();
    if (this.model) this.discard(this.model);
    this.scene.environment?.dispose();
    this.renderer.dispose();
  }

  private readonly requestFrame = (): void => {
    if (this.frame === 0) this.frame = requestAnimationFrame(this.draw);
  };

  private readonly draw = (time: number): void => {
    this.frame = 0;
    const seconds = Math.min(0.05, (time - this.lastTime) / 1000);
    this.lastTime = time;
    let moving = this.controls.update();

    const distance = this.apartGoal - this.apart;
    if (Math.abs(distance) > 0.001) {
      this.apart += distance * Math.min(1, seconds * 7);
      moving = true;
    } else this.apart = this.apartGoal;

    if (this.glow) {
      this.glow.left = Math.max(0, this.glow.left - seconds * 2.2);
      const level = this.glow.left * 0.35;
      this.parts.get(this.glow.part)?.material.emissive.copy(new Color(level, level, level));
      if (this.glow.left === 0) this.glow = null;
      moving = true;
    }

    for (const [id, part] of this.parts) {
      const [x, y, z] = APART[id];
      part.position.set(x * this.apart, y * this.apart, z * this.apart);
      // The saddle is one part with two halves, so it opens sideways instead of moving.
      if (id === 'saddle') part.scale.z = 1 + this.apart;
    }
    this.floor.position.y = -0.001 - 0.083 * this.apart;
    this.renderer.render(this.scene, this.camera);
    this.options.onMarkers(this.apart > 0.6 ? this.markers() : []);
    if (moving) this.requestFrame();
  };

  private markers(): Marker[] {
    const { clientWidth, clientHeight } = this.canvas;
    return PART_IDS.flatMap((part) => {
      const anchor = this.anchors.get(part);
      const node = this.parts.get(part);
      if (!anchor || !node || !this.model) return [];
      const spot = anchor.clone().multiply(node.scale).add(node.position).add(this.model.position).project(this.camera);
      return [{ part, x: ((spot.x + 1) / 2) * clientWidth, y: ((1 - spot.y) / 2) * clientHeight }];
    });
  }

  private resize(): void {
    const { clientWidth, clientHeight } = this.canvas;
    if (clientWidth === 0 || clientHeight === 0) return;
    this.renderer.setSize(clientWidth, clientHeight, false);
    this.camera.aspect = clientWidth / clientHeight;
    this.frameShoe();
    // Drawing right away avoids one stretched frame after the browser resizes the canvas.
    this.renderer.render(this.scene, this.camera);
    this.requestFrame();
  }

  /** Steps the camera back until the shoe fits, whatever the shape of the screen. */
  private frameShoe(): void {
    this.controls.target.y = 0.055 + 0.035 * this.apartGoal;
    const { clientWidth, clientHeight } = this.canvas;
    // On a phone the title and the buttons cover the top and bottom of the picture.
    const covered = clientWidth < 600 ? COVERED_ON_PHONE : { top: 0, bottom: 0 };
    const free = Math.max(0.5, 1 - (covered.top + covered.bottom) / Math.max(1, clientHeight));
    this.camera.setViewOffset(clientWidth, clientHeight, 0, (covered.bottom - covered.top) / 2, clientWidth, clientHeight);
    const width = 0.36 + 0.13 * this.apartGoal;
    const height = 0.2 + 0.2 * this.apartGoal;
    const half = Math.tan((this.camera.fov * Math.PI) / 360);
    const reach = Math.max(height / 2 / (half * free), width / 2 / (half * this.camera.aspect)) + 0.12;
    this.controls.minDistance = reach * 0.45;
    this.controls.maxDistance = reach * 1.6;
    const offset = this.camera.position.clone().sub(this.controls.target).setLength(reach);
    this.camera.position.copy(this.controls.target).add(offset);
    this.camera.updateProjectionMatrix();
    this.controls.update();
    this.requestFrame();
  }

  private readonly onPointerDown = (event: PointerEvent): void => {
    this.pressedAt = new Vector2(event.clientX, event.clientY);
  };

  private readonly onPointerUp = (event: PointerEvent): void => {
    const start = this.pressedAt;
    this.pressedAt = null;
    // A drag turns the shoe. Only a press that stayed put picks a part.
    if (!start || start.distanceTo(new Vector2(event.clientX, event.clientY)) > 6) return;
    const box = this.canvas.getBoundingClientRect();
    const point = new Vector2(
      ((event.clientX - box.left) / box.width) * 2 - 1,
      1 - ((event.clientY - box.top) / box.height) * 2,
    );
    const ray = new Raycaster();
    ray.setFromCamera(point, this.camera);
    const name = ray.intersectObjects([...this.parts.values()], false)[0]?.object.name;
    if (name && isPartId(name)) this.options.onPick(name);
  };

  private discard(model: Group): void {
    this.scene.remove(model);
    model.traverse((node) => {
      if (!(node instanceof Mesh)) return;
      node.geometry.dispose();
      (node.material as MeshStandardMaterial).dispose();
    });
  }
}
