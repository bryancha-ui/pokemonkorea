import Phaser from 'phaser';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { InteriorKit, cream, gold, jade, oak } from './InteriorKit';
import { buildCharacterModel } from './CharacterModel';
import { tuneModelTextures } from './ModelMaterials';
import { disposeDeep } from './ThreeStage';
import {
  getModel,
  modelNormalizedHeight,
  isCompanionOnlyModel,
  hasModel,
  modelBaseYawRad,
  normalizeKey,
  pinModel,
  unpinModel,
  primeManifest,
  preloadModel,
} from './GlbModels';

type Venue = 'lab' | 'contest' | 'hall' | 'north' | 'evolution';
const active = new WeakMap<Phaser.Scene, EventStage>();
let nextTexture = 0;

// Fixed-camera events are composed by Phaser: the room is rendered once,
// performers on demand. This keeps every flash, tint, tween and UI panel in
// its original draw order. One offscreen context per active event.
class EventStage {
  private renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
  private envTexture: THREE.Texture | null = null;
  private readonly maxAnisotropy: number;
  private textures: string[] = [];
  constructor(private scene: Phaser.Scene) {
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.0; // anti-glare grade (was 1.13)
    this.maxAnisotropy = Math.min(4, this.renderer.capabilities.getMaxAnisotropy());
    try {
      const pmrem = new THREE.PMREMGenerator(this.renderer);
      const roomEnv = new RoomEnvironment();
      this.envTexture = pmrem.fromScene(roomEnv, 0.04).texture;
      roomEnv.dispose();
      pmrem.dispose();
    } catch {
      this.envTexture = null;
    }
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      for (const key of this.textures) scene.textures.remove(key);
      this.envTexture?.dispose();
      this.envTexture = null;
      this.renderer.dispose();
      this.renderer.forceContextLoss();
      active.delete(scene);
    });
  }
  frame(root: THREE.Group, width: number, height: number, span: number, centerY: number, angle: number, bg?: number) {
    const key = 'event-stage-' + nextTexture++;
    const texture = this.scene.textures.createCanvas(key, width, height);
    if (!texture) return;
    this.textures.push(key);
    tuneModelTextures(root, this.maxAnisotropy);
    const scene = new THREE.Scene();
    if (this.envTexture) {
      scene.environment = this.envTexture;
      scene.environmentIntensity = 0.34;
    }
    const camera = new THREE.OrthographicCamera(
      -span / 2,
      span / 2,
      (span * height) / width / 2,
      (-span * height) / width / 2,
      0.1,
      100,
    );
    camera.position.set(0, centerY + 20 * Math.sin(angle), 20 * Math.cos(angle));
    camera.lookAt(0, centerY, 0);
    if (bg !== undefined) scene.background = new THREE.Color(bg);
    const sun = new THREE.DirectionalLight(0xffeacc, 2.07);
    sun.position.set(-4, 7, 6);
    const rim = new THREE.DirectionalLight(0xbedfff, 1.35);
    rim.position.set(4, 4, -5);
    scene.add(root, new THREE.HemisphereLight(0xe4f4ff, 0xffd2c7, 1.6), sun, rim);
    const render = () => {
      const r = this.renderer;
      if (r.domElement.width !== width || r.domElement.height !== height) r.setSize(width, height, false);
      r.render(scene, camera);
      texture.context.clearRect(0, 0, width, height);
      texture.context.drawImage(r.domElement, 0, 0);
      texture.refresh();
    };
    render();
    return { key, render };
  }
}

function stage(scene: Phaser.Scene) {
  let s = active.get(scene);
  if (!s) {
    try {
      s = new EventStage(scene);
      active.set(scene, s);
    } catch {
      return;
    }
  }
  return s;
}

