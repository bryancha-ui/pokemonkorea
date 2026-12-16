import Phaser from 'phaser';
import { t, tr, getLang } from '../systems/i18n';
import { REGION_NODES, RegionNode, nodeForScene, visitedNodeIds, FLY_MOVE } from '../data/RegionMap';
import { PartySystem } from '../systems/PartySystem';
import { canEnterPyeongseong, isNorthStoryUnlocked } from '../data/Mapae';
import { stopBgm } from '../systems/Music';

// ── Region map (Town Map / World Map) ──────────────────────────────────────────
// Two-phase Korean Peninsula World Map:
//   • Phase 1 (before 1st Champion Hwangeum clear): displays ONLY the South Korean
//     Onnuri region (`region_map_south.png`) with South-only zoomed coordinates.
//   • Phase 2 (after 1st Champion Hwangeum clear): reveals the full Korean Peninsula
//     map (`region_map.png`) including the Northern 어사대 circuit, Baekdusan/Cheonji,
//     and Northern League at their real-world geographic locations.

const W = 1280, H = 720;
const PANEL_X = 150, PANEL_Y = 118, PANEL_W = 980, PANEL_H = 552;

function nodeLabel(n: RegionNode): string {
  const lang = getLang();
  if (lang === 'ko') return n.kr;
  if (lang === 'ja') return n.ja ?? tr(n.name);
  return n.name;
}

export class RegionMapScene extends Phaser.Scene {
  private parentKey = 'MenuScene';
  private underScene?: string;
  private confirmOverlay?: Phaser.GameObjects.Container;

  private flyable: RegionNode[] = [];
  private flySel = 0;
  private canFly = false;
  private northUnlocked = false;
  private visited = new Set<string>();
  private selectorRing?: Phaser.GameObjects.Arc;
  private pendingNode?: RegionNode;
  private flying = false;
  private keys!: Record<'esc' | 'm' | 'left' | 'right' | 'up' | 'down' | 'enter' | 'space', Phaser.Input.Keyboard.Key>;

  // On-screen rect of the fitted region-map image (nodes are plotted within it).
  private mx = PANEL_X; private my = PANEL_Y; private mw = PANEL_W; private mh = PANEL_H;

  constructor() { super('RegionMapScene'); }

  init(data: { parentKey?: string }) { this.parentKey = data.parentKey ?? 'MenuScene'; }

  preload() {
    if (!this.textures.exists('regionMapSouthImg')) this.load.image('regionMapSouthImg', 'assets/region_map_south.png');
    if (!this.textures.exists('regionMapImg')) this.load.image('regionMapImg', 'assets/region_map.png');
  }

  private nodeNx(n: RegionNode): number {
    return (!this.northUnlocked && n.southNx !== undefined) ? n.southNx : n.nx;
  }

  private nodeNy(n: RegionNode): number {
    return (!this.northUnlocked && n.southNy !== undefined) ? n.southNy : n.ny;
  }

  private px(n: RegionNode) { return this.mx + this.nodeNx(n) * this.mw; }
  private py(n: RegionNode) { return this.my + this.nodeNy(n) * this.mh; }

  /** Draw the phase-appropriate map image fitted (contain) into the panel. */
  private drawMapImage() {
    const preferredKey = this.northUnlocked ? 'regionMapImg' : 'regionMapSouthImg';
    const texKey = this.textures.exists(preferredKey) ? preferredKey : 'regionMapImg';
    if (!this.textures.exists(texKey)) return;
    const src = this.textures.get(texKey).getSourceImage();
    const iw = (src.width as number) || 1420, ih = (src.height as number) || 800;
    const scale = Math.min(PANEL_W / iw, PANEL_H / ih);
    this.mw = iw * scale; this.mh = ih * scale;
    this.mx = PANEL_X + (PANEL_W - this.mw) / 2;
    this.my = PANEL_Y + (PANEL_H - this.mh) / 2;
    this.add.image(this.mx, this.my, texKey).setOrigin(0, 0).setDisplaySize(this.mw, this.mh).setDepth(0);
  }

