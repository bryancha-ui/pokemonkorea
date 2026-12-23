import Phaser from 'phaser';
import { WIDTH, LENGTH, ground, walkable, clamp, paths, stops, stopFor, nearest, type Stop } from '../data/TravelWorld';
import { visitedNodeIds, markVisited } from '../data/RegionMap';
import { isSafeResumeScene } from '../data/ResumeScenes';
import { isNorthStoryUnlocked, canEnterPyeongseong } from '../data/Mapae';
import {
  drawTrainerBody,
  playerDesign,
  rivalDesign,
  playerTrainerName,
  rivalTrainerName,
} from '../data/CharacterSprite';
import { hasBike, isBikeRiding, setBikeRiding } from '../data/Bike';
import { t } from '../systems/i18n';
import { AVATAR_URL, playerAvatarKey, rivalAvatarKey } from '../data/PlayerAvatar';
import { OUTDOOR_ENCOUNTERS } from '../data/CustomPokemon';
import { PartySystem } from '../systems/PartySystem';
import { maybeLaunchEvolution } from '../systems/EvolutionSystem';
import { SaveManager } from '../utils/SaveManager';
import { mobileSafeInsets, isTouchDevice, deckSetImmersiveView } from '../systems/TouchControls';
import { fontScaleForScene } from '../systems/UiScale';

type Arrival = { from: string; homeX?: number; homeY?: number };
type Trip = Arrival & { x: number; z: number; yaw: number; pitch: number; hour: number; pin?: string };
const hours = [17.75, 22, 7.5, 13];
const label = (n: Stop) => t(n.name, n.kr, n.ja);
const PX = 32;

export class OpenWorldScene extends Phaser.Scene {
  playerG!: Phaser.GameObjects.Graphics;
  px = 0;
  py = 0;
  yaw = 0;
  pitch = 0.19;
  hour = hours[0];
  zoom = 1;
  private rival!: Phaser.GameObjects.Graphics;
  private heading = 0;
  private trail: { x: number; z: number }[] = [];
  private photo = false;
  private readonly touch = isTouchDevice() || new URLSearchParams(location.search).has('touch');
  private tapped = -1000;
  get framePartner() {
    return this.photo && this.rival.visible ? this.rival : undefined;
  }
  private keys!: Record<string, Phaser.Input.Keyboard.Key>;
  private trip!: Trip;
  private leaving = false;
  private bigMap = false;
  private pin?: Stop;
  private mapNames: (Phaser.GameObjects.Text | Phaser.GameObjects.Image)[] = [];
  private chart!: Phaser.GameObjects.Graphics;
  private action!: Phaser.GameObjects.Text;
  private location!: Phaser.GameObjects.Text;
  private clock!: Phaser.GameObjects.Text;
  private guide!: Phaser.GameObjects.Text;
  private started = 0;
  private seen = new Set<string>();
  private wildlife: {
    x: number;
    z: number;
    homeX: number;
    homeZ: number;
    id: string;
    level: number;
    catchRate: number;
    object: Phaser.GameObjects.Image;
  }[] = [];
  private drag?: { id: number; x: number; y: number };
  constructor() {
    super('OpenWorldScene');
  }

