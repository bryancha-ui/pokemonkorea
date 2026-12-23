import Phaser from 'phaser';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { getModel, hasModel, modelBaseYawRad, modelNormalizedHeight, pinModel, primeManifest, unpinModel } from './GlbModels';
import { tuneModelTextures } from './ModelMaterials';

// ── Starter preview (Legends: Arceus Hisui Survey Stage) ─────────────────────
// Self-contained Three.js stage displaying the selected 3D starter Pokémon
// (Munkain / Vipour / Onnurian) floating above its handcrafted wooden &
// Tumblestone Hisui Poké Ball with sRGB + ACES Filmic sumi-watercolor lighting
// and a rotating golden Arceus celestial survey ring pedestal.

export interface PreviewRect {
  /** top-left position and size in SCENE/world pixels (the lab's 800×500 space). */
  x: number; y: number; w: number; h: number;
}

const PREVIEW_MODEL_HEIGHT = 1.62;

export class StarterPreview3D {
  private scene: Phaser.Scene;
  private renderer: THREE.WebGLRenderer | null = null;
  private envTexture: THREE.Texture | null = null;
  private maxAnisotropy = 4;
  private three = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(38, 1, 0.1, 40);
  private canvas: HTMLCanvasElement | null = null;
  private holder = new THREE.Group();
  private surveyRing = new THREE.Group();
  private current: THREE.Group | null = null;
  private currentKey = '';
  private pinnedModelKey = '';
  private pending = '';
  private rect: PreviewRect;
  private t = 0;
  private entry = 0;              // 0→1 pop-in progress
  private currentScale = PREVIEW_MODEL_HEIGHT;
  private failed = false;