  create() {
    this.flying = false;
    this.confirmOverlay = undefined;
    this.pendingNode = undefined;
    this.scene.bringToTop();
    this.cameras.main.fadeIn(150);

    const currentScene = (this.registry.get('lastScene') as string) ?? 'WorldMapScene';
    const currentNode  = nodeForScene(currentScene);

    this.underScene = currentScene;
    if (this.underScene && this.underScene !== this.parentKey && this.scene.isActive(this.underScene)) {
      this.scene.pause(this.underScene);
    }

    this.visited = visitedNodeIds(this.registry);
    if (currentNode) this.visited.add(currentNode.id);

    // Phase 1 shows ONLY South Korea; Phase 2 unlocks right upon 1st Champion Hwangeum clear.
    this.northUnlocked = isNorthStoryUnlocked(this.registry, currentScene);
    const pyeongseongOpen = canEnterPyeongseong(this.registry);
    if (pyeongseongOpen) {
      this.visited.add('pyeongyang');
    }

    const inBattle = this.game.scene.getScenes(false).some(s =>
      (s.scene.isActive() || s.scene.isPaused()) && s.scene.key.endsWith('BattleScene'),
    );
    this.canFly = !inBattle && !!this.registry.get('hasFlyHM') && PartySystem.anyKnows(this.registry, FLY_MOVE);
    this.flyable = this.canFly
      ? REGION_NODES.filter(n => n.fly
        && this.visited.has(n.id)
        && n.id !== currentNode?.id
        && (n.region !== 'north' || this.northUnlocked)
        && (n.id !== 'pyeongyang' || pyeongseongOpen))
      : [];

    // ── Backdrop + panel ──────────────────────────────────────────────────────
    this.add.rectangle(W / 2, H / 2, W, H, 0x05060f, 0.92);
    this.add.rectangle(W / 2, H / 2, PANEL_W + 40, PANEL_H + 96, 0x0a1830, 0.98)
      .setStrokeStyle(3, 0x3a6ea5);

    this.drawMapImage();
    this.drawNodes(currentNode);

    // ── Header ────────────────────────────────────────────────────────────────
    const headerTitle = this.northUnlocked
      ? t('🗺️  KOREAN PENINSULA WORLD MAP', '🗺️  한반도 전체 월드맵', '🗺️  韓半島ワールドマップ')
      : t('🗺️  ONNURI REGION MAP', '🗺️  온누리 지방 지도', '🗺️  オンヌリ地方マップ');
    this.add.text(W / 2, 46, headerTitle, {
      fontSize: '24px', color: '#ffe44e', fontStyle: 'bold', stroke: '#221133', strokeThickness: 4,
    }).setOrigin(0.5);

    if (currentNode) {
      const here = nodeLabel(currentNode);
      this.add.text(W / 2, 82, t(`📍 You are here — ${here}`, `📍 현재 위치 — ${here}`, `📍 現在地 — ${here}`), {
        fontSize: '15px', color: '#aef0ff',
      }).setOrigin(0.5);
    }

    // ── Footer / controls ──────────────────────────────────────────────────────
    this.drawFooter();

    // ── Input ──────────────────────────────────────────────────────────────────
    const K = Phaser.Input.Keyboard.KeyCodes;
    const kb = this.input.keyboard!;
    this.keys = {
      esc: kb.addKey(K.ESC), m: kb.addKey(K.M),
      left: kb.addKey(K.LEFT), right: kb.addKey(K.RIGHT),
      up: kb.addKey(K.UP), down: kb.addKey(K.DOWN),
      enter: kb.addKey(K.ENTER), space: kb.addKey(K.SPACE),
    };
    if (this.canFly && this.flyable.length > 0) this.createSelector();

    this.input.on('pointerdown', this.handleMapTap, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.input.off('pointerdown', this.handleMapTap, this);
    });
  }

  update() {
    const J = Phaser.Input.Keyboard.JustDown;
    const k = this.keys;

    if (this.confirmOverlay) {
      if (J(k.enter) || J(k.space)) this.doFly(this.pendingNode!);
      else if (J(k.esc)) this.dismissConfirm();
      return;
    }

    if (J(k.esc) || J(k.m)) { this.close(); return; }

    if (this.canFly && this.flyable.length > 0) {
      if (J(k.left)  || J(k.up))   this.cycleSelector(-1);
      if (J(k.right) || J(k.down)) this.cycleSelector(1);
      if (J(k.enter) || J(k.space)) this.askFly(this.flyable[this.flySel]);
    }
  }

  // ── Drawing ────────────────────────────────────────────────────────────────
  private drawNodes(current?: RegionNode) {
    for (const n of REGION_NODES) {
      if (n.region === 'north' && !this.northUnlocked) continue;
      const x = this.px(n), y = this.py(n);
      const isCity    = n.kind === 'city';
      const isCurrent = !!current && n.id === current.id;
      const visited   = this.visited.has(n.id) || isCurrent;
      const flyTarget = this.flyable.includes(n);
      const r = isCity ? (this.northUnlocked ? 7 : 8) : (this.northUnlocked ? 3.5 : 4.5);

      const fill = !visited ? 0x556070 : isCity ? 0xff5544 : 0xffffff;
      const dot = this.add.circle(x, y, r, fill).setStrokeStyle(2, 0x1b222c).setDepth(3);
      if (!visited) dot.setAlpha(0.6);

      if (isCurrent) {
        const pulse = this.add.circle(x, y, r + 4, 0x00ff88, 0).setStrokeStyle(3, 0x66ffcc, 1).setDepth(4);
        this.tweens.add({
          targets: pulse, scale: { from: 1, to: 1.85 }, alpha: { from: 1, to: 0 },
          duration: 1100, repeat: -1,
        });
      }

      if (isCity) {
        const nameColor = flyTarget ? '#ffe44e' : visited ? '#ffffff' : '#9aa8b8';
        const label = nodeLabel(n);
        const dir = n.labelDir ?? 'top';
        let lx = x, ly = y - r - 3, ox = 0.5, oy = 1;
        if (dir === 'bottom') { ly = y + r + 3; ox = 0.5; oy = 0; }
        else if (dir === 'left') { lx = x - r - 5; ly = y; ox = 1; oy = 0.5; }
        else if (dir === 'right') { lx = x + r + 5; ly = y; ox = 0; oy = 0.5; }

        this.add.text(lx, ly, label, {
          fontSize: this.northUnlocked ? '10px' : '11px',
          color: nameColor,
          fontStyle: 'bold',
          stroke: '#000000',
          strokeThickness: 3,
        }).setOrigin(ox, oy).setAlpha(visited ? 1 : 0.78).setDepth(5);

        if (flyTarget) {
          dot.setInteractive({ useHandCursor: true })
            .on('pointerover', () => { const idx = this.flyable.indexOf(n); if (idx >= 0) this.setSelector(idx); })
            .on('pointerdown', () => this.askFly(n));
        }
      }
    }
  }

  private drawFooter() {
    let hint: string;
    if (this.canFly && this.flyable.length > 0) {
      hint = '✈  ARROWS: choose city   ·   ENTER/SPACE or click: Fly   ·   ESC/M: close';
    } else if (this.canFly) {
      hint = 'Visit more cities to unlock them as Fly destinations.   ·   ESC/M: close';
    } else if (this.registry.get('hasFlyHM')) {
      hint = `Teach ${FLY_MOVE} to a Pokémon to fly between cities.   ·   ESC/M: close`;
    } else {
      hint = 'Beat the Pokémon League to earn HM Fly and travel the region instantly.   ·   ESC/M: close';
    }
    this.add.rectangle(W / 2, H - 30, PANEL_W + 40, 40, 0x000000, 0.55);
    this.add.text(W / 2, H - 30, tr(hint), { fontSize: '13px', color: '#cfe0ff' }).setOrigin(0.5);
  }

  // ── Fly selector ─────────────────────────────────────────────────────────────
  private createSelector() {
    this.selectorRing = this.add.circle(0, 0, 14, 0x000000, 0).setStrokeStyle(3, 0xffe44e, 1).setDepth(6);
    this.tweens.add({ targets: this.selectorRing, scale: { from: 1, to: 1.25 }, duration: 500, yoyo: true, repeat: -1 });
    this.setSelector(0);
  }

  private setSelector(idx: number) {
    this.flySel = (idx + this.flyable.length) % this.flyable.length;
    const n = this.flyable[this.flySel];
    this.selectorRing?.setPosition(this.px(n), this.py(n));
  }

  private cycleSelector(dir: number) {
    if (this.confirmOverlay) return;
    this.setSelector(this.flySel + dir);
  }

  private handleMapTap(pointer: Phaser.Input.Pointer) {
    if (this.confirmOverlay || this.flying || !this.canFly || this.flyable.length === 0) return;
    if (pointer.x < this.mx - 44 || pointer.x > this.mx + this.mw + 44
      || pointer.y < this.my - 44 || pointer.y > this.my + this.mh + 44) return;
    let nearest: RegionNode | undefined;
    let nearestDist = Infinity;
    for (const node of this.flyable) {
      const dist = Math.hypot(pointer.x - this.px(node), pointer.y - this.py(node));
      if (dist < nearestDist) { nearest = node; nearestDist = dist; }
    }
    if (nearest && nearestDist <= 96) this.askFly(nearest);
  }

  // ── Confirm + warp ──────────────────────────────────────────────────────────
  private askFly(node: RegionNode) {
    if (this.confirmOverlay) return;
    this.pendingNode = node;
    const idx = this.flyable.indexOf(node);
    if (idx >= 0) this.setSelector(idx);

    const c = this.add.container(0, 0).setDepth(100);
    c.add(this.add.rectangle(W / 2, H / 2, W, H, 0x000000, 0.55));
    c.add(this.add.rectangle(W / 2, H / 2, 540, 280, 0x0d1830, 0.99).setStrokeStyle(2, 0x5599dd));
    c.add(this.add.text(W / 2, H / 2 - 75, tr('✈  FLY'), { fontSize: '18px', color: '#ffe44e', fontStyle: 'bold' }).setOrigin(0.5));
    const flyTo = nodeLabel(node);
    c.add(this.add.text(W / 2, H / 2 - 34, t(`Fly to ${flyTo}?`, `${flyTo}(으)로 날아갈까요?`, `${flyTo}へ そらをとびますか？`), {
      fontSize: '15px', color: '#ffffff', align: 'center', lineSpacing: 6,
    }).setOrigin(0.5));

    const actionButton = (x: number, label: string, color: number, textColor: string, action: () => void) => {
      const hit = this.add.rectangle(x, H / 2 + 74, 250, 120, color)
        .setStrokeStyle(2, 0x8fb6df).setInteractive({ useHandCursor: true })
        .on('pointerdown', (
          _pointer: Phaser.Input.Pointer,
          _localX: number,
          _localY: number,
          event: Phaser.Types.Input.EventData,
        ) => {
          event.stopPropagation();
          action();
        });
      const text = this.add.text(x, H / 2 + 74, tr(label), {
        fontSize: '15px', color: textColor, fontStyle: 'bold',
      }).setOrigin(0.5);
      c.add([hit, text]);
    };
    actionButton(W / 2 - 135, 'FLY', 0xffe44e, '#0d1830', () => this.doFly(node));
    actionButton(W / 2 + 135, 'CANCEL', 0x33445a, '#ffffff', () => this.dismissConfirm());
    this.confirmOverlay = c;
  }

  private dismissConfirm() {
    this.confirmOverlay?.destroy(true);
    this.confirmOverlay = undefined;
    this.pendingNode = undefined;
  }

  private doFly(node: RegionNode) {
    if (this.flying) return;
    if (node.id === 'pyeongyang' && !canEnterPyeongseong(this.registry)) {
      this.dismissConfirm();
      return;
    }
    this.flying = true;
    if (node.returnKey) {
      this.registry.remove(`${node.returnKey}ReturnX`);
      this.registry.remove(`${node.returnKey}ReturnY`);
    }
    this.cameras.main.fadeOut(400, 0, 0, 0, () => {
      this.scene.stop(this.parentKey);
      if (this.underScene && this.underScene !== node.scene) this.scene.stop(this.underScene);
      for (const s of this.game.scene.getScenes(true)) {
        const k = s.scene.key;
        if (k !== 'RegionMapScene' && k !== node.scene) this.scene.stop(k);
      }
      stopBgm(this);
      this.game.sound.stopAll();
      this.scene.start(node.scene);
    });
  }

  // ── Close ─────────────────────────────────────────────────────────────────
  private close() {
    this.cameras.main.fadeOut(150, 0, 0, 0, () => {
      if (this.underScene && this.underScene !== this.parentKey) this.scene.resume(this.underScene);
      this.scene.stop();
      this.scene.resume(this.parentKey);
    });
  }
}