function lab(k: InteriorKit) {
  // Hisui Galaxy Hall Survey Study (은하단 조사대 연구실): seasoned hinoki timber floor,
  // warm hanji-lime plaster walls, dark cedar structural beams, indigo-bordered tatami rug,
  // apothecary shelves with Apricorn jars & handcrafted wooden Hisui Poké Ball prototypes.
  k.box(0, 0, -0.11, 20, 18, 0.2, 0x8b5d3b);
  for (let j = 0; j < 24; j++) k.box(0, j * 0.61 - 6, -0.043, 19, 0.59, 0.08, j % 2 ? 0xb58354 : 0xa67448);
  k.box(0, -4.55, 2.84, 20, 0.25, 5.7, 0xf3e7cf);
  for (const h of [0.19, 1.28, 3.68]) k.box(0, -4.36, h, 20, 0.22, 0.16, 0x56351e);
  for (const bx of [-7.4, -3.9, 0, 3.9, 7.4]) k.box(bx, -4.38, 2.84, 0.18, 0.20, 5.6, 0x56351e);
  k.box(0, -4.32, 0.67, 20, 0.15, 0.98, 0x72482a);
  // Woven tatami rush mat framed by deep Survey Corps indigo border
  k.rug(0, 2.64, 10.2, 7.36, 0x22375c);
  k.rug(0, 2.64, 9.48, 6.64, 0xcab887);
  // Central golden Galaxy/Survey medallion above the rear study wall
  k.disc(0, -4.22, 2.62, 1.28, 1.28, 0.09, gold);
  k.disc(0, -4.18, 2.62, 0.86, 0.86, 0.10, 0x22375c);
  for (const s of [-1, 1]) {
    k.shelf(s * 6.14, -3.58, 3.53, 0.96, true, 4);
    k.desk(s * 5.54, -0.67, 3.84, 1.32, 1.19, 0x7a4e2d);
    k.plant(s * 6.82, -0.61, 1.2, 1.19);
    k.plant(s * 6.97, 1.56, 0, 1.76);
    // Handcrafted wooden & vermilion-Tumblestone Hisui Poké Ball prototypes + Apricorn jars
    for (let j = 0; j < 4; j++) {
      const x = s * (4.2 + j * 0.49);
      k.ball(x, -0.68, 1.42, 0.38, 0.38, 0.42, [0xc83e2b, 0xdd8d2e, 0x8e5c34, 0x2b466e][j]);
      k.disc(x, -0.68, 1.66, 0.14, 0.14, 0.22, gold);
      k.disc(x, -0.68, 1.80, 0.09, 0.09, 0.08, 0x282428);
    }
    // Warm sunlit hanji/shoji lattice windows
    const x = s * 2.21;
    k.soft(x, -4.14, 2.27, 3.54, 0.15, 2.31, 0x5c3820);
    k.box(x, -4, 2.28, 3.24, 0.11, 2.07, 0xffebc2);
    for (const dx of [-0.79, 0.79]) k.ball(x + dx, -3.94, 1.73, 1.42, 0.09, 0.86, 0x7aa86e);
    for (const lx of [-0.82, 0, 0.82]) k.box(x + lx, -3.87, 2.26, 0.065, 0.08, 2.10, 0x6b4226);
    for (const lz of [1.74, 2.26, 2.78]) k.box(x, -3.87, lz, 3.28, 0.08, 0.065, 0x6b4226);
    k.lantern(s * 4.09, -3.68, 3.3, 1.68, 0xffe29a);
  }
}