  preload() {
    for (const [key, url] of Object.entries(AVATAR_URL)) if (!this.textures.exists(key)) this.load.image(key, url);
  }
  create(data?: Arrival) {
    this.tapped = -1000;
    this.leaving = false;
    this.drag = undefined;
    this.bigMap = false;
    const old: Trip | undefined = this.registry.get('openTrip');
    const from = old?.from ?? data?.from;
    const origin = isSafeResumeScene(from) && from !== 'OpenWorldScene' ? from : 'WorldMapScene';
    const n = stopFor(origin);
    this.trip = {
      ...data,
      from: origin,
      x: n.x,
      z: n.id === 'waterfall' ? 205 : n.z,
      yaw: 0,
      pitch: 0.125,
      hour: hours[0],
    };
    if (
      old &&
      old.from === origin &&
      Number.isFinite(old.x + old.z + old.yaw + old.pitch + old.hour) &&
      walkable(old.x, old.z)
    )
      this.trip = old;
    if (data?.from) markVisited(this.registry, origin);
    this.seen = visitedNodeIds(this.registry);
    this.pin = stops.find((p) => p.id === this.trip.pin);
    const { x, z, yaw, pitch, hour } = this.trip;
    this.px = x * PX;
    this.py = z * PX;
    this.yaw = yaw;
    this.pitch = clamp(pitch, 0.08, 1.22);
    this.hour = hour;
    this.registry.remove('returnX');
    this.registry.remove('returnY');
    this.playerG = this.add.graphics().setDepth(8);
    drawTrainerBody(this.playerG, 1, 0, playerDesign(this.registry));
    this.playerG
      .setData('characterFootY3D', 0)
      .setData('characterLookAt3D', { x: this.px + PX * Math.sin(yaw), y: this.py - PX * Math.cos(yaw) });
    this.rival = this.add.graphics().setDepth(7);
    drawTrainerBody(this.rival, 1, 0, rivalDesign(this.registry));
    this.rival.setData('characterFootY3D', 0);
    this.rival.setPosition(this.px, this.py);
    this.heading = yaw;
    this.trail = [];
    this.photo = false;
    this.zoom = 1;
    this.pose();
    this.follow(0, true);
    this.cameras.main.setBounds(0, 0, WIDTH * PX, LENGTH * PX).startFollow(this.playerG);
    this.keys = this.input.keyboard!.addKeys(
      'W,A,S,D,UP,DOWN,LEFT,RIGHT,Q,E,SHIFT,SPACE,ENTER,C,V,O,ESC,T,M,P,R',
    ) as Record<string, Phaser.Input.Keyboard.Key>;
    this.input.keyboard!.resetKeys();
    const k = this.keys;
    const back = () => {
      if (this.bigMap) this.bigMap = false;
      else this.leave();
    };
    k.P.on('down', () => this.togglePhoto());
    k.R.on('down', () => this.registry.set('soloTravel', !this.registry.get('soloTravel')));
    this.input.on(
      'wheel',
      (_p: unknown, _o: unknown, _dx: number, dy: number) => (this.zoom = clamp(this.zoom + dy * 0.001, 0.62, 1.55)),
    );
    k.ESC.on('down', () => (this.photo ? this.togglePhoto() : back()));
    k.O.on('down', back);
    k.M.on('down', () => {
      if (!this.photo) this.bigMap = !this.bigMap;
    });
    k.T.on('down', () => this.nextHour());
    k.V.on('down', () => (this.pitch = this.pitch < 0.5 ? 1.05 : 0.19));
    k.C.on('down', () => {
      if (!this.bigMap && hasBike(this.registry)) setBikeRiding(this.registry, !isBikeRiding(this.registry));
    });
    k.SPACE.on('down', () => this.interact());
    k.ENTER.on('down', () => this.interact());
    this.input.on('pointerdown', (p: Phaser.Input.Pointer, items: Phaser.GameObjects.GameObject[]) => {
      if (items.length) return;
      if (this.photo && p.downTime - this.tapped < 340) this.togglePhoto();
      this.tapped = p.downTime;
      if (this.bigMap) {
        this.selectPin(p.x, p.y);
        return;
      }
      this.drag = { id: p.id, x: p.x, y: p.y };
    });
    this.input.on('pointermove', (p: Phaser.Input.Pointer) => {
      const d = this.drag;
      if (!d || d.id !== p.id || !p.isDown || this.bigMap) return;
      this.yaw -= (p.x - d.x) * 0.006;
      this.pitch = clamp(this.pitch + (p.y - d.y) * 0.004, 0.08, 1.22);
      d.x = p.x;
      d.y = p.y;
    });
    this.input.on('pointerup', () => (this.drag = undefined));
    this.wildlife = [];
    const roster = OUTDOOR_ENCOUNTERS.filter((e) => e.isCustom);
    for (const [x, z] of [
      [68, 181],
      [72, 172],
      [162.72, 254],
      [116, 157],
      [112, 204],
      [148, 171],
      [68, 310],
      [83, 255],
      [77, 81],
      [125, 45],
      [150, 137],
      [135, 180],
      [91, 163],
      [72.84, 215],
      [69, 149],
      [131, 268],
      [160, 211],
    ]) {
      if (!walkable(x, z)) continue;
      const entry = roster[this.wildlife.length % roster.length];
      const id = String(entry.id);
      const level = Math.min(entry.maxLevel, entry.minLevel + (this.wildlife.length % 4));
      const object = this.add
        .image(x * PX, z * PX, '__WHITE')
        .setOrigin(0.5, 0)
        .setDisplaySize(22, 22)
        .setData('creatureModel3DKey', id)
        .setData('creatureHeight3D', id === 'disguijar' ? 0.76 : id === 'gawlhawk' ? 0.8 : 0.64)
        .setData('characterElevation3D', ground(x, z));
      this.wildlife.push({ x, z, homeX: x, homeZ: z, id, level, catchRate: entry.catchRate, object });
    }
    this.started = this.time.now;
    this.buildHud();
    this.events.once('shutdown', () => {
      if (this.touch && this.photo) deckSetImmersiveView(false);
    });
    this.remember();
    this.time.delayedCall(350, () => maybeLaunchEvolution(this));
  }

