import Phaser from 'phaser';
import * as THREE from 'three';
import { ContactShade } from './ContactShade';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { clearReliefCache } from './Extruder';
import { allowsHeavy3DAssets, releaseModelGpuResources } from './GlbModels';
import { tuneModelTextures } from './ModelMaterials';
import { performanceProfile, type PerformanceProfile } from './PerformanceProfile';
import { releasePropGpuResources } from './PropModels';
import { createStarfield, PRESET_HOURS, sampleTimeOfDay, type TimeMode, type TimePreset } from './TimeOfDay';

// ── Three.js stage ───────────────────────────────────────────────────────────
// Owns the WebGL canvas (kept exactly underneath the Phaser canvas, which
// renders UI on top with a transparent background while 3D mode is active),
// the scene graph, lights, sky dome and fog. Environment presets recolor the
// world per biome (day / snow / cave / interior / battle).

export type EnvProfile = 'day' | 'snow' | 'cave' | 'interior' | 'battle';

interface EnvColors {
  skyTop: number; skyBottom: number; fog: number; fogNear: number; fogFar: number;
  hemiSky: number; hemiGround: number; hemiIntensity: number;
  sun: number; sunIntensity: number; showSky: boolean; cloudOpacity: number;
}

const ENVS: Record<EnvProfile, EnvColors> = {
  day:      { skyTop: 0x2c86ec, skyBottom: 0xe7f6ff, fog: 0xddf0fc, fogNear: 40, fogFar: 108,
              hemiSky: 0xecf7ff, hemiGround: 0xb9aa96, hemiIntensity: 1.06, sun: 0xfff0d4, sunIntensity: 1.62, showSky: true, cloudOpacity: 0.80 },
  snow:     { skyTop: 0x72a4da, skyBottom: 0xf6faff, fog: 0xeef5fc, fogNear: 25, fogFar: 65,
              hemiSky: 0xf4f8ff, hemiGround: 0xcfdce8, hemiIntensity: 1.12, sun: 0xfff9ef, sunIntensity: 1.42, showSky: true, cloudOpacity: 0.86 },
  cave:     { skyTop: 0x131324, skyBottom: 0x2d2842, fog: 0x1a1728, fogNear: 9, fogFar: 34,
              hemiSky: 0x67608c, hemiGround: 0x282336, hemiIntensity: 1.02, sun: 0xb0a3df, sunIntensity: 0.82, showSky: true, cloudOpacity: 0 },
  interior: { skyTop: 0x2e2a39, skyBottom: 0x423b4f, fog: 0x352f40, fogNear: 22, fogFar: 52,
              hemiSky: 0xfff6e4, hemiGround: 0x8d7d6a, hemiIntensity: 1.18, sun: 0xffebc6, sunIntensity: 1.16, showSky: false, cloudOpacity: 0 },
  battle:   { skyTop: 0x2680e6, skyBottom: 0xe6f5ff, fog: 0xdcf0fd, fogNear: 35, fogFar: 105,
              hemiSky: 0xebf6ff, hemiGround: 0x99b37e, hemiIntensity: 0.98, sun: 0xfff1d6, sunIntensity: 1.56, showSky: true, cloudOpacity: 0.72 },
};

export class ThreeStage {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene: THREE.Scene;
  readonly camera: THREE.PerspectiveCamera;
  readonly canvas: HTMLCanvasElement;
  /** Root for per-Phaser-scene content; cleared on scene change. */
  worldRoot: THREE.Group;

  private hemi: THREE.HemisphereLight;
  private sun: THREE.DirectionalLight;
  private rim: THREE.DirectionalLight;
  private fill: THREE.DirectionalLight;
  private sky: THREE.Mesh;
  private skyMat: THREE.ShaderMaterial;
  private horizonPanorama: THREE.Mesh;
  private horizonMat: THREE.MeshBasicMaterial;
  private horizonTex: THREE.Texture;
  private readonly horizonTintScratch = new THREE.Color();
  private readonly whiteColor = new THREE.Color(0xffffff);
  private readonly lastShadowFocus = new THREE.Vector3(NaN, NaN, NaN);
  private readonly lastShadowSun = new THREE.Vector3(NaN, NaN, NaN);
  private clouds = new THREE.Group();
  private cloudBaseX: number[] = [];
  private cloudMaterial: THREE.SpriteMaterial;
  private indoorEnvTex: THREE.Texture;
  private outdoorEnvTex: THREE.Texture;
  private contactShade: ContactShade | null = null;
  private composer: EffectComposer | null = null;
  private bloomPass: UnrealBloomPass | null = null;
  private gradePass: ShaderPass | null = null;
  private preparedMeshes = new WeakSet<THREE.Mesh>();
  private viewDir = new THREE.Vector3();
  private lightFocus = new THREE.Vector3();
  private readonly sunOffset = new THREE.Vector3(-11, 18, 10);
  private activeSunOffset = new THREE.Vector3(-11, 18, 10);
  private currentEnv: EnvProfile = 'day';
  private timeMode: TimeMode = 'real';
  private currentHour = 13;
  private cycleSpeedHoursPerSec = 0.08;
  private starfield: THREE.Points;
  private lightFields = new Set<THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>>();
  private waters = new Set<THREE.ShaderMaterial>();
  private lampMaterials = new Set<THREE.MeshStandardMaterial>();
  private currentLampGlow = 0;
  private lastAppliedLampGlow = -1;
  private lastAppliedHour = NaN;
  private realClockPollTimer = 1;
  private readonly snowSkyTopScratch = new THREE.Color();
  private readonly snowSkyBottomScratch = new THREE.Color();
  private readonly snowFogScratch = new THREE.Color();
  private readonly snowTintTop = new THREE.Color(0x7aa4d6);
  private readonly snowTintBottom = new THREE.Color(0xeaf4ff);
  private readonly snowTintFog = new THREE.Color(0xe4f0fc);
  private currentStarOpacity = 0;
  private dioramaTime = 0;
  private battleWeatherActive = false;
  private readonly rimOffset = new THREE.Vector3(11, 8, -12);
  private readonly fillOffset = new THREE.Vector3(8, 5, 10);
  private readonly maxAnisotropy: number;
  readonly performance: PerformanceProfile;
  private game: Phaser.Game;
  private rectTimer = 0;
  private contextLost = false;
  private visible = false;
  private qualityScale = 1;
  private currentPixelRatio = 1;
  private lastRect = { left: NaN, top: NaN, width: 0, height: 0 };
  private nextMeshPreparationAt = 0;
  private meshWarmUntil = 0;
  private lastShadowAt = -Infinity;
  private readonly onScaleResize = () => this.syncRect();
  private readonly onWindowResize = () => this.syncRect();