  constructor(scene: Phaser.Scene, rect: PreviewRect) {
    this.scene = scene;
    this.rect = rect;
    primeManifest();
    try {
      this.canvas = document.createElement('canvas');
      this.canvas.style.cssText =
        'position:absolute;pointer-events:none;z-index:2;'
        + 'border-radius:0;box-shadow:none;background:transparent;';
      this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: true, alpha: true });
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      this.renderer.outputColorSpace = THREE.SRGBColorSpace;
      this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
      this.renderer.toneMappingExposure = 1.04;
      this.renderer.setClearColor(0x000000, 0);
      this.maxAnisotropy = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());
      try {
        const pmrem = new THREE.PMREMGenerator(this.renderer);
        const roomEnv = new RoomEnvironment();
        this.envTexture = pmrem.fromScene(roomEnv, 0.04).texture;
        this.three.environment = this.envTexture;
        this.three.environmentIntensity = 0.36;
        roomEnv.dispose();
        pmrem.dispose();
      } catch {
        this.envTexture = null;
      }
    } catch {
      this.failed = true;
      return;
    }

    // Golden Legends: Arceus Celestial Survey Ring beneath the 3D starter
    const goldMat = new THREE.MeshStandardMaterial({
      color: 0xe8bc52,
      emissive: 0x5c3e10,
      emissiveIntensity: 0.45,
      roughness: 0.36,
      metalness: 0.42,
      transparent: true,
      opacity: 0.86,
    });
    const outerTorus = new THREE.Mesh(new THREE.TorusGeometry(0.76, 0.018, 10, 48), goldMat);
    outerTorus.rotation.x = Math.PI / 2;
    const innerTorus = new THREE.Mesh(new THREE.TorusGeometry(0.54, 0.011, 8, 36), goldMat);
    innerTorus.rotation.x = Math.PI / 2;
    this.surveyRing.add(outerTorus, innerTorus);
    for (let i = 0; i < 4; i++) {
      const ang = (i * Math.PI) / 2 + Math.PI / 4;
      const fin = new THREE.Mesh(new THREE.OctahedronGeometry(0.055, 0), goldMat);
      fin.scale.set(0.65, 0.35, 1.85);
      fin.position.set(Math.cos(ang) * 0.78, 0.0, Math.sin(ang) * 0.78);
      fin.rotation.y = -ang + Math.PI / 2;
      this.surveyRing.add(fin);
    }
    this.surveyRing.position.y = 0.04;
    this.three.add(this.surveyRing);

    this.three.add(this.holder);
    this.camera.position.set(0, 1.15, 3.5);
    this.camera.lookAt(0, 0.92, 0);

    // Warm Hisui parchment sunlight + cool sumi-indigo shadow fill
    const hemi = new THREE.HemisphereLight(0xfff4dc, 0x3b4968, 1.62);
    const key = new THREE.DirectionalLight(0xffeac4, 1.95);
    key.position.set(2.5, 4.2, 3.1);
    const rim = new THREE.DirectionalLight(0x9fc4f5, 1.12);
    rim.position.set(-3.0, 2.3, -2.6);
    this.three.add(hemi, key, rim);

    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.destroy());
    scene.events.once(Phaser.Scenes.Events.DESTROY, () => this.destroy());
  }

  /** Move the stage. Coordinates are scene/world pixels, as for any game object. */
  setRect(rect: PreviewRect): void {
    this.rect = rect;
  }

  /** Attach over the Phaser canvas and match the requested design-space rect. */
  private syncRect(): void {
    const pc = this.scene.game.canvas;
    if (!pc || !pc.parentElement || !this.canvas || !this.renderer) return;
    if (!this.canvas.parentElement) {
      pc.parentElement.appendChild(this.canvas);
      pc.style.position = pc.style.position || 'relative';
    }
    const cam = this.scene.cameras.main;
    const view = cam.worldView;
    const zoom = cam.zoom || 1;
    const cr = pc.getBoundingClientRect();
    const host = pc.parentElement.getBoundingClientRect();
    const sx = cr.width / this.scene.scale.width;
    const sy = cr.height / this.scene.scale.height;
    const screenX = cam.x + (this.rect.x - view.x) * zoom;
    const screenY = cam.y + (this.rect.y - view.y) * zoom;
    const left = cr.left - host.left + screenX * sx;
    const top = cr.top - host.top + screenY * sy;
    const w = Math.max(2, this.rect.w * zoom * sx);
    const h = Math.max(2, this.rect.h * zoom * sy);
    this.canvas.style.left = `${left}px`;
    this.canvas.style.top = `${top}px`;
    this.canvas.style.width = `${w}px`;
    this.canvas.style.height = `${h}px`;
    this.renderer.setSize(Math.round(w), Math.round(h), false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  /** True when a generated model exists for this creature. */
  static available(key: string): boolean {
    primeManifest();
    return hasModel(key);
  }

  /** Request a creature. Loading is async; the model pops in when it arrives. */
  show(key: string): void {
    if (this.failed) return;
    if (key === this.currentKey && this.current) return;
    this.pending = key;
    this.clearCurrent();
    if (this.canvas) this.canvas.style.display = 'block';
  }

  /** True once a model is actually on screen (not merely requested). */
  isShowing(): boolean { return !!this.current; }

  hide(): void {
    if (this.canvas) this.canvas.style.display = 'none';
    this.pending = '';
    this.clearCurrent();
  }

  private clearCurrent(): void {
    if (this.current) {
      this.holder.remove(this.current);
      this.current = null;
    }
    if (this.pinnedModelKey) {
      unpinModel(this.pinnedModelKey);
      this.pinnedModelKey = '';
    }
    this.currentKey = '';
    this.entry = 0;
    this.currentScale = PREVIEW_MODEL_HEIGHT;
  }

  update(dt: number): void {
    if (this.failed || !this.renderer) return;
    this.t += dt;

    if (this.pending && !this.current) {
      const loaded = getModel(this.pending);
      if (loaded) {
        const g = loaded.group;
        tuneModelTextures(g, this.maxAnisotropy);
        g.rotation.y = modelBaseYawRad(this.pending);
        this.currentScale = PREVIEW_MODEL_HEIGHT / modelNormalizedHeight(this.pending);
        g.scale.setScalar(this.currentScale);
        this.holder.add(g);
        this.current = g;
        this.currentKey = this.pending;
        pinModel(this.currentKey);
        this.pinnedModelKey = this.currentKey;
        this.entry = 0;
      }
    }

    this.surveyRing.visible = !!this.current;
    this.surveyRing.rotation.y = -this.t * 0.45;
    if (this.current) {
      this.entry = Math.min(1, this.entry + dt * 3.2);
      const e = 1 - Math.pow(1 - this.entry, 3);
      const pop = 0.86 + 0.14 * e + Math.sin(e * Math.PI) * 0.06;
      this.current.scale.setScalar(this.currentScale * pop);
      this.surveyRing.scale.setScalar(0.7 + 0.3 * e);
      this.holder.rotation.y = this.t * 0.6;
      this.holder.position.y = Math.sin(this.t * 1.8) * 0.05;
    }

    this.syncRect();
    this.renderer.render(this.three, this.camera);
  }

  destroy(): void {
    this.clearCurrent();
    this.envTexture?.dispose();
    this.envTexture = null;
    this.renderer?.dispose();
    this.canvas?.remove();
    this.canvas = null;
    this.renderer = null;
  }
}