  private togglePhoto() {
    this.photo = !this.photo;
    if (this.touch) deckSetImmersiveView(this.photo);
    this.bigMap = false;
    this.zoom = this.photo ? 0.84 : 1;
    for (const child of this.children.list) if (child instanceof Phaser.GameObjects.Text) child.setVisible(!this.photo);
    this.chart.clear();
    for (const n of this.mapNames) n.setVisible(false);
  }
  // Hold the rival alongside us on open ground. On narrow tracks use
  // previous, known walkable points until there is room to ride abreast.
  private follow(dt: number, snap = false) {
    const x = this.px / PX,
      z = this.py / PX,
      c = Math.cos(this.heading),
      s = Math.sin(this.heading);
    const last = this.trail[0];
    if (!last || Math.hypot(x - last.x, z - last.z) > 0.15) {
      this.trail.unshift({ x, z });
      this.trail.length = Math.min(this.trail.length, 26);
    }
    const side = 1.16,
      lead = 0.36;
    let tx = x + c * side + s * lead,
      tz = z + s * side - c * lead;
    if (!walkable(tx, tz)) {
      const fallback = this.trail.find((p) => Math.hypot(p.x - x, p.z - z) > 1.55);
      if (fallback) {
        tx = fallback.x;
        tz = fallback.z;
      } else {
        tx = x - c * side;
        tz = z - s * side;
      }
    }
    let a = this.rival.x / PX,
      b = this.rival.y / PX;
    const distance = Math.hypot(a - tx, b - tz);
    if (snap || distance > 4.8) {
      a = tx;
      b = tz;
    } else if (distance > 0.04) {
      const f = Math.min(1 - Math.exp(-dt * 12), (dt * 10) / distance);
      const ax = a + (tx - a) * f,
        bz = b + (tz - b) * f;
      if (walkable(ax, b)) a = ax;
      if (walkable(a, bz)) b = bz;
    }
    this.rival
      .setVisible(!this.registry.get('soloTravel') && walkable(a, b) && Math.hypot(a - x, b - z) > 0.42)
      .setPosition(a * PX, b * PX)
      .setData('characterElevation3D', this.footHeight(a, b))
      .setData('characterVehicle3D', isBikeRiding(this.registry) ? 'bike' : '')
      .setData('characterLookAt3D', { x: (a + s - 0.14 * c) * PX, y: (b - c - 0.14 * s) * PX });
  }
  private footHeight(x: number, z: number) {
    return (Math.abs(x - 70) < 3.3 && z >= 185 && z <= 209 ? 1.098 : ground(x, z)) + 0.008;
  }
  private pose() {
    this.playerG
      .setPosition(this.px, this.py)
      .setData('characterElevation3D', this.footHeight(this.px / PX, this.py / PX))
      .setData('characterVehicle3D', isBikeRiding(this.registry) ? 'bike' : '');
  }
  private remember() {
    this.trip = {
      ...this.trip,
      x: this.px / PX,
      z: this.py / PX,
      yaw: this.yaw,
      pitch: this.pitch,
      hour: this.hour,
      pin: this.pin?.id,
    };
    this.registry.set('openTrip', this.trip);
  }
  private leave(dest?: Stop) {
    if (this.leaving) return;
    this.leaving = true;
    const { from, homeX, homeY } = this.trip;
    this.registry.remove('openTrip');
    if (this.registry.get('previewTour')) {
      const route = new URL(window.location.href);
      route.searchParams.delete('tour');
      window.location.replace(route.href);
      return;
    }
    if (!dest || dest.scene === from) {
      if (this.scene.isSleeping(from)) {
        this.scene.wake(from);
        this.scene.get(from).input.keyboard?.resetKeys();
        if (typeof homeX === 'number' && typeof homeY === 'number') SaveManager.save(this.registry, homeX, homeY, from);
        this.scene.stop();
        return;
      }
      if (typeof homeX === 'number' && typeof homeY === 'number') {
        for (const prefix of [from, stopFor(from).returnKey]) {
          if (prefix) {
            this.registry.set(prefix + 'ReturnX', homeX);
            this.registry.set(prefix + 'ReturnY', homeY);
          }
        }
        if (from === 'WorldMapScene') {
          this.registry.set('returnX', homeX);
          this.registry.set('returnY', homeY);
        }
      }
      this.scene.start(from);
      return;
    }
    if (this.scene.isSleeping(from)) this.scene.stop(from);
    for (const prefix of [dest.scene, dest.returnKey]) {
      if (prefix) {
        this.registry.remove(prefix + 'ReturnX');
        this.registry.remove(prefix + 'ReturnY');
      }
    }
    this.scene.start(dest.scene);
  }
  private canEnter(n: Stop) {
    return (
      this.seen.has(n.id) &&
      (n.region !== 'north' || isNorthStoryUnlocked(this.registry, this.trip.from)) &&
      (n.id !== 'pyeongyang' || canEnterPyeongseong(this.registry))
    );
  }
  private nearby() {
    const x = this.px / PX,
      z = this.py / PX;
    const wild = this.wildlife.find((w) => Math.hypot(w.x - x, w.z - z) < 1.92);
    const { best, dist } = nearest(x, z);
    return { wild, best, dist };
  }
  private interact() {
    if (this.leaving || this.bigMap || this.photo) return;
    const { wild, best, dist } = this.nearby();
    if (wild && PartySystem.get(this.registry).length) {
      this.leaving = true;
      this.remember();
      this.registry.set({
        wildId: wild.id,
        wildLevel: wild.level,
        wildCustom: true,
        wildCatchRate: wild.catchRate,
        wildReturnScene: 'OpenWorldScene',
      });
      this.scene.start('WildBattleScene', { px: this.px, py: this.py });
    } else if (dist < 2.9 && this.canEnter(best)) this.leave(best);
  }