  constructor(game: Phaser.Game) {
    this.game = game;
    this.canvas = document.createElement('canvas');
    this.canvas.style.cssText = 'position:absolute;pointer-events:none;display:none;';
    const highGpuBudget = allowsHeavy3DAssets();
    this.performance = performanceProfile();
    this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: true, alpha: false, powerPreference: 'high-performance' });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    // Anti-glare grade: the sunlit storybook palette (cream roads, white
    // facades) sat near the ACES shoulder and read as a hazy, dazzling veil.
    this.renderer.toneMappingExposure = 0.94;
    this.renderer.shadowMap.enabled = true;
    // Three r185 aliases the removed PCFSoft mode to PCF and emits a warning;
    // selecting the effective mode directly keeps the same result without log churn.
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    // Shadow maps are expensive render passes of the entire scene. They remain
    // enabled at the same resolution, but are refreshed at a bounded cadence;
    // static terrain no longer pays for an identical shadow map 60 times/sec.
    this.renderer.shadowMap.autoUpdate = false;
    this.currentPixelRatio = this.performance.maxPixelRatio;
    this.renderer.setPixelRatio(this.currentPixelRatio);
    this.maxAnisotropy = Math.min(
      this.performance.textureAnisotropy,
      this.renderer.capabilities.getMaxAnisotropy(),
    );

    // A mobile browser is allowed to evict a WebGL context when GPU memory is
    // tight.  Previously the transparent Phaser canvas remained enabled after
    // that happened, so the user saw the page's black background and no
    // battlers. Keep an explicit health flag so Engine3D can discard and
    // recreate the renderer without exposing the removed 2D map fallback.
    this.canvas.addEventListener('webglcontextlost', (event) => {
      event.preventDefault();
      this.contextLost = true;
    }, false);
    this.canvas.addEventListener('webglcontextrestored', () => {
      this.contextLost = false;
      this.renderer.resetState();
      this.preparedMeshes = new WeakSet<THREE.Mesh>();
    }, false);

    this.scene = new THREE.Scene();
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const room = new RoomEnvironment();
    this.indoorEnvTex = pmrem.fromScene(room, 0.04).texture;
    room.dispose();
    const outdoorEnv = this.buildOutdoorEnvironmentScene();
    this.outdoorEnvTex = pmrem.fromScene(outdoorEnv.scene, 0.032).texture;
    outdoorEnv.dispose();
    pmrem.dispose();
    this.scene.environment = this.outdoorEnvTex;
    this.camera = new THREE.PerspectiveCamera(50, 16 / 9, 0.1, 200);
    this.worldRoot = new THREE.Group();
    this.scene.add(this.worldRoot);

    this.hemi = new THREE.HemisphereLight(0xcfe4ff, 0x8a9a6a, 1.15);
    this.scene.add(this.hemi);
    this.sun = new THREE.DirectionalLight(0xfff2d8, 1.6);
    this.sun.position.set(-6, 12, 5);
    this.sun.castShadow = true;
    const shadowSize = highGpuBudget ? 1536 : 1024;
    this.sun.shadow.mapSize.set(shadowSize, shadowSize);
    this.sun.shadow.bias = -0.00035;
    this.sun.shadow.normalBias = 0.035;
    // Soft shadows: a building's cast shadow on an adjacent road read as
    // hard black tiles (e.g. beside the So-ol Poké Mart). Softening keeps the 3D
    // depth cue while the shadow blends to grey instead of near-black.
    this.sun.shadow.intensity = 0.67;
    this.sun.shadow.radius = 2.8;
    const shadowCam = this.sun.shadow.camera;
    shadowCam.left = shadowCam.bottom = -18;
    shadowCam.right = shadowCam.top = 18;
    shadowCam.near = 0.5;
    shadowCam.far = 55;
    shadowCam.updateProjectionMatrix();
    this.scene.add(this.sun);
    this.scene.add(this.sun.target);
    this.rim = new THREE.DirectionalLight(0x8ed8ff, 0);
    this.fill = new THREE.DirectionalLight(0xffb56b, 0);
    this.scene.add(this.rim, this.rim.target, this.fill, this.fill.target);

    // Multi-stop Scarlet/Violet atmospheric sky dome with warm horizon sheen & soft sun halo.
    this.skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        top: { value: new THREE.Color(0x257be0) },
        bottom: { value: new THREE.Color(0xdff2ff) },
      },
      vertexShader: `varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
      fragmentShader: `varying vec3 vP; uniform vec3 top; uniform vec3 bottom;
        void main(){
          vec3 dir = normalize(vP);
          float h = clamp(dir.y * 1.38 + 0.30, 0.0, 1.0);
          vec3 mid = mix(bottom, top, 0.46) + vec3(0.03, 0.05, 0.08);
          vec3 col = h < 0.45 ? mix(bottom, mid, h / 0.45) : mix(mid, top, (h - 0.45) / 0.55);
          float horizonBand = exp(-abs(dir.y - 0.03) * 11.0);
          col += vec3(0.11, 0.085, 0.045) * horizonBand;
          vec3 sunDir = normalize(vec3(-0.46, 0.62, -0.63));
          float sunDot = max(dot(dir, sunDir), 0.0);
          col += vec3(0.24, 0.19, 0.10) * pow(sunDot, 18.0) + vec3(0.45, 0.40, 0.28) * pow(sunDot, 160.0);
          gl_FragColor = vec4(col, 1.0);
        }`,
    });
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(120, 24, 12), this.skyMat);
    this.sky.frustumCulled = false;
    this.scene.add(this.sky);

    // 360-degree sunlit cumulus horizon panorama ring surrounding outdoor routes & cities.
    this.horizonTex = new THREE.TextureLoader().load('assets/textures3d/cumulus_horizon.png');
    this.horizonTex.colorSpace = THREE.SRGBColorSpace;
    this.horizonTex.wrapS = THREE.RepeatWrapping;
    this.horizonTex.wrapT = THREE.ClampToEdgeWrapping;
    this.horizonTex.repeat.set(3, 1);
    this.horizonTex.userData.pkSharedDetailTexture = true;
    this.horizonMat = new THREE.MeshBasicMaterial({
      map: this.horizonTex,
      color: 0xffffff,
      side: THREE.BackSide,
      transparent: true,
      opacity: 0.78,
      depthWrite: false,
      fog: false,
    });
    this.horizonPanorama = new THREE.Mesh(new THREE.CylinderGeometry(106, 106, 30, 48, 1, true), this.horizonMat);
    this.horizonPanorama.frustumCulled = false;
    this.scene.add(this.horizonPanorama);

    // Soft illustrated cloud banks add layered parallax in front of the cumulus horizon.
    this.cloudMaterial = new THREE.SpriteMaterial({
      map: this.makeCloudTexture(), color: 0xffffff, transparent: true,
      opacity: 0.72, depthWrite: false, fog: false,
    });
    const cloudLayout: [number, number, number, number, number][] = [
      [-30, 11, -52, 18, 7], [25, 14, -60, 23, 8], [-44, 18, -76, 27, 9],
      [46, 10, -44, 16, 6], [3, 22, -82, 31, 10], [-16, 16, -68, 20, 7],
    ];
    for (const [x, y, z, w, h] of cloudLayout) {
      const cloud = new THREE.Sprite(this.cloudMaterial);
      cloud.position.set(x, y, z);
      cloud.scale.set(w, h, 1);
      this.clouds.add(cloud);
      this.cloudBaseX.push(x);
    }
    this.scene.add(this.clouds);
    this.starfield = createStarfield(420, 98);
    this.scene.add(this.starfield);

    // AAAA desktop post-processing chain: HalfFloat 4x MSAA RenderPass -> contact shadows -> HDR
    // UnrealBloomPass -> ACES OutputPass -> Filmic CAS Micro-Sharpening, Perceptual
    // Vibrance & Warm/Cool Split-Tone ShaderPass (hardware 4x MSAA + CAS avoids 3 extra SMAA passes).
    if (highGpuBudget && !this.performance.constrained) {
      try {
        const rt = new THREE.WebGLRenderTarget(1280, 720, {
          type: THREE.HalfFloatType,
          samples: 4,
          depthTexture: new THREE.DepthTexture(1280, 720),
        });
        const composer = new EffectComposer(this.renderer, rt);
        composer.setPixelRatio(this.currentPixelRatio);
        composer.addPass(new RenderPass(this.scene, this.camera));
        this.contactShade = new ContactShade(this.camera);
        composer.addPass(this.contactShade);
        const bloom = new UnrealBloomPass(new THREE.Vector2(1280, 720), 0.07, 0.28, 1.45);
        composer.addPass(bloom);
        composer.addPass(new OutputPass());
        const grade = new ShaderPass(ThreeStage.makeFilmicPolishShader(1280 * this.currentPixelRatio, 720 * this.currentPixelRatio));
        composer.addPass(grade);
        this.composer = composer;
        this.bloomPass = bloom;
        this.gradePass = grade;
      } catch {
        this.composer = null;
        this.bloomPass = null;
        this.gradePass = null;
      }
    }

    const nowDate = new Date();
    this.currentHour = nowDate.getHours() + nowDate.getMinutes() / 60;
    this.setEnvironment('day');
    this.meshWarmUntil = performance.now() + 10_000;

    // Keep our canvas glued to the Phaser canvas through FIT-scale changes.
    this.game.scale.on(Phaser.Scale.Events.RESIZE, this.onScaleResize);
    window.addEventListener('resize', this.onWindowResize);
  }

  attachDom(): void {
    const pc = this.game.canvas;
    if (pc && pc.parentElement && !this.canvas.parentElement) {
      pc.parentElement.insertBefore(this.canvas, pc);
      // Explicit stacking: the Phaser canvas (UI) must paint ABOVE this one.
      // Without this, an absolutely-positioned canvas paints over the static
      // Phaser canvas regardless of DOM order — hiding all dialogue/menus.
      this.canvas.style.zIndex = '0';
      pc.style.position = 'relative';
      pc.style.zIndex = '1';
      this.syncRect();
    }
  }

  /** Match the Phaser canvas position/size exactly (it is FIT-scaled + centered). */
  syncRect(): void {
    const pc = this.game.canvas;
    if (!pc || !pc.parentElement) return;
    const rect = pc.getBoundingClientRect();
    // iOS briefly reports a 0×0 canvas while rotating, restoring a tab or
    // dismissing an overlay. Retain the last valid projection instead of
    // replacing it with aspect=0, which renders a technically successful but
    // completely black Three.js frame.
    if (!Number.isFinite(rect.width) || !Number.isFinite(rect.height) || rect.width < 2 || rect.height < 2) {
      this.rectTimer = 89; // retry on the next rendered frame
      return;
    }
    const host = pc.parentElement.getBoundingClientRect();
    const left = rect.left - host.left + pc.parentElement.scrollLeft;
    const top = rect.top - host.top + pc.parentElement.scrollTop;
    if (!Number.isFinite(this.lastRect.left) || Math.abs(left - this.lastRect.left) > 0.1) this.canvas.style.left = `${left}px`;
    if (!Number.isFinite(this.lastRect.top) || Math.abs(top - this.lastRect.top) > 0.1) this.canvas.style.top = `${top}px`;
    if (Math.abs(rect.width - this.lastRect.width) > 0.1) this.canvas.style.width = `${rect.width}px`;
    if (Math.abs(rect.height - this.lastRect.height) > 0.1) this.canvas.style.height = `${rect.height}px`;
    const w = Math.max(2, Math.round(rect.width)), h = Math.max(2, Math.round(rect.height));
    if (Math.round(this.lastRect.width) !== w || Math.round(this.lastRect.height) !== h) {
      this.renderer.setSize(w, h, false);
      this.composer?.setSize(w, h);
      this.bloomPass?.resolution.set(w, h);
      const effW = Math.max(1, w * this.currentPixelRatio);
      const effH = Math.max(1, h * this.currentPixelRatio);
      (this.gradePass?.uniforms?.texelSize?.value as THREE.Vector2 | undefined)?.set(1 / effW, 1 / effH);
    }
    const aspect = rect.width / Math.max(1, rect.height);
    if (Math.abs(this.camera.aspect - aspect) > 0.0001) {
      this.camera.aspect = aspect;
      this.camera.updateProjectionMatrix();
    }
    this.lastRect = { left, top, width: rect.width, height: rect.height };
  }

  setEnvironment(profile: EnvProfile): void {
    this.currentEnv = profile;
    // Indoor and battle cameras must not inherit exposure from the last route.
    this.renderer.toneMappingExposure = profile === 'interior' ? 0.90 : 0.94;
    this.battleWeatherActive = false;
    const e = ENVS[profile];
    (this.skyMat.uniforms.top.value as THREE.Color).set(e.skyTop);
    (this.skyMat.uniforms.bottom.value as THREE.Color).set(e.skyBottom);
    this.sky.visible = e.showSky;
    this.scene.fog = new THREE.Fog(e.fog, e.fogNear, e.fogFar);
    this.scene.background = new THREE.Color(e.showSky ? e.skyBottom : e.fog);
    this.hemi.color.set(e.hemiSky);
    this.hemi.groundColor.set(e.hemiGround);
    this.hemi.intensity = e.hemiIntensity;
    this.sun.color.set(e.sun);
    this.sun.intensity = e.sunIntensity;
    this.clouds.visible = e.cloudOpacity > 0;
    this.cloudMaterial.opacity = e.cloudOpacity;
    this.horizonPanorama.visible = e.showSky && e.cloudOpacity > 0;
    this.horizonMat.opacity = Math.min(0.88, e.cloudOpacity * 0.96);
    this.horizonMat.color.set(0xffffff);
    const indoorLike = profile === 'interior' || profile === 'cave';
    this.scene.environment = indoorLike ? this.indoorEnvTex : this.outdoorEnvTex;
    const battle = profile === 'battle';
    this.rim.color.set(battle ? 0x79cfff : 0x9ed8ff);
    this.rim.intensity = battle ? 0.84 : profile === 'interior' ? 0.28 : 0.24;
    this.fill.color.set(battle ? 0xffa55f : 0xffdab0);
    this.fill.intensity = battle ? 0.34 : profile === 'interior' ? 0.3 : 0.2;
    this.scene.environmentIntensity = battle ? 0.44 : profile === 'interior' ? 0.38 : profile === 'cave' ? 0.28 : 0.4;
    this.activeSunOffset.copy(this.sunOffset);
    if (this.bloomPass) {
      this.bloomPass.strength = profile === 'cave' ? 0.12 : battle ? 0.09 : 0.07;
    }
    if (this.gradePass?.uniforms) {
      this.gradePass.uniforms.warmCool.value = profile === 'snow' || profile === 'cave' ? 0.28 : 0.54;
      this.gradePass.uniforms.vibrance.value = profile === 'cave' ? 0.10 : 0.14;
    }
    this.lastAppliedHour = NaN;
    this.lastAppliedLampGlow = -1;
    if (profile === 'day' || profile === 'snow') {
      this.applyTimeOfDay(0, true);
    } else {
      this.starfield.visible = false;
      this.currentLampGlow = profile === 'cave' ? 0.9 : 0;
      this.updateLampGlow(this.currentLampGlow, true);
    }
  }

  setTimeMode(mode: TimeMode): void {
    this.timeMode = mode;
    if (mode === 'real') {
      const d = new Date();
      this.currentHour = d.getHours() + d.getMinutes() / 60 + d.getSeconds() / 3600;
      this.realClockPollTimer = 0;
    }
    this.applyTimeOfDay(0, true);
  }

  setTimePreset(preset: TimePreset): void {
    this.timeMode = 'fixed';
    this.currentHour = PRESET_HOURS[preset];
    this.applyTimeOfDay(0, true);
  }

  setTimeOfDayHour(hour: number): void {
    this.timeMode = 'fixed';
    this.currentHour = ((hour % 24) + 24) % 24;
    this.applyTimeOfDay(0, true);
  }

  getTimeOfDayState(): { mode: TimeMode; hour: number; lampGlow: number } {
    return { mode: this.timeMode, hour: this.currentHour, lampGlow: this.currentLampGlow };
  }

  updateTimeOfDay(dt: number): void {
    this.dioramaTime += Math.max(0, dt);
    if (this.battleWeatherActive || (this.currentEnv !== 'day' && this.currentEnv !== 'snow')) {
      this.starfield.visible = false;
      return;
    }
    this.applyTimeOfDay(dt);
  }

  private applyTimeOfDay(dt: number, force = false): void {
    if (this.timeMode === 'real') {
      this.realClockPollTimer += Math.max(0, dt);
      if (force || this.realClockPollTimer >= 1) {
        const d = new Date();
        this.currentHour = d.getHours() + d.getMinutes() / 60 + d.getSeconds() / 3600;
        this.realClockPollTimer = 0;
      }
    } else if (this.timeMode === 'cycle' && dt > 0) {
      this.currentHour = (this.currentHour + dt * this.cycleSpeedHoursPerSec) % 24;
    }
    if (this.battleWeatherActive || (this.currentEnv !== 'day' && this.currentEnv !== 'snow')) return;
    const hourChanged = force || !Number.isFinite(this.lastAppliedHour) || Math.abs(this.currentHour - this.lastAppliedHour) >= 0.0002;
    if (hourChanged) {
      this.lastAppliedHour = this.currentHour;
      const s = sampleTimeOfDay(this.currentHour);
      const snow = this.currentEnv === 'snow';
      const skyTop = snow ? this.snowSkyTopScratch.copy(s.skyTop).lerp(this.snowTintTop, 0.25) : s.skyTop;
      const skyBottom = snow ? this.snowSkyBottomScratch.copy(s.skyBottom).lerp(this.snowTintBottom, 0.28) : s.skyBottom;
      const fogCol = snow ? this.snowFogScratch.copy(s.fog).lerp(this.snowTintFog, 0.24) : s.fog;
      (this.skyMat.uniforms.top.value as THREE.Color).copy(skyTop);
      (this.skyMat.uniforms.bottom.value as THREE.Color).copy(skyBottom);
      if (this.scene.fog instanceof THREE.Fog) this.scene.fog.color.copy(fogCol);
      if (this.scene.background instanceof THREE.Color) this.scene.background.copy(skyBottom);
      this.hemi.color.copy(s.hemiSky);
      this.hemi.groundColor.copy(s.hemiGround);
      this.hemi.intensity = snow ? s.hemiIntensity * 1.06 : s.hemiIntensity;
      this.sun.color.copy(s.sunColor);
      this.sun.intensity = snow ? s.sunIntensity * 0.92 : s.sunIntensity;
      this.activeSunOffset.copy(s.sunOffset);
      const effCloud = snow ? Math.max(0.22, s.cloudOpacity) : s.cloudOpacity;
      this.clouds.visible = effCloud > 0.02;
      this.cloudMaterial.opacity = effCloud;
      this.horizonPanorama.visible = effCloud > 0.02;
      this.horizonMat.opacity = Math.min(0.88, effCloud * 0.96);
      this.horizonMat.color.copy(this.horizonTintScratch.copy(skyBottom).lerp(this.whiteColor, 0.56));
      this.renderer.toneMappingExposure = s.exposure;
      if (this.bloomPass) this.bloomPass.strength = 0.07 + s.bloomBoost;
      this.currentLampGlow = s.lampGlow;
      this.currentStarOpacity = s.starOpacity;
      this.starfield.visible = this.currentStarOpacity > 0.02;
      this.updateLampGlow(this.currentLampGlow, force);
    }
    if (this.starfield.visible) {
      const starMat = this.starfield.material as THREE.PointsMaterial;
      starMat.opacity = this.currentStarOpacity * (0.86 + 0.14 * Math.sin(this.dioramaTime * 1.4));
    }
  }

  private lightWater(water: THREE.ShaderMaterial) {
    const u = water.uniforms;
    u.skyTint.value.copy(this.skyMat.uniforms.bottom.value);
    u.sunTint.value.copy(this.sun.color);
    u.sunDirection.value.copy(this.activeSunOffset).normalize();
    u.twilight.value = this.currentLampGlow;
  }

  private updateLampGlow(glow: number, force = false): void {
    for (const water of this.waters) this.lightWater(water);
    if (!force && Math.abs(glow - this.lastAppliedLampGlow) < 0.002) return;
    this.lastAppliedLampGlow = glow;
    for (const field of this.lightFields) {
      field.material.uniforms.night.value = glow;
      field.visible = glow > .005 || field.userData.minerals > 0;
    }
    const intensity = glow * 2.4;
    for (const mat of this.lampMaterials) {
      mat.emissiveIntensity = intensity;
    }
  }

  /** Temporary battle-weather grading. Particle/sun objects live in
   * BattleMirror; this adjusts the actual sky, clouds, fog and arena lighting so
   * Snowscape and Sunny Day change the whole 3D field instead of adding a flat
   * screen overlay. */
  setBattleWeather(weather: 'clear' | 'rain' | 'sun' | 'sand' | 'snow'): void {
    this.setEnvironment('battle');
    this.battleWeatherActive = true;
    this.starfield.visible = false;
    if (weather === 'snow') {
      (this.skyMat.uniforms.top.value as THREE.Color).set(0x7893b7);
      (this.skyMat.uniforms.bottom.value as THREE.Color).set(0xeaf3fb);
      this.scene.background = new THREE.Color(0xe4eef7);
      this.scene.fog = new THREE.Fog(0xdde8f2, 22, 62);
      this.hemi.color.set(0xeaf4ff);
      this.hemi.groundColor.set(0xb9cad8);
      this.sun.color.set(0xe8f2ff);
      this.sun.intensity = 0.92;
      this.cloudMaterial.opacity = 0.9;
      this.horizonMat.opacity = 0.85;
    } else if (weather === 'sun') {
      (this.skyMat.uniforms.top.value as THREE.Color).set(0x168ee8);
      (this.skyMat.uniforms.bottom.value as THREE.Color).set(0xffefb4);
      this.scene.background = new THREE.Color(0xffe8a6);
      this.scene.fog = new THREE.Fog(0xf8dd9b, 42, 118);
      this.hemi.color.set(0xfff1c5);
      this.hemi.groundColor.set(0xb49a59);
      this.hemi.intensity = 1.24;
      this.sun.color.set(0xffd276);
      this.sun.intensity = 3.15;
      this.cloudMaterial.opacity = 0.12;
      this.horizonMat.opacity = 0.24;
    } else if (weather === 'rain') {
      (this.skyMat.uniforms.top.value as THREE.Color).set(0x405775);
      (this.skyMat.uniforms.bottom.value as THREE.Color).set(0x9eb4c5);
      this.scene.background = new THREE.Color(0x93aabc);
      this.scene.fog = new THREE.Fog(0x899ead, 24, 68);
      this.sun.intensity = 0.62;
      this.cloudMaterial.opacity = 0.94;
      this.horizonMat.opacity = 0.88;
      this.horizonMat.color.set(0xbfd0de);
    } else if (weather === 'sand') {
      (this.skyMat.uniforms.top.value as THREE.Color).set(0xad7943);
      (this.skyMat.uniforms.bottom.value as THREE.Color).set(0xe4c184);
      this.scene.background = new THREE.Color(0xd8b273);
      this.scene.fog = new THREE.Fog(0xc69d61, 14, 46);
      this.sun.color.set(0xffce83);
      this.sun.intensity = 1.18;
      this.cloudMaterial.opacity = 0.18;
      this.horizonMat.opacity = 0.28;
      this.horizonMat.color.set(0xf0d2a2);
    }
  }

  /** Scene-specific clear/fog colour used by bright authored interiors. */
  setBackgroundColor(color: number): void {
    this.scene.background = new THREE.Color(color);
    if (this.scene.fog instanceof THREE.Fog) this.scene.fog.color.set(color);
  }

  setVisible(v: boolean): void {
    if (this.visible === v) return;
    this.visible = v;
    this.canvas.style.display = v ? 'block' : 'none';
  }

  /** Dynamically tune only the 3D render-buffer density. Scene geometry, PBR
   * materials, shadows, effects and the full-resolution Phaser UI are unchanged. */
  setQualityScale(scale: number): boolean {
    const nextScale = Math.max(0.67, Math.min(1, scale));
    const nextRatio = Math.max(
      this.performance.minPixelRatio,
      this.performance.maxPixelRatio * nextScale,
    );
    if (Math.abs(nextRatio - this.currentPixelRatio) < 0.04) return false;
    this.qualityScale = nextScale;
    this.currentPixelRatio = nextRatio;
    this.renderer.setPixelRatio(nextRatio);
    this.composer?.setPixelRatio(nextRatio);
    // setPixelRatio resizes the drawing buffer; reassert the FIT-aligned CSS
    // rectangle and projection while preserving the logical viewport.
    this.lastRect.width = 0;
    this.lastRect.height = 0;
    this.syncRect();
    return true;
  }

  getQualityScale(): number { return this.qualityScale; }

  /** Fully discard a lost/failed renderer so Engine3D can recreate the 3D
   *  stage in-place. World maps never need to reveal their 2D background while
   *  a mobile browser recovers a WebGL context. */
  destroy(): void {
    this.game.scale.off(Phaser.Scale.Events.RESIZE, this.onScaleResize);
    window.removeEventListener('resize', this.onWindowResize);
    this.canvas.remove();
    try { this.contactShade?.dispose(); } catch { /* context may already be gone */ }
    try { this.bloomPass?.dispose(); } catch { /* context may already be gone */ }
    try { this.gradePass?.dispose(); } catch { /* context may already be gone */ }
    try { this.composer?.dispose(); } catch { /* context may already be gone */ }
    this.composer = null;
    this.bloomPass = null;
    this.gradePass = null;
    try {
      this.indoorEnvTex.dispose();
      this.outdoorEnvTex.dispose();
      this.horizonPanorama.geometry.dispose();
      this.horizonMat.dispose();
      this.horizonTex.dispose();
    } catch { /* context may already be gone */ }
    try { disposeDeep(this.worldRoot); } catch { /* context may already be gone */ }
    releaseModelGpuResources();
    releasePropGpuResources(true);
    clearReliefCache();
    try { this.renderer.dispose(); } catch { /* context may already be gone */ }
  }

  getRenderStats(): { calls: number; triangles: number; pixelRatio: number } {
    return {
      calls: this.renderer.info.render.calls,
      triangles: this.renderer.info.render.triangles,
      pixelRatio: this.currentPixelRatio,
    };
  }

  /** Async GLBs can arrive long after the first world scan. Mirrors call this
   * when one is attached so texture/shadow preparation happens on the next frame. */
  requestMeshPreparation(): void { this.nextMeshPreparationAt = 0; }

  /** Whether it is safe to make the Phaser canvas transparent this frame. */
  isHealthy(): boolean {
    if (this.contextLost) return false;
    try { return !this.renderer.getContext().isContextLost(); }
    catch { return false; }
  }

  /** Replace the world root with a fresh empty group (disposing the old content). */
  resetWorld(): THREE.Group {
    this.scene.remove(this.worldRoot);
    disposeDeep(this.worldRoot);
    // Keep LRU-bounded GLB, prop and relief caches warm across map and battle
    // transitions so 3D scenes render on Frame 0 without re-decoding models.
    releasePropGpuResources(false);
    this.worldRoot = new THREE.Group();
    this.scene.add(this.worldRoot);
    this.preparedMeshes = new WeakSet<THREE.Mesh>();
    this.lampMaterials.clear();
    this.waters.clear();
    this.lightFields.clear();
    this.nextMeshPreparationAt = 0;
    this.meshWarmUntil = performance.now() + 10_000;
    this.lastShadowAt = -Infinity;
    return this.worldRoot;
  }

  render(): boolean {
    if (!this.isHealthy()) return false;
    const p = this.camera.position, q = this.camera.quaternion;
    if (!(Number.isFinite(p.x) && Number.isFinite(p.y) && Number.isFinite(p.z)
      && Number.isFinite(q.x) && Number.isFinite(q.y) && Number.isFinite(q.z) && Number.isFinite(q.w)
      && Number.isFinite(this.camera.aspect) && Number.isFinite(this.camera.near) && Number.isFinite(this.camera.far))
      || this.camera.aspect <= 0 || this.camera.near <= 0 || this.camera.far <= this.camera.near) {
      return false;
    }
    // Periodic safety re-sync (layout can shift without a resize event, e.g. fonts).
    if (++this.rectTimer >= 180) { this.rectTimer = 0; this.syncRect(); }
    const now = performance.now();
    this.sky.position.copy(this.camera.position);
    this.horizonPanorama.position.set(this.camera.position.x, this.camera.position.y + 6.5, this.camera.position.z);
    this.horizonPanorama.rotation.y = now * 0.000014;
    this.clouds.position.copy(this.camera.position);
    this.starfield.position.copy(this.camera.position);
    if (this.clouds.visible) {
      for (let i = 0; i < this.clouds.children.length; i++) {
        const base = this.cloudBaseX[i] ?? 0;
        this.clouds.children[i].position.x = base + Math.sin(now * 0.00014 + i * 1.3) * 2.4;
      }
    }
    // Keep the sun and its compact shadow camera centred on the visible action.
    // The fixed direction preserves the painted look while avoiding low-res
    // shadows spread across an entire route.
    this.camera.getWorldDirection(this.viewDir);
    this.lightFocus.copy(this.camera.position).addScaledVector(this.viewDir, 8);
    this.sun.target.position.copy(this.lightFocus);
    this.sun.position.copy(this.lightFocus).add(this.activeSunOffset);
    this.rim.target.position.copy(this.lightFocus);
    this.rim.position.copy(this.lightFocus).add(this.rimOffset);
    this.fill.target.position.copy(this.lightFocus);
    this.fill.position.copy(this.lightFocus).add(this.fillOffset);
    this.sun.target.updateMatrixWorld();
    this.rim.target.updateMatrixWorld();
    this.fill.target.updateMatrixWorld();
    let freshlyPrepared = 0;
    if (now >= this.nextMeshPreparationAt) {
      freshlyPrepared = this.prepareWorldMeshes();
      this.nextMeshPreparationAt = now + (freshlyPrepared > 0 ? 700 : now < this.meshWarmUntil ? 1_500 : 6_000);
    }
    const focusMoved = !Number.isFinite(this.lastShadowFocus.x)
      || this.lightFocus.distanceToSquared(this.lastShadowFocus) > 0.0004
      || this.activeSunOffset.distanceToSquared(this.lastShadowSun) > 0.0004;
    const shadowIntervalMs = (focusMoved || freshlyPrepared > 0 || this.currentEnv === 'battle')
      ? (1000 / this.performance.shadowFps)
      : 420;
    if (now - this.lastShadowAt >= shadowIntervalMs) {
      this.renderer.shadowMap.needsUpdate = true;
      this.lastShadowAt = now;
      this.lastShadowFocus.copy(this.lightFocus);
      this.lastShadowSun.copy(this.activeSunOffset);
    }
    if (this.composer && !this.contextLost) {
      this.composer.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }
    return this.isHealthy();
  }

  private prepareWorldMeshes(): number {
    let prepared = 0;
    this.worldRoot.traverse(obj => {
      const mesh = obj as THREE.Mesh;
      if (!mesh.isMesh || this.preparedMeshes.has(mesh)) return;
      this.preparedMeshes.add(mesh);
      prepared++;
      tuneModelTextures(mesh, this.maxAnisotropy);
      const mats = (Array.isArray(mesh.material) ? mesh.material : [mesh.material]) as THREE.Material[];
      for (const m of mats) {
        if (m instanceof THREE.ShaderMaterial && m.userData.lightField) {
          this.lightFields.add(mesh as THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>);
          m.uniforms.night.value = this.currentLampGlow;
          mesh.visible = this.currentLampGlow > .005 || mesh.userData.minerals > 0;
        }
        if (mesh.name === 'tidal-water' && m instanceof THREE.ShaderMaterial) {
          this.waters.add(m);
          this.lightWater(m);
        }
        if (m instanceof THREE.MeshStandardMaterial && m.userData?.dioramaLamp === true) {
          m.emissiveIntensity = this.currentLampGlow * 2.4;
          this.lampMaterials.add(m);
        }
      }
      const translucent = mats.some(m => m.transparent || m.opacity < 0.98);
      const flatNonCaster = mesh.name === 'generated-terrain-ground' || mesh.name === 'generated-terrain-skirt';
      mesh.castShadow = !translucent && !flatNonCaster && !mesh.userData.noShadow;
      mesh.receiveShadow = !translucent;
    });
    return prepared;
  }

  private makeCloudTexture(): THREE.CanvasTexture {
    const c = document.createElement('canvas');
    c.width = 256; c.height = 128;
    const ctx = c.getContext('2d')!;
    const glow = ctx.createRadialGradient(128, 70, 8, 128, 70, 105);
    glow.addColorStop(0, 'rgba(255,255,255,1)');
    glow.addColorStop(0.62, 'rgba(255,255,255,0.92)');
    glow.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.ellipse(128, 74, 108, 36, 0, 0, Math.PI * 2);
    ctx.fill();
    for (const [x, y, rx, ry] of [[70, 70, 36, 28], [108, 52, 48, 38], [151, 47, 42, 34], [188, 69, 38, 28]] as const) {
      const p = ctx.createRadialGradient(x, y - 5, 2, x, y, rx);
      p.addColorStop(0, 'rgba(255,255,255,0.98)');
      p.addColorStop(0.72, 'rgba(255,255,255,0.88)');
      p.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = p;
      ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); ctx.fill();
    }
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.minFilter = THREE.LinearFilter;
    return tex;
  }

  /** Outdoor sunlit sky + golden sun + emerald ground-bounce scene for PMREM HDRI reflections. */
  private buildOutdoorEnvironmentScene(): { scene: THREE.Scene; dispose: () => void } {
    const envScene = new THREE.Scene();
    const geo = new THREE.SphereGeometry(20, 32, 16);
    const mat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      uniforms: {},
      vertexShader: `varying vec3 vDir; void main() { vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `
        varying vec3 vDir;
        void main() {
          vec3 d = normalize(vDir);
          vec3 skyZenith = vec3(0.16, 0.52, 0.96);
          vec3 skyHorizon = vec3(0.94, 0.97, 1.02);
          vec3 groundBounce = vec3(0.38, 0.48, 0.31);
          vec3 col = d.y >= 0.0
            ? mix(skyHorizon, skyZenith, pow(clamp(d.y, 0.0, 1.0), 0.58))
            : mix(skyHorizon * 0.85, groundBounce, pow(clamp(-d.y, 0.0, 1.0), 0.45));
          float horizonGlow = exp(-abs(d.y) * 9.0);
          col += vec3(0.22, 0.17, 0.09) * horizonGlow;
          vec3 sunDir = normalize(vec3(-0.46, 0.62, -0.63));
          float sunDot = max(dot(d, sunDir), 0.0);
          col += vec3(0.85, 0.72, 0.46) * pow(sunDot, 16.0) + vec3(7.2, 6.5, 4.9) * pow(sunDot, 180.0);
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    envScene.add(new THREE.Mesh(geo, mat));
    return {
      scene: envScene,
      dispose: () => {
        geo.dispose();
        mat.dispose();
      },
    };
  }

  /** Contrast-Adaptive Micro-Sharpening (CAS) + Perceptual Vibrance + Sunlit Split-Toning shader. */
  private static makeFilmicPolishShader(effW: number, effH: number) {
    return {
      name: 'AAAAFilmicPolishShader',
      uniforms: {
        tDiffuse: { value: null as THREE.Texture | null },
        texelSize: { value: new THREE.Vector2(1 / Math.max(1, effW), 1 / Math.max(1, effH)) },
        sharpness: { value: 0.32 },
        vibrance: { value: 0.14 },
        warmCool: { value: 0.54 },
      },
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform sampler2D tDiffuse;
        uniform vec2 texelSize;
        uniform float sharpness;
        uniform float vibrance;
        uniform float warmCool;
        varying vec2 vUv;

        float luma(vec3 c) {
          return dot(c, vec3(0.2126, 0.7152, 0.0722));
        }

        void main() {
          vec4 centerSample = texture2D(tDiffuse, vUv);
          vec3 c = centerSample.rgb;
          vec3 n = texture2D(tDiffuse, vUv + vec2(0.0, texelSize.y)).rgb;
          vec3 s = texture2D(tDiffuse, vUv - vec2(0.0, texelSize.y)).rgb;
          vec3 e = texture2D(tDiffuse, vUv + vec2(texelSize.x, 0.0)).rgb;
          vec3 w = texture2D(tDiffuse, vUv - vec2(texelSize.x, 0.0)).rgb;

          vec3 minNbr = min(c, min(min(n, s), min(e, w)));
          vec3 maxNbr = max(c, max(max(n, s), max(e, w)));
          vec3 blur = 0.25 * (n + s + e + w);
          float localContrast = clamp(1.0 - luma(maxNbr - minNbr), 0.0, 1.0);
          vec3 sharpened = clamp(c + (c - blur) * (sharpness * (0.45 + 0.55 * localContrast)), minNbr, maxNbr);

          float lum = luma(sharpened);
          float maxCh = max(sharpened.r, max(sharpened.g, sharpened.b));
          float minCh = min(sharpened.r, min(sharpened.g, sharpened.b));
          float sat = maxCh - minCh;
          vec3 col = mix(vec3(lum), sharpened, 1.0 + vibrance * (1.0 - sat));

          vec3 shadowTint = vec3(0.978, 0.992, 1.024);
          vec3 highlightTint = vec3(1.022, 1.008, 0.978);
          vec3 splitGraded = col * mix(shadowTint, highlightTint, smoothstep(0.18, 0.84, lum));
          col = mix(col, splitGraded, warmCool);

          vec2 centered = vUv - 0.5;
          float vig = 1.0 - dot(centered, centered) * 0.10;
          col *= clamp(vig, 0.93, 1.0);

          gl_FragColor = vec4(clamp(col, 0.0, 1.0), centerSample.a);
        }
      `,
    };
  }
}