// The modal's star particles pass across the same sky as the floating shards.
function starfield(k: InteriorKit) {
  for (let j = 0; j < 136; j++) {
    const x = 8.2 * Math.sin(43.27 * j),
      h = 0.35 + (5.6 * ((j * 71) % 137)) / 137;
    const size = j % 7 === 0 ? 0.093 : 0.034;
    k.part('light', x, -5, h, size, 0.02, size, j % 3 ? 0x9eddfc : 0xffe9ae);
    if (j % 7 === 0) k.part('light', x, -5, h, 0.024, 0.02, 0.29, 0x9eddfc);
  }
  for (const side of [-1, 1]) {
    for (let j = 0; j < 12; j++) {
      const w = 0.14 + 0.07 * (j % 4),
        h = 0.42 + 0.31 * (j % 5);
      const x = side * (3.5 + j * 0.39),
        z = 2.2 * Math.sin(j * 1.6) - 1.58;
      const y = 1.7 + 1.38 * Math.cos(j * 1.78);
      const color = [0x4276cd, 0x9f7ddf, 0x76def5][j % 3];
      k.part('tip', x, z, y + h * 0.25, w, w, h * 0.5, color);
      k.part('tip', x, z, y - h * 0.25, w, w, h * 0.5, 0x425fb2, 0, Math.PI);
      k.part('light', x, z, y + h * 0.55, 0.065, 0.065, 0.065, 0xb5ebff);
    }
  }
  for (let i = 0; i < 5; i++) {
    const d = 8.6 - i * 0.74;
    k.disc(0, 2, 0.038 * i, d, d, 0.044, [0x2a518a, 0x3362af, 0x4f8bca, 0x80e3fa, 0x203567][i]);
  }
  for (let j = 0; j < 72; j++) {
    const a = (j * Math.PI) / 36;
    k.part(
      'light',
      3.94 * Math.cos(a),
      2 + 3.94 * Math.sin(a),
      0.09,
      0.055,
      0.055,
      j % 6 === 0 ? 0.28 : 0.044,
      0xb4f9ff,
    );
  }
  for (const tilt of [-0.46, 0.46]) {
    k.part('hoop', 0, -1.75, 1.56, 7.9, 0.18, 1.53, 0x4a99c3, 0, tilt);
  }
}

function auditorium(k: InteriorKit, venue: Venue) {
  const show = venue === 'contest';
  const cyan = show ? 0x49ceed : venue === 'north' ? 0xff836a : gold;
  const wall = venue === 'north' ? 0x302435 : show ? 0x35255b : 0x162846;
  k.box(0, 0, -0.19, 21, 20, 0.38, wall);
  k.box(0, -5, 3.1, 21, 0.26, 7.6, wall);
  for (let j = -12; j <= 12; j++) {
    const x = j * 0.74;
    k.box(x, -4.71, 2.16, 0.59, 0.19, 4.29, j % 2 === 0 ? 0x101932 : wall);
    k.part('light', x, -4.56, 2.22, 0.037, 0.045, 2.8 + 0.63 * Math.cos(j), cyan);
    for (const h of [0.36, 0.55, 3.84]) k.box(x, -4.48, h, 0.748, 0.12, 0.076, 0xce9652);
    for (let i = 0; i < 4; i++)
      k.part(
        'light',
        x,
        -4.27,
        0.77 + ((i * 7 + j * 7 + 97) % 13) * 0.206,
        0.082,
        0.06,
        0.082,
        i % 2 ? gold : 0xb1f4ff,
      );
  }
  for (const s of [-1, 1]) {
    for (const v of [4.92, 6.87]) {
      const x = s * v;
      k.disc(x, -3, 2.64, 0.53, 0.53, 5.3, 0x4c4064);
      for (const h of [0.19, 0.36, 3.38, 3.53, 4.71]) k.disc(x, -3, h, 0.68, 0.68, 0.105, 0xffb858);
      k.lantern(x, -2.53, 2.31, 1.67, cyan);
    }
    for (let j = 0; j < 8; j++)
      k.part('light', s * (5.73 + j * 0.26), j - 3, 0.027, 0.115, 0.115, 0.046, j % 2 ? gold : cyan);
  }
  for (const [d, y, c] of [
    [10, 0.046, cyan],
    [9.84, 0.07, 0x25325d],
    [8.61, 0.096, 0xedd390],
    [8.54, 0.122, 0x171d40],
  ])
    k.disc(0, 1.88, y, d, d * 0.63, 0.046, c);
  for (const x of show ? [-3.28, 3.28] : [0]) {
    const w = show ? 3.37 : 5.66;
    const z = show ? 1.18 : 2.63;
    k.disc(x, z, 0.22, w, w * 0.83, 0.13, x > 0 ? gold : cyan);
    k.disc(x, z, 0.32, w - 0.11, w * 0.83 - 0.11, 0.1, wall);
    for (let j = 0; j < 24; j++) {
      const a = (j * Math.PI) / 12;
      k.part(
        'light',
        x + (w - 0.4) * 0.5 * Math.sin(a),
        z + (w * 0.83 - 0.4) * 0.5 * Math.cos(a),
        0.38,
        0.064,
        0.064,
        0.031,
        x > 0 ? gold : cyan,
      );
    }
  }
  if (show) {
    for (let j = 0; j < 3; j++)
      k.part('hoop', 0, -4.14, 2.31, 3.98 - j * 0.63, 0.56, 3.98 - j * 0.63, j % 2 ? cyan : gold);
  } else {
    // A gilded laurel surrounds the league medallion.
    k.part('hoop', 0, -4.14, 2.42, 2.65, 0.45, 2.65, cyan);
    k.ball(0, -4.12, 2.42, 2.24, 0.25, 2.24, 0x69394c);
    for (const side of [-1, 1]) {
      for (let j = 0; j < 10; j++) {
        const a = 0.55 + j * 0.204;
        const x = side * Math.sin(a) * 1.92,
          y = 2.45 - 1.75 * Math.cos(a);
        k.ball(x, -4, y, 0.225, 0.18, 0.68, j % 2 ? gold : 0xf29c36, side * (a - 1.95));
      }
      k.ball(side * 0.33, -3.86, 2.47, 0.42, 0.15, 1.21, gold, -side * 0.59);
    }
    k.part('light', 0, -3.76, 2.63, 0.37, 0.22, 1.32, 0xffe394);
    k.soft(0, -3.8, 2.08, 1.36, 0.22, 0.27, gold);
  }
}