  private buildHud() {
    const { width: w, height: h } = this.scale;
    const safe = mobileSafeInsets(w, h),
      sx = 18 + safe.left,
      sy = 18 + safe.top;
    const mobile = this.touch || fontScaleForScene(this) > 1.08;
    const chip = (text: string, x: number, y: number, cb?: () => void) => {
      const obj = this.add
        .text(x, y, text, {
          fontFamily: 'system-ui, sans-serif',
          fontSize: mobile ? '11px' : '15px',
          fontStyle: 'bold',
          color: '#fff8e2',
          backgroundColor: '#10263ad9',
          padding: { x: 14, y: 9 },
        })
        .setScrollFactor(0)
        .setDepth(301)
        .setData('no3d', true);
      if (cb) obj.setInteractive({ useHandCursor: true }).on('pointerdown', cb);
      return obj;
    };
    this.mapNames = [];
    this.chart = this.add.graphics().setScrollFactor(0).setDepth(300).setData('no3d', true);
    this.location = chip('', sx, sy, () => (this.bigMap = !this.bigMap));
    this.clock = chip('17:45', sx, sy + this.location.height + 6, () => this.nextHour()).setColor('#ffd57e');
    if (this.touch) {
      const photo = chip(
        t('Photo', '촬영', '撮影'),
        this.clock.x + this.clock.width + 8,
        sy + this.location.height + 6,
        () => this.togglePhoto(),
      );
      chip(t('Rival', '동행', '同行'), photo.x + photo.width + 6, photo.y, () =>
        this.registry.set('soloTravel', !this.registry.get('soloTravel')),
      );
    } else {
      const back = chip(t('Return', '돌아가기', '戻る') + '  O', safe.right - 18, sy, () =>
        this.bigMap ? (this.bigMap = false) : this.leave(),
      ).setOrigin(1, 0);
      chip(t('Map', '지도', '地図') + '  M', back.x - back.width - 6, sy, () => (this.bigMap = !this.bigMap)).setOrigin(
        1,
        0,
      );
      chip(t('Photo', '촬영', '撮影') + '  P', back.x, sy + back.height + 6, () => this.togglePhoto()).setOrigin(1, 0);
    }
    const frame = this.mapFrame();
    for (const n of stops.filter(
      (n) => n.kind === 'city' && !['nampo', 'sunrise', 'wonsan', 'samjiyon', 'dolmoe'].includes(n.id),
    )) {
      const left = n.x < 95;
      const txt = this.add
        .text(frame.x + n.x * frame.scale + (left ? -10 : 10), frame.y + n.z * frame.scale, label(n), {
          fontFamily: 'system-ui,sans-serif',
          fontSize: mobile ? '8px' : '12px',
          color: '#fff7dc',
          stroke: '#07182a',
          strokeThickness: 3,
        })
        .setOrigin(left ? 1 : 0, 0.5)
        .setScrollFactor(0)
        .setDepth(302)
        .setData('no3d', true)
        .setVisible(false);
      this.mapNames.push(txt);
    }
    if (!mobile)
      for (const side of [-1, 1]) {
        const lead = side === -1;
        const x = w / 2 + side * 356;
        const avatar = this.add
          .image(x, h / 2 + 115, lead ? playerAvatarKey(this.registry) : rivalAvatarKey(this.registry))
          .setOrigin(0.5, 1)
          .setScrollFactor(0)
          .setDepth(302)
          .setData('no3d', true)
          .setVisible(false);
        avatar.setScale(298 / avatar.height);
        const who = chip(lead ? playerTrainerName(this.registry) : rivalTrainerName(this.registry), x, h / 2 + 125)
          .setOrigin(0.5, 0)
          .setVisible(false);
        this.mapNames.push(avatar, who);
      }
    this.action = chip('', w / 2, h * 0.89, () => this.interact())
      .setOrigin(0.5)
      .setColor('#ffe596');
    this.guide = chip('', w / 2, safe.bottom - 18).setOrigin(0.5, 1);
  }
  private nextHour() {
    this.hour = hours[(hours.indexOf(this.hour) + 1) % hours.length];
  }
  private mapFrame() {
    const { width: w, height: h } = this.scale;
    const scale = Math.min((h - 108) / LENGTH, (w - 60) / WIDTH);
    return { scale, x: (w - WIDTH * scale) / 2, y: (h - LENGTH * scale) / 2 };
  }
  private selectPin(mx: number, my: number) {
    const { scale, x, y } = this.mapFrame();
    const { best, dist } = nearest((mx - x) / scale, (my - y) / scale);
    if (dist * scale < 28) {
      if (this.registry.get('previewTour')) {
        this.px = best.x * PX;
        this.py = best.z * PX;
        this.yaw = this.heading = best.id === 'haean' ? 0.63 : 0;
        this.trail = [];
        this.follow(0, true);
        this.playerG.setData('characterLookAt3D', {
          x: this.px + 32 * Math.sin(this.heading),
          y: this.py - 32 * Math.cos(this.heading),
        });
      } else this.pin = this.pin === best ? undefined : best;
    }
    this.bigMap = false;
  }
  private drawChart() {
    const g = this.chart.clear(),
      { scale: s, x, y } = this.mapFrame();
    for (const n of this.mapNames) n.setVisible(this.bigMap);
    if (!this.bigMap) return;
    g.fillStyle(0x040a1d, 0.4).fillRect(0, 0, this.scale.width, this.scale.height);
    g.fillStyle(0x081828, 0.93).fillRoundedRect(x - 102, y - 20, WIDTH * s + 204, LENGTH * s + 40, 22);
    g.lineStyle(2, 0x75afab, 1);
    for (const path of paths) {
      g.beginPath();
      path.forEach((p, i) => (i ? g.lineTo(x + p.x * s, y + p.z * s) : g.moveTo(x + p.x * s, y + p.z * s)));
      g.strokePath();
    }
    for (const n of stops) {
      const r = n.kind === 'city' ? 6 : 4;
      g.fillStyle(n === this.pin ? 0xff9164 : this.canEnter(n) ? 0xffdb78 : 0xadc6cb).fillCircle(
        x + n.x * s,
        y + n.z * s,
        r,
      );
    }
    const a = x + (this.px / PX) * s,
      b = y + (this.py / PX) * s;
    g.fillStyle(0x2befe3).fillCircle(a, b, 5).lineStyle(2, 0xffffff).strokeCircle(a, b, 9);
    g.lineBetween(a, b, a + Math.sin(this.yaw) * 15, b - Math.cos(this.yaw) * 15);
  }
  private refresh() {
    const { best, dist, wild } = this.nearby(),
      mobile = this.touch || fontScaleForScene(this) > 1.08;
    let title = label(best);
    if (this.pin) {
      const x = this.pin.x - this.px / PX,
        z = this.pin.z - this.py / PX;
      const d = Math.hypot(x, z),
        a = Math.atan2(x, -z) - this.yaw;
      title =
        '↑↗→↘↓↙←↖'[((Math.round((a * 4) / Math.PI) % 8) + 8) % 8] + '  ' + label(this.pin) + '  ' + Math.ceil(d) + ' m';
      if (d < 1.7) this.pin = undefined;
    }
    this.location.setText(title);
    this.clock
      .setText(
        String(Math.floor(this.hour)).padStart(2, '0') +
          ':' +
          String(Math.round((this.hour % 1) * 60)).padStart(2, '0') +
          (mobile ? '' : '   T'),
      )
      .setY(this.location.y + this.location.height + 5);
    const fight = wild && PartySystem.get(this.registry).length;
    const msg = this.registry.get('previewTour')
      ? ''
      : fight
        ? t('Wild battle', '야생 배틀', '野生戦')
        : dist >= 2.9
          ? ''
          : this.canEnter(best)
            ? label(best) + '  ' + t('Enter', '입장', '入る')
            : t('Visit in story first', '스토리에서 먼저 방문하세요', '本編で先に訪問');
    this.action
      .setVisible(!!msg && !this.bigMap)
      .setText(msg + (!mobile && (fight || this.canEnter(best)) ? '   SPACE' : ''));
    this.guide
      .setVisible(this.bigMap || this.time.now - this.started < 7500)
      .setText(
        this.bigMap && this.registry.get('previewTour')
          ? t('Tap to travel · Preview', '지점을 눌러 이동 · 체험 모드', '地点を選んで移動 · 体験版')
          : this.bigMap
            ? t(
                'Tap a point to set a destination',
                '지점을 눌러 목적지 설정 · 금색은 입장 가능',
                '地点を選んで目的地を設定',
              )
            : mobile
              ? t(
                  'Drag to look · Tap twice to exit photo',
                  '드래그로 둘러보기 · 촬영 종료는 두 번 탭',
                  'ドラッグで見回す · 撮影終了はダブルタップ',
                )
              : t(
                  'WASD Move   Shift Run   Q/E Orbit   V View',
                  'WASD 이동   Shift 달리기   Q/E 회전   V 시점',
                  'WASD 移動   Shift ダッシュ   Q/E 回転   V 視点',
                ) +
                t('   R Rival', '   R 동행', '   R 同行') +
                (hasBike(this.registry) ? t('   C Bike', '   C 자전거', '   C 自転車') : ''),
      );
    this.drawChart();
  }
  update(_time: number, delta: number) {
    if (this.leaving) return;
    const dt = Math.min(delta / 1000, 0.085),
      k = this.keys;
    if (!this.bigMap) {
      this.yaw += (+k.E.isDown - +k.Q.isDown) * dt * 2.2;
      const u = +(k.D.isDown || k.RIGHT.isDown) - +(k.A.isDown || k.LEFT.isDown);
      const v = +(k.W.isDown || k.UP.isDown) - +(k.S.isDown || k.DOWN.isDown);
      if (u || v) {
        const step = dt * (isBikeRiding(this.registry) ? 8.6 : k.SHIFT.isDown ? 5.5 : 3);
        const n = Math.ceil(step / 0.13);
        const angle = this.yaw + Math.atan2(u, v);
        this.heading = angle;
        const dx = (Math.sin(angle) * step) / n,
          dz = (-Math.cos(angle) * step) / n;
        let x = this.px / PX,
          z = this.py / PX;
        for (let i = 0; i < n; i++) {
          if (walkable(x + dx, z)) x += dx;
          if (walkable(x, z + dz)) z += dz;
        }
        this.px = x * PX;
        this.py = z * PX;
        this.playerG.setData('characterLookAt3D', { x: this.px + dx * PX, y: this.py + dz * PX });
      }
      this.pose();
      this.follow(dt);
    }
    for (const w of this.wildlife) {
      const dx = w.x - this.px / PX,
        dz = w.z - this.py / PX,
        distance = Math.hypot(dx, dz);
      w.object.visible = distance < 30;
      if (!w.object.visible || this.bigMap) continue;
      const phase = _time * 0.00086 + w.homeX;
      let x = w.homeX + 0.42 * Math.sin(phase),
        z = w.homeZ + 0.32 * Math.cos(phase * 0.71);
      // Let nearby creatures step out of the bicycle's path.
      for (const actor of [this.playerG, this.rival]) {
        if (!actor.visible) continue;
        const u = w.x - actor.x / PX,
          v = w.z - actor.y / PX;
        if (Math.hypot(u, v) < 1.1) {
          x = actor.x / PX + (u < 0 ? -1 : 1) * 1.16;
          z = actor.y / PX + v;
        }
      }
      const k = 1 - Math.exp(-dt * (distance < 1.12 ? 10 : 3));
      const nx = w.x + (x - w.x) * k,
        nz = w.z + (z - w.z) * k;
      if (walkable(nx, nz)) {
        w.x = nx;
        w.z = nz;
      }
      w.object.setPosition(w.x * PX, w.z * PX).setData('characterElevation3D', ground(w.x, w.z));
    }
    if (!this.photo) this.refresh();
  }
}