/** Dispose geometries, materials and their private textures created per scene. */
export function disposeDeep(root: THREE.Object3D): void {
  const disposedTextures = new Set<THREE.Texture>();
  const disposedMaterials = new Set<THREE.Material>();
  const disposeMaterial = (material: THREE.Material, sharedTextures: boolean): void => {
    if (disposedMaterials.has(material)) return;
    disposedMaterials.add(material);
    // Textures are separate GPU resources; Material.dispose() does not release
    // them. gradientMap is the process-wide toon ramp and must remain shared.
    for (const [key, value] of Object.entries(material)) {
      if (sharedTextures || key === 'gradientMap' || !(value instanceof THREE.Texture) || value.userData.pkSharedDetailTexture || disposedTextures.has(value)) continue;
      disposedTextures.add(value);
      value.dispose();
    }
    material.dispose();
  };
  root.traverse(o => {
    const mesh = o as THREE.Mesh;
    if (mesh instanceof THREE.InstancedMesh) mesh.dispose();
    if (mesh.geometry && !(mesh.userData.sharedGeo)) mesh.geometry.dispose?.();
    const mat = mesh.material as THREE.Material | THREE.Material[] | undefined;
    if (mat && !mesh.userData.sharedMat) {
      const sharedTextures = mesh.userData.sharedTextures === true;
      if (Array.isArray(mat)) mat.forEach(material => disposeMaterial(material, sharedTextures));
      else disposeMaterial(mat, sharedTextures);
    }
  });
}