export function eventRoom(scene: Phaser.Scene, venue: Venue) {
  const s = stage(scene);
  if (!s) return false;
  const isLab = venue === 'lab';
  const k = new InteriorKit(jade);
  if (isLab) lab(k);
  else if (venue === 'evolution') starfield(k);
  else auditorium(k, venue);
  const model = k.finish(venue);
  const frame = s.frame(model, 1280, 720, 16, 1.72, 0.319, venue === 'evolution' ? 0x0c1231 : isLab ? 0x1e1812 : 0x151b32);
  disposeDeep(model);
  if (!frame) return false;
  const { width, height } = scene.scale;
  if (isLab && scene.scene.key === 'StarterSelectScene') {
    scene.add.image(400, 250, frame.key).setDisplaySize((500 * 16) / 9, 500);
  } else scene.add.image(width / 2, height / 2, frame.key).setDisplaySize(width, height);
  return true;
}

export function trainerPreview(
  scene: Phaser.Scene,
  key: string,
  x: number,
  y: number,
  size: number,
  selected?: () => boolean,
) {
  const s = stage(scene);
  if (!s) return;
  const glbKey = key === 'champion-hwangeum' ? 'npc_hwangeum' : key;
  const useProtagonistRig = glbKey === 'npc_hwangeum' || key === 'trainer_boy' || key === 'trainer_girl';
  primeManifest();
  if (!useProtagonistRig) preloadModel(glbKey);
  const model =
    key === 'npc_song'
      ? buildCharacterModel(key, 'boy', {
          outfit: 0x7a5c43,
          secondary: 0x243b64,
          accent: 0xc84332,
          hairStyle: 'short',
          trousers: 0x2d3240,
        })
      : buildCharacterModel(key);
  const node = new THREE.Group();
  node.add(model.group);
  let attachedGlb: THREE.Group | null = null;
  let pinnedKey: string | null = null;
  const frame = s.frame(node, 320, 320, 1.36, 0.589, 0.118);
  if (!frame) return;
  const image = scene.add.image(x, y, frame.key).setDisplaySize(size, size);
  let t = 0,
    last = 0;
  const update = (_now: number, ms: number) => {
    t += ms * 0.001;
    if (t - last < 0.047 || !image.visible) return;
    if (!useProtagonistRig && !attachedGlb && hasModel(glbKey) && !isCompanionOnlyModel(glbKey)) {
      const loaded = getModel(glbKey);
      if (loaded) {
        attachedGlb = loaded.group;
        attachedGlb.rotation.y = modelBaseYawRad(glbKey);
        attachedGlb.scale.setScalar(1.12);
        node.add(attachedGlb);
        model.group.visible = false;
        pinModel(glbKey);
        pinnedKey = glbKey;
      }
    }
    if (attachedGlb) {
      attachedGlb.position.y = Math.sin(t * 2.2) * 0.012;
    } else {
      model.setWalk(t * 3, false, t - last);
    }
    node.rotation.y = (selected?.() ?? true) ? 0.34 * Math.sin(t * 1.07) : key === 'trainer_boy' ? 0.37 : -0.37;
    frame.render();
    last = t;
  };
  scene.events.on(Phaser.Scenes.Events.POST_UPDATE, update);
  image.once(Phaser.GameObjects.Events.DESTROY, () => {
    scene.events.off(Phaser.Scenes.Events.POST_UPDATE, update);
    attachedGlb?.removeFromParent();
    if (pinnedKey) unpinModel(pinnedKey);
    disposeDeep(node);
  });
  return image;
}

