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

// ── Three.js stage (Pokémon Legends: Arceus Sumi-Watercolor & Ukiyo-e Edition)
// Owns the WebGL canvas (kept exactly underneath the Phaser canvas, which
// renders UI on top with a transparent background while 3D mode is active),
// the scene graph, lights, Hisui sky dome, ukiyo-e cloud horizon scroll, and
// washi-watercolor cel grading.

export type EnvProfile = 'day' | 'snow' | 'cave' | 'interior' | 'battle';

interface EnvColors {
  skyTop: number; skyBottom: number; fog: number; fogNear: number; fogFar: number;
  hemiSky: number; hemiGround: number; hemiIntensity: number;
  sun: number; sunIntensity: number; showSky: boolean; cloudOpacity: number;
}

const ENVS: Record<EnvProfile, EnvColors> = {
  day:      { skyTop: 0x2675d4, skyBottom: 0xeee9da, fog: 0xe4e8e1, fogNear: 38, fogFar: 106,
              hemiSky: 0xf4f5ec, hemiGround: 0x929a7c, hemiIntensity: 1.06, sun: 0xffefcf, sunIntensity: 1.64, showSky: true, cloudOpacity: 0.86 },
  snow:     { skyTop: 0x6799cf, skyBottom: 0xf4f6f8, fog: 0xeaf0f5, fogNear: 25, fogFar: 66,
              hemiSky: 0xf4f8ff, hemiGround: 0xc8d7e4, hemiIntensity: 1.12, sun: 0xfff8ec, sunIntensity: 1.42, showSky: true, cloudOpacity: 0.88 },
  cave:     { skyTop: 0x131324, skyBottom: 0x2d2842, fog: 0x1a1728, fogNear: 9, fogFar: 34,
              hemiSky: 0x67608c, hemiGround: 0x282336, hemiIntensity: 1.02, sun: 0xb0a3df, sunIntensity: 0.82, showSky: true, cloudOpacity: 0 },
  interior: { skyTop: 0x2e2a39, skyBottom: 0x423b4f, fog: 0x352f40, fogNear: 22, fogFar: 52,
              hemiSky: 0xfff6e4, hemiGround: 0x8d7d6a, hemiIntensity: 1.18, sun: 0xffebc6, sunIntensity: 1.16, showSky: false, cloudOpacity: 0 },
  battle:   { skyTop: 0x2572d0, skyBottom: 0xede8d9, fog: 0xe2e7e0, fogNear: 34, fogFar: 104,
              hemiSky: 0xf2f4ec, hemiGround: 0x8fa876, hemiIntensity: 1.00, sun: 0xffefcf, sunIntensity: 1.58, showSky: true, cloudOpacity: 0.80 },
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
  private washiTex: THREE.Texture;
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
  private hisuiMotes: THREE.Points;
  private hisuiMotesMat: THREE.PointsMaterial;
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
  private readonly snowTintBottom = new THREE.Color(0xeef4fa);
  private readonly snowTintFog = new THREE.Color(0xe6eff8);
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
    this.renderer.toneMappingExposure = 0.94;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.shadowMap.autoUpdate = false;
    this.currentPixelRatio = this.performance.maxPixelRatio;
    this.renderer.setPixelRatio(this.currentPixelRatio);
    this.maxAnisotropy = Math.min(
      this.performance.textureAnisotropy,
      this.renderer.capabilities.getMaxAnisotropy(),
    );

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

    this.hemi = new THREE.HemisphereLight(0xf4f5ec, 0x929a7c, 1.12);
    this.scene.add(this.hemi);
    this.sun = new THREE.DirectionalLight(0xffefcf, 1.64);
    this.sun.position.set(-6, 12, 5);
    this.sun.castShadow = true;
    const shadowSize = highGpuBudget ? 1536 : 1024;
    this.sun.shadow.mapSize.set(shadowSize, shadowSize);
    this.sun.shadow.bias = -0.00035;
    this.sun.shadow.normalBias = 0.035;
    this.sun.shadow.intensity = 0.65;
    this.sun.shadow.radius = 3.0;
    const shadowCam = this.sun.shadow.camera;
    shadowCam.left = shadowCam.bottom = -18;
    shadowCam.right = shadowCam.top = 18;
    shadowCam.near = 0.5;
    shadowCam.far = 55;
    shadowCam.updateProjectionMatrix();
    this.scene.add(this.sun);
    this.scene.add(this.sun.target);
    this.rim = new THREE.DirectionalLight(0x9ee0ff, 0);
    this.fill = new THREE.DirectionalLight(0xffc078, 0);
    this.scene.add(this.rim, this.rim.target, this.fill, this.fill.target);

    // Legends: Arceus Hisui watercolor sky dome with warm parchment horizon mist,
    // soft brush-band sky wash, and subtle celestial summit aura over the north (-Z).
    this.skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        top: { value: new THREE.Color(0x2675d4) },
        bottom: { value: new THREE.Color(0xeee9da) },
      },
      vertexShader: `varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
      fragmentShader: `varying vec3 vP; uniform vec3 top; uniform vec3 bottom;
        void main(){
          vec3 dir = normalize(vP);
          float h = clamp(dir.y * 1.35 + 0.28, 0.0, 1.0);
          // Subtle dry-brush horizontal watercolor sky wash bands
          float brushWash = 0.014 * sin(dir.y * 34.0 + sin(dir.x * 5.0 + dir.z * 4.0) * 1.8);
          float hw = clamp(h + brushWash, 0.0, 1.0);
          vec3 mid = mix(bottom, top, 0.44) + vec3(0.035, 0.048, 0.055);
          vec3 col = hw < 0.44 ? mix(bottom, mid, hw / 0.44) : mix(mid, top, (hw - 0.44) / 0.56);
          float horizonBand = exp(-abs(dir.y - 0.025) * 9.5);
          col += vec3(0.125, 0.098, 0.052) * horizonBand;
          // Gentle Mount Coronet / Sacred Peak celestial golden-violet shimmer high to the north
          vec3 riftDir = normalize(vec3(0.04, 0.44, -0.89));
          float riftGlow = pow(max(dot(dir, riftDir), 0.0), 14.0);
          col += vec3(0.075, 0.062, 0.105) * riftGlow;
          vec3 sunDir = normalize(vec3(-0.46, 0.62, -0.63));
          float sunDot = max(dot(dir, sunDir), 0.0);
          col += vec3(0.26, 0.20, 0.10) * pow(sunDot, 16.0) + vec3(0.48, 0.42, 0.28) * pow(sunDot, 150.0);
          gl_FragColor = vec4(col, 1.0);
        }`,
    });
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(120, 24, 12), this.skyMat);
    this.sky.frustumCulled = false;
    this.scene.add(this.sky);

    // 360-degree Blender-generated Legends: Arceus ukiyo-e swirling cloud & sumi mountain horizon scroll.
    const texLoader = new THREE.TextureLoader();
    this.horizonTex = texLoader.load('assets/textures3d/arceus_ukiyoe_horizon.png');
    this.horizonTex.colorSpace = THREE.SRGBColorSpace;
    this.horizonTex.wrapS = THREE.RepeatWrapping;
    this.horizonTex.wrapT = THREE.ClampToEdgeWrapping;
    this.horizonTex.repeat.set(2.5, 1);
    this.horizonTex.userData.pkSharedDetailTexture = true;
    this.horizonMat = new THREE.MeshBasicMaterial({
      map: this.horizonTex,
      color: 0xffffff,
      side: THREE.BackSide,
      transparent: true,
      opacity: 0.86,
      depthWrite: false,
      fog: false,
    });
    this.horizonPanorama = new THREE.Mesh(new THREE.CylinderGeometry(106, 106, 32, 48, 1, true), this.horizonMat);
    this.horizonPanorama.frustumCulled = false;
    this.scene.add(this.horizonPanorama);

    // Seamless hand-made Hanji / Washi paper fiber & watercolor brush-wash texture for post-grading.
    this.washiTex = texLoader.load('assets/textures3d/arceus_washi_grain.png');
    this.washiTex.wrapS = THREE.RepeatWrapping;
    this.washiTex.wrapT = THREE.RepeatWrapping;
    this.washiTex.colorSpace = THREE.NoColorSpace;
    this.washiTex.userData.pkSharedDetailTexture = true;

    // Stylized golden-rimmed ukiyo-e cloud sprites add parallax in front of the horizon scroll.
    this.cloudMaterial = new THREE.SpriteMaterial({
      map: this.makeCloudTexture(), color: 0xfffaf0, transparent: true,
      opacity: 0.76, depthWrite: false, fog: false,
    });
    const cloudLayout: [number, number, number, number, number][] = [
      [-30, 12, -52, 20, 7.5], [25, 14.5, -60, 24, 8.5], [-44, 18.5, -76, 28, 9.5],
      [46, 10.5, -44, 17, 6.5], [3, 22.5, -82, 33, 10.5], [-16, 16.5, -68, 21, 7.5],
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

    // Drifting Hisui golden-celadon spirit & pollen motes around the camera
    const moteCount = highGpuBudget ? 84 : 42;
    const motePos = new Float32Array(moteCount * 3);
    for (let i = 0; i < moteCount; i++) {
      const ang = (i * 2.39996) % (Math.PI * 2);
      const rad = 2.5 + ((i * 7.13) % 19.5);
      const my = 0.35 + ((i * 1.93) % 5.4);
      motePos[i * 3] = Math.cos(ang) * rad;
      motePos[i * 3 + 1] = my;
      motePos[i * 3 + 2] = Math.sin(ang) * rad;
    }
    const moteGeo = new THREE.BufferGeometry();
    moteGeo.setAttribute('position', new THREE.BufferAttribute(motePos, 3));
    this.hisuiMotesMat = new THREE.PointsMaterial({
      map: this.makeSpiritMoteTexture(),
      color: 0xfff3c8,
      size: 0.22,
      transparent: true,
      opacity: 0.56,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      fog: true,
    });
    this.hisuiMotes = new THREE.Points(moteGeo, this.hisuiMotesMat);
    this.hisuiMotes.frustumCulled = false;
    this.scene.add(this.hisuiMotes);

    // Legends: Arceus desktop post-processing chain:
    // HalfFloat 4x MSAA RenderPass -> Sumi-e Brush-Ink & ContactShade -> HDR UnrealBloomPass
    // -> ACES OutputPass -> Hisui Washi-Watercolor Cel Split-Tone & CAS Polish Pass.
    if (highGpuBudget && !this.performance.constrained) {
      try {
        const rt = new THREE.WebGLRenderTarget(1280, 720, {
          type: THREE.HalfFloatType,
          samples: 2,
          depthTexture: new THREE.DepthTexture(1280, 720),
        });
        const composer = new EffectComposer(this.renderer, rt);
        composer.setPixelRatio(this.currentPixelRatio);
        composer.addPass(new RenderPass(this.scene, this.camera));
        this.contactShade = new ContactShade(this.camera);
        composer.addPass(this.contactShade);
        const bloom = new UnrealBloomPass(new THREE.Vector2(640, 360), 0.075, 0.30, 1.42);
        composer.addPass(bloom);
        composer.addPass(new OutputPass());
        const grade = new ShaderPass(
          ThreeStage.makeFilmicPolishShader(
            1280 * this.currentPixelRatio,
            720 * this.currentPixelRatio,
            this.washiTex,
          ),
        );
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

    this.game.scale.on(Phaser.Scale.Events.RESIZE, this.onScaleResize);
    window.addEventListener('resize', this.onWindowResize);
  }

  attachDom(): void {
    const pc = this.game.canvas;
    if (pc && pc.parentElement && !this.canvas.parentElement) {
      pc.parentElement.insertBefore(this.canvas, pc);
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
    if (!Number.isFinite(rect.width) || !Number.isFinite(rect.height) || rect.width < 2 || rect.height < 2) {
      this.rectTimer = 89;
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
      this.bloomPass?.resolution.set(Math.max(1, Math.round(w * 0.5)), Math.max(1, Math.round(h * 0.5)));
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
    this.horizonMat.opacity = Math.min(0.92, e.cloudOpacity * 0.98);
    this.horizonMat.color.set(0xffffff);
    const indoorLike = profile === 'interior' || profile === 'cave';
    this.scene.environment = indoorLike ? this.indoorEnvTex : this.outdoorEnvTex;
    const battle = profile === 'battle';
    // Legends: Arceus golden-hour rim & cool celadon bounce fill
    this.rim.color.set(battle ? 0xffe0a3 : profile === 'snow' ? 0xbce6ff : 0xffdf9e);
    this.rim.intensity = battle ? 0.94 : profile === 'interior' ? 0.28 : profile === 'cave' ? 0.42 : 0.54;
    this.fill.color.set(battle ? 0x9ad4e8 : 0xb8d9d0);
    this.fill.intensity = battle ? 0.36 : profile === 'interior' ? 0.3 : 0.28;
    this.hisuiMotes.visible = profile !== 'interior';
    this.hisuiMotesMat.color.set(profile === 'cave' ? 0x9be6ff : profile === 'snow' ? 0xeaf8ff : 0xfff2c2);
    this.hisuiMotesMat.opacity = profile === 'cave' ? 0.46 : profile === 'battle' ? 0.42 : 0.54;
    this.scene.environmentIntensity = battle ? 0.44 : profile === 'interior' ? 0.38 : profile === 'cave' ? 0.28 : 0.38;
    this.activeSunOffset.copy(this.sunOffset);
    if (this.bloomPass) {
      this.bloomPass.strength = profile === 'cave' ? 0.12 : battle ? 0.095 : 0.075;
    }
    if (this.gradePass?.uniforms) {
      this.gradePass.uniforms.warmCool.value = profile === 'snow' || profile === 'cave' ? 0.36 : 0.68;
      this.gradePass.uniforms.vibrance.value = profile === 'cave' ? 0.10 : 0.15;
      this.gradePass.uniforms.paperStrength.value = profile === 'interior' ? 0.018 : 0.036;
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
      if (this.travelSky) {
        this.activeSunOffset.set(.85, Math.max(.34, s.sunOffset.y / 19), -.48).setLength(24);
        this.sun.intensity *= 1.48;
        this.scene.environmentIntensity = .24;
      }
      const effCloud = snow ? Math.max(0.24, s.cloudOpacity) : s.cloudOpacity;
      this.clouds.visible = effCloud > 0.02;
      this.cloudMaterial.opacity = effCloud;
      this.horizonPanorama.visible = effCloud > 0.02;
      this.horizonMat.opacity = Math.min(0.92, effCloud * 0.98);
      this.horizonMat.color.copy(this.horizonTintScratch.copy(skyBottom).lerp(this.whiteColor, 0.60));
      this.renderer.toneMappingExposure = s.exposure;
      if (this.bloomPass) this.bloomPass.strength = 0.075 + s.bloomBoost;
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

  /** Temporary battle-weather grading. */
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

  /** Dynamically tune only the 3D render-buffer density. */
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
    this.lastRect.width = 0;
    this.lastRect.height = 0;
    this.syncRect();
    return true;
  }

  getQualityScale(): number { return this.qualityScale; }

  /** Fully discard a lost/failed renderer so Engine3D can recreate the 3D stage in-place. */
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
      this.washiTex.dispose();
      this.hisuiMotes.geometry.dispose();
      this.hisuiMotesMat.map?.dispose();
      this.hisuiMotesMat.dispose();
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

  requestMeshPreparation(): void { this.nextMeshPreparationAt = 0; }

  isHealthy(): boolean {
    if (this.contextLost) return false;
    try { return !this.renderer.getContext().isContextLost(); }
    catch { return false; }
  }

  /** Replace the world root with a fresh empty group (disposing the old content). */
  resetWorld(): THREE.Group {
    this.scene.remove(this.worldRoot);
    disposeDeep(this.worldRoot);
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

  travelSky = false;
  render(): boolean {
    if (this.travelSky) {
      this.sky.visible = this.horizonPanorama.visible = this.clouds.visible = this.starfield.visible = this.hisuiMotes.visible = false;
    }
    if (!this.isHealthy()) return false;
    const p = this.camera.position, q = this.camera.quaternion;
    if (!(Number.isFinite(p.x) && Number.isFinite(p.y) && Number.isFinite(p.z)
      && Number.isFinite(q.x) && Number.isFinite(q.y) && Number.isFinite(q.z) && Number.isFinite(q.w)
      && Number.isFinite(this.camera.aspect) && Number.isFinite(this.camera.near) && Number.isFinite(this.camera.far))
      || this.camera.aspect <= 0 || this.camera.near <= 0 || this.camera.far <= this.camera.near) {
      return false;
    }
    if (++this.rectTimer >= 180) { this.rectTimer = 0; this.syncRect(); }
    const now = performance.now();
    this.sky.position.copy(this.camera.position);
    this.horizonPanorama.position.set(this.camera.position.x, this.camera.position.y + 6.2, this.camera.position.z);
    this.horizonPanorama.rotation.y = now * 0.000012;
    this.clouds.position.copy(this.camera.position);
    this.starfield.position.copy(this.camera.position);
    if (this.hisuiMotes.visible) {
      this.hisuiMotes.position.set(
        Math.floor(this.camera.position.x * 0.1) * 10,
        Math.max(0, this.camera.position.y - 3.5) + Math.sin(now * 0.0011) * 0.22,
        Math.floor(this.camera.position.z * 0.1) * 10,
      );
      this.hisuiMotes.rotation.y = now * 0.000045;
    }
    if (this.clouds.visible) {
      for (let i = 0; i < this.clouds.children.length; i++) {
        const base = this.cloudBaseX[i] ?? 0;
        this.clouds.children[i].position.x = base + Math.sin(now * 0.00014 + i * 1.3) * 2.4;
      }
    }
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
      || this.lightFocus.distanceToSquared(this.lastShadowFocus) > 0.025
      || this.activeSunOffset.distanceToSquared(this.lastShadowSun) > 0.002;
    const shadowIntervalMs = (focusMoved || freshlyPrepared > 0 || this.currentEnv === 'battle')
      ? (1000 / this.performance.shadowFps)
      : 750;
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
    // Ukiyo-e golden-parchment sunlit rim + soft indigo-tinted cloud belly
    const glow = ctx.createRadialGradient(128, 74, 8, 128, 76, 106);
    glow.addColorStop(0, 'rgba(255,250,236,0.98)');
    glow.addColorStop(0.58, 'rgba(232,236,245,0.88)');
    glow.addColorStop(1, 'rgba(218,226,240,0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.ellipse(128, 76, 108, 35, 0, 0, Math.PI * 2);
    ctx.fill();
    for (const [x, y, rx, ry] of [[68, 70, 36, 27], [108, 50, 48, 37], [152, 46, 42, 33], [190, 68, 38, 27]] as const) {
      const p = ctx.createRadialGradient(x, y - 7, 2, x, y + 2, rx);
      p.addColorStop(0, 'rgba(255,251,238,0.99)');
      p.addColorStop(0.68, 'rgba(242,243,247,0.86)');
      p.addColorStop(1, 'rgba(225,232,244,0)');
      ctx.fillStyle = p;
      ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); ctx.fill();
    }
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.minFilter = THREE.LinearFilter;
    return tex;
  }

  private makeSpiritMoteTexture(): THREE.CanvasTexture {
    const c = document.createElement('canvas');
    c.width = c.height = 32;
    const ctx = c.getContext('2d')!;
    const g = ctx.createRadialGradient(16, 16, 1, 16, 16, 15);
    g.addColorStop(0, 'rgba(255,252,235,1)');
    g.addColorStop(0.45, 'rgba(245,232,176,0.65)');
    g.addColorStop(1, 'rgba(210,235,220,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 32, 32);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  /** Outdoor Hisui cobalt sky + warm parchment sun + sage-pine ground bounce for PMREM reflections. */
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
          vec3 skyZenith = vec3(0.15, 0.46, 0.88);
          vec3 skyHorizon = vec3(0.96, 0.94, 0.87);
          vec3 groundBounce = vec3(0.36, 0.45, 0.31);
          vec3 col = d.y >= 0.0
            ? mix(skyHorizon, skyZenith, pow(clamp(d.y, 0.0, 1.0), 0.58))
            : mix(skyHorizon * 0.84, groundBounce, pow(clamp(-d.y, 0.0, 1.0), 0.45));
          float horizonGlow = exp(-abs(d.y) * 8.5);
          col += vec3(0.24, 0.18, 0.09) * horizonGlow;
          vec3 sunDir = normalize(vec3(-0.46, 0.62, -0.63));
          float sunDot = max(dot(d, sunDir), 0.0);
          col += vec3(0.88, 0.74, 0.46) * pow(sunDot, 16.0) + vec3(6.8, 6.1, 4.5) * pow(sunDot, 180.0);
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

  /**
   * Legends: Arceus Hisui Washi-Watercolor Cel Grading + CAS Micro-Sharpening:
   * - Crisp CAS detail recovery
   * - Gentle painterly watercolor posterization & brush-pigment richness
   * - Cool sumi-indigo shadows vs. warm parchment-gold sunlight split-toning
   * - Subtle tactile Hanji/Washi paper fiber overlay (`arceus_washi_grain.png`)
   */
  private static makeFilmicPolishShader(effW: number, effH: number, washiTex: THREE.Texture) {
    return {
      name: 'HisuiWashiWatercolorPolishShader',
      uniforms: {
        tDiffuse: { value: null as THREE.Texture | null },
        washiMap: { value: washiTex },
        texelSize: { value: new THREE.Vector2(1 / Math.max(1, effW), 1 / Math.max(1, effH)) },
        sharpness: { value: 0.30 },
        vibrance: { value: 0.15 },
        warmCool: { value: 0.68 },
        paperStrength: { value: 0.036 },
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
        uniform sampler2D washiMap;
        uniform vec2 texelSize;
        uniform float sharpness;
        uniform float vibrance;
        uniform float warmCool;
        uniform float paperStrength;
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
          // Blend flat regions lightly toward watercolor wash while keeping edges crisp
          vec3 washBase = mix(c, blur, 0.16 * localContrast);
          vec3 sharpened = clamp(washBase + (c - blur) * (sharpness * (0.42 + 0.58 * (1.0 - localContrast))), minNbr, maxNbr);

          float lum = luma(sharpened);
          float maxCh = max(sharpened.r, max(sharpened.g, sharpened.b));
          float minCh = min(sharpened.r, min(sharpened.g, sharpened.b));
          float sat = maxCh - minCh;
          vec3 col = mix(vec3(lum), sharpened, 1.0 + vibrance * (1.0 - sat));

          // Hisui cool sumi-indigo shadows vs. warm parchment-gold sunlight
          vec3 shadowTint = vec3(0.952, 0.980, 1.042);
          vec3 highlightTint = vec3(1.030, 1.012, 0.964);
          vec3 splitGraded = col * mix(shadowTint, highlightTint, smoothstep(0.16, 0.82, lum));
          col = mix(col, splitGraded, warmCool);

          // Tactile Hanji / Washi mulberry paper fiber & watercolor wash modulation
          vec2 paperUv = vUv * vec2(1.0 / (texelSize.x * 256.0), 1.0 / (texelSize.y * 256.0));
          vec3 washi = texture2D(washiMap, paperUv).rgb;
          float paperGrain = (washi.r - 0.94) * 1.45 + (washi.g - 0.92) * 0.75;
          col *= 1.0 + paperGrain * paperStrength * (0.45 + 0.55 * smoothstep(0.12, 0.75, lum));

          // Soft parchment-scroll corner vignette
          vec2 centered = vUv - 0.5;
          float vig = 1.0 - dot(centered, centered) * 0.11;
          col *= clamp(vig, 0.92, 1.0);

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