// Retain the source art during streaming and for entries without a usable
// local GLB. Swapping only the texture preserves the original Phaser timeline.
export function featureModel(scene: Phaser.Scene, image: Phaser.GameObjects.Image, key: string, diameter: number) {
  primeManifest();
  preloadModel(key);
  let render: ((t: number) => void) | undefined;
  let t = 0,
    last = 0;
  const tryAttach = (): boolean => {
    if (render) return true;
    if (!image.scene || !hasModel(key) || isCompanionOnlyModel(key)) return false;
    const loaded = getModel(key);
    if (!loaded) return false;
    const s = stage(scene);
    if (!s) return false;
    const { group, extent } = loaded;
    const model = new THREE.Group();
    group.rotation.y = modelBaseYawRad(key)
      + (normalizeKey(key) === 'feldaconda' ? THREE.MathUtils.degToRad(52) : 0);
    group.scale.setScalar(1 / Math.max(0.001, modelNormalizedHeight(key)));
    group.position.y = -extent.y * 0.5;
    model.add(group);
    const span = Math.max(0.1, extent.x, extent.y, extent.z) * 1.15;
    // Render the initial 3D frame immediately — even while alpha is 0 during
    // EvolutionScene's intro — so shader compile and texture upload finish
    // up front and the evolved form never flashes 2D on its first pulse.
    const frame = s.frame(model, 320, 320, span, 0, 0.09);
    if (!frame) return false;
    pinModel(key);
    image.setTexture(frame.key).setDisplaySize(diameter, diameter);
    image.once(Phaser.GameObjects.Events.DESTROY, () => {
      group.removeFromParent();
      unpinModel(key);
    });
    render = (time) => {
      model.rotation.y = Math.sin(time * 1.49) * 0.24;
      model.position.y = Math.sin(time * 2.38) * span * 0.014;
      frame.render();
    };
    return true;
  };
  tryAttach();
  const update = (_now: number, ms: number) => {
    t += ms * 0.001;
    if (!render) {
      tryAttach();
      return;
    }
    if (!image.visible || image.alpha < 0.01 || t - last < 0.056) return;
    last = t;
    render(t);
  };
  scene.events.on(Phaser.Scenes.Events.POST_UPDATE, update);
  image.once(Phaser.GameObjects.Events.DESTROY, () => scene.events.off(Phaser.Scenes.Events.POST_UPDATE, update));
}
