import Phaser from 'phaser';
import { tr, pokeNameEn } from '../systems/i18n';
import { SaveManager } from '../utils/SaveManager';
import { playBgm, stopBgm } from '../systems/Music';
import { t, getLang, setLang } from '../systems/i18n';
import { fontScaleForScene } from '../systems/UiScale';
import { standaloneTestMode } from '../systems/StandaloneTestMode';
import { LeaderboardProgress } from '../systems/LeaderboardProgress';
import { isSafeResumeScene } from '../data/ResumeScenes';
import { purgeLegacyRemovedSpecies } from '../systems/StoryMigrations';

const TITLE_BACKGROUNDS = {
  ko: { key: 'pokemon-string-opening-ko', url: 'assets/title/pokemon-string-opening-ko.png' },
  en: { key: 'pokemon-string-opening-en', url: 'assets/title/pokemon-string-opening-en.png' },
  // Japanese has dedicated key art with a clean sky. Its logo and menu are
  // composed independently, so no English title can show through underneath.
  ja: { key: 'pokemon-string-opening-ja-layout-v2', url: 'assets/title/pokemon-string-opening-ja.webp' },
} as const;
const JAPANESE_TITLE_LOGO = {
  key: 'pokemon-string-logo-ja', url: 'assets/title/pokemon-string-logo-ja.webp',
} as const;

export class TitleScene extends Phaser.Scene {
  private selected = 0;
  private menuItems: Phaser.GameObjects.Text[] = [];
  private menuPlates: Phaser.GameObjects.Rectangle[] = [];
  private cursors!: Phaser.Types.Input.Keyboard.CursorKeys;
  private confirmKey!: Phaser.Input.Keyboard.Key;
  private hasSave = false;
  private stars: Phaser.GameObjects.Arc[] = [];
  private floatObjs: Phaser.GameObjects.GameObject[] = [];
  private celestialRing?: Phaser.GameObjects.Graphics;
  private confirming = false;
  private confirmChoice = 0;   // 0 = No (keep save), 1 = Yes (start over)
  private confirmOverlay?: Phaser.GameObjects.Container;
  private confirmBtns: Phaser.GameObjects.Text[] = [];

  private get W() { return this.scale.width; }
  private get H() { return this.scale.height; }

  constructor() { super('TitleScene'); }

  preload() {
    if (standaloneTestMode()) return;
    const background = TITLE_BACKGROUNDS[getLang()];
    if (!this.textures.exists(background.key)) this.load.image(background.key, background.url);
    if (getLang() === 'ja' && !this.textures.exists(JAPANESE_TITLE_LOGO.key)) {
      this.load.image(JAPANESE_TITLE_LOGO.key, JAPANESE_TITLE_LOGO.url);
    }
  }

  create() {
    if (standaloneTestMode()) return;
    this.confirming = false;
    this.confirmChoice = 0;
    this.confirmOverlay = undefined;
    this.confirmBtns = [];
    this.stars = [];
    this.floatObjs = [];
    this.celestialRing = undefined;
    this.hasSave = SaveManager.exists();
    this.cameras.main.fadeIn(900);
    playBgm(this, 'title');
    this.events.once('shutdown', () => stopBgm(this));

    this.drawBackground();
    this.drawArceusCelestialOverlay();
    this.drawMenu();
    this.drawSaveInfo();
    this.drawRestoreOption();
    this.drawLangToggle();
    this.setupInput();
    this.refreshSelection();
  }

  /** Language selector styled in Hisui Survey Indigo & Brushed Celestial Gold. */
  private drawLangToggle() {
    const lang = getLang();
    const S = fontScaleForScene(this);
    const y = 24;
    const gap = Math.round(9 * S);
    let rightX = this.W - Math.round(14 * S);

    const placeRight = (txt: Phaser.GameObjects.Text) => {
      txt.setOrigin(1, 0.5).setPosition(rightX, y).setDepth(20);
      rightX = Math.round(rightX - txt.displayWidth - gap);
    };

    const mk = (label: string, l: 'en' | 'ko' | 'ja') => {
      const on = lang === l;
      const b = this.add.text(0, 0, label, {
        fontSize: '15px', fontStyle: on ? 'bold' : 'normal',
        color: on ? '#fff1b8' : '#b8c4d8',
        backgroundColor: on ? '#223658' : '#111a2c',
        stroke: on ? '#0d1524' : undefined,
        strokeThickness: on ? 2 : 0,
        padding: { x: 10, y: 5 },
      }).setInteractive({ useHandCursor: true });
      b.on('pointerdown', () => { if (getLang() !== l) { setLang(l); this.scene.restart(); } });
      placeRight(b);
    };

    mk('日本語', 'ja');
    mk('한국어', 'ko');
    mk('EN', 'en');
    placeRight(this.add.text(0, 0, t('Language', '언어', '言語'), {
      fontSize: '14px', color: '#e6cfa0', stroke: '#0c1320', strokeThickness: 2,
    }));
  }

  update() {
    const now = Date.now();
    this.stars.forEach((s, i) => {
      s.alpha = 0.28 + Math.sin(now / 760 + i * 1.3) * 0.26;
    });
    if (this.celestialRing) {
      this.celestialRing.rotation = now * 0.00009;
    }
    this.floatObjs.forEach((o, i) => {
      const img = o as Phaser.GameObjects.Image;
      const baseY = (img.getData('titleBaseY') as number | undefined) ?? img.y;
      img.y = baseY + Math.sin(now / 1200 + i * 2.1) * 5;
    });
  }

  // ── Background & Legends: Arceus Celestial Overlay ────────────────────────

  private drawBackground() {
    const background = TITLE_BACKGROUNDS[getLang()];
    if (this.textures.exists(background.key)) {
      const backdrop = this.add.image(this.W / 2, this.H / 2, background.key).setDepth(-20);
      const source = this.textures.get(background.key).getSourceImage();
      const coverScale = Math.max(
        this.W / Math.max(1, Number(source.width)),
        this.H / Math.max(1, Number(source.height)),
      );
      backdrop.setScale(coverScale);
      this.tweens.add({
        targets: backdrop, scaleX: backdrop.scaleX * 1.035, scaleY: backdrop.scaleY * 1.035,
        duration: 14000, yoyo: true, repeat: -1, ease: 'Sine.easeInOut',
      });
    } else {
      this.add.rectangle(this.W / 2, this.H / 2, this.W, this.H, 0x10192b).setDepth(-20);
    }

    // Warm Hisui sumi-indigo & golden parchment atmospheric vignette
    const shade = this.add.graphics().setDepth(-19);
    if (getLang() === 'ja') {
      shade.fillGradientStyle(0x0c1526, 0x0c1526, 0x0a1220, 0x0a1220, 0.02, 0.02, 0.88, 0.88);
      shade.fillRect(0, this.H * 0.68, this.W, this.H * 0.32);
    } else {
      shade.fillGradientStyle(0x0c1526, 0x0c1526, 0x0a1220, 0x0a1220, 0, 0, 0.84, 0.84);
      shade.fillRect(0, this.H * 0.52, this.W, this.H * 0.48);
    }

    // Sumi-indigo letterbox bars with hairline brushed-gold rule
    shade.fillStyle(0x09101d, 0.78);
    shade.fillRect(0, 0, this.W, 8);
    shade.fillRect(0, this.H - 8, this.W, 8);
    shade.lineStyle(1, 0xe4b854, 0.38);
    shade.lineBetween(24, 8.5, this.W - 24, 8.5);
    shade.lineBetween(24, this.H - 8.5, this.W - 24, this.H - 8.5);

    if (getLang() === 'ja') this.drawJapaneseTitleLogo();
  }

  /** Subtle rotating Legends: Arceus Thousand-Arms Celestial Gold Ring & drifting golden spirit motes. */
  private drawArceusCelestialOverlay(): void {
    const cx = this.W / 2;
    const cy = getLang() === 'ja' ? this.H * 0.23 : this.H * 0.64;
    const ringR = getLang() === 'ja' ? Math.min(this.W, this.H) * 0.25 : 228;

    const ring = this.add.graphics().setPosition(cx, cy).setDepth(-18);
    ring.setBlendMode(Phaser.BlendModes.ADD);
    ring.lineStyle(1.6, 0xe8bf5a, 0.22);
    ring.strokeCircle(0, 0, ringR);
    ring.lineStyle(1, 0xfff0c2, 0.14);
    ring.strokeCircle(0, 0, ringR * 0.86);
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4;
      const rIn = ringR * 0.90;
      const rOut = ringR * (i % 2 === 0 ? 1.11 : 1.05);
      ring.lineStyle(i % 2 === 0 ? 2.0 : 1.2, 0xf2cb6b, i % 2 === 0 ? 0.26 : 0.16);
      ring.lineBetween(Math.cos(a) * rIn, Math.sin(a) * rIn, Math.cos(a) * rOut, Math.sin(a) * rOut);
    }
    this.celestialRing = ring;

    // Drifting golden Arceus spirit motes across the sky
    for (let i = 0; i < 28; i++) {
      const x = (this.W * ((i * 73 + 19) % 100)) / 100;
      const y = 20 + ((this.H * 0.72) * ((i * 41 + 11) % 100)) / 100;
      const r = i % 5 === 0 ? 2.3 : 1.3;
      const col = i % 3 === 0 ? 0xffe28a : 0xfff5d8;
      const mote = this.add.arc(x, y, r, 0, 360, false, col, 0.45).setDepth(-16);
      mote.setBlendMode(Phaser.BlendModes.ADD);
      this.stars.push(mote);
    }
  }

  /** Japanese edition title treatment (preserves clean key art + animated golden glints). */
  private drawJapaneseTitleLogo(): void {
    const cx = this.W / 2;
    const glow = this.add.ellipse(cx, this.H * 0.215, this.W * 0.72, this.H * 0.27, 0xd8a642, 0.10)
      .setDepth(-17)
      .setBlendMode(Phaser.BlendModes.ADD);
    this.tweens.add({
      targets: glow, alpha: { from: 0.08, to: 0.20 }, scaleX: 1.035, scaleY: 1.08,
      duration: 1900, yoyo: true, repeat: -1, ease: 'Sine.easeInOut',
    });

    if (!this.textures.exists(JAPANESE_TITLE_LOGO.key)) return;
    const logo = this.add.image(cx, this.H * 0.215, JAPANESE_TITLE_LOGO.key).setDepth(-15);
    logo.setCrop(45, 118, 1733, 632);
    const logoScale = Math.min((this.W * 0.82) / 1733, (this.H * 0.4) / 632);
    logo.setScale(logoScale);
    logo.setAlpha(0);
    this.tweens.add({
      targets: logo, alpha: 1, scaleX: logo.scaleX * 1.015, scaleY: logo.scaleY * 1.015,
      duration: 760, ease: 'Cubic.Out',
    });

    for (let i = 0; i < 5; i++) {
      const x = Phaser.Math.Linear(this.W * 0.18, this.W * 0.82, i / 4);
      const y = this.H * (0.105 + (i % 2) * 0.19);
      const shard = this.add.star(x, y, 4, 2, 8, 0xffe49c, 0.42)
        .setDepth(-14)
        .setBlendMode(Phaser.BlendModes.ADD)
        .setAngle(22.5);
      this.tweens.add({
        targets: shard, alpha: { from: 0.12, to: 0.72 }, scaleX: 1.8, scaleY: 1.8,
        duration: 900 + i * 170, delay: i * 110, yoyo: true, repeat: -1,
      });
    }
  }

  // ── Menu (Legends: Arceus Survey Indigo, Washi Cream & Brushed Gold) ──────

  private drawMenu() {
    this.menuItems = [];
    this.menuPlates = [];
    if (getLang() === 'ja') {
      this.drawJapaneseMenu();
      return;
    }

    const cx = this.W / 2;
    const options = [
      t('▶  NEW GAME', '▶  새 게임'),
      t('▶  CONTINUE', '▶  이어하기'),
      t('◆  LEADERBOARD', '◆  리더보드'),
    ];

    const panel = this.add.graphics().setDepth(5);
    const panelY = this.H * 0.65;
    const pw = 428, ph = 182;
    const px = cx - pw / 2, py = panelY - 74;

    // Soft sumi drop shadow + Deep Hisui Survey Indigo lacquer scroll plate
    panel.fillStyle(0x040811, 0.52);
    panel.fillRoundedRect(px + 4, py + 6, pw, ph, 16);
    panel.fillStyle(0x111c2f, 0.90);
    panel.fillRoundedRect(px, py, pw, ph, 16);
    // Brushed Celestial Gold outer border + warm Washi inner hairline
    panel.lineStyle(2.2, 0xe2b653, 0.92);
    panel.strokeRoundedRect(px, py, pw, ph, 16);
    panel.lineStyle(1, 0xf6ecd6, 0.34);
    panel.strokeRoundedRect(px + 7, py + 7, pw - 14, ph - 14, 11);
    // Top & bottom Arceus diamond gold crests + vermilion Survey seal bar
    panel.fillStyle(0xc83e2e, 0.95);
    panel.fillRoundedRect(px + 12, py + 20, 4, ph - 40, 2);
    panel.fillRoundedRect(px + pw - 16, py + 20, 4, ph - 40, 2);
    panel.fillStyle(0xe8bf5a, 0.95);
    panel.fillCircle(cx, py, 4.5);
    panel.fillCircle(cx, py + ph, 4.5);

    this.menuItems = options.map((label, i) => {
      const disabled = i === 1 && !this.hasSave;
      const itemY = panelY - 42 + i * 50;
      const plate = this.add.rectangle(cx, itemY, pw - 48, 40, 0x182740, disabled ? 0.25 : 0.72)
        .setStrokeStyle(1.4, disabled ? 0x38465c : 0x5c7599, disabled ? 0.3 : 0.55)
        .setDepth(5);
      this.menuPlates.push(plate);

      const txt = this.add.text(cx, itemY, label, {
        fontSize:   i === 2 ? '19px' : '22px',
        color:      disabled ? '#5c687c' : '#fbf5e6',
        fontStyle:  'bold',
        fontFamily: '"Arial Black", Arial, sans-serif',
        stroke:     disabled ? undefined : '#0b1322',
        strokeThickness: disabled ? 0 : 3,
      }).setOrigin(0.5).setDepth(6);

      if (!disabled) {
        plate.setInteractive({ useHandCursor: true })
          .on('pointerdown', () => { this.selected = i; this.confirm(); })
          .on('pointerover', () => { this.selected = i; this.refreshSelection(); });
        txt.setInteractive({ useHandCursor: true })
          .on('pointerdown', () => { this.selected = i; this.confirm(); })
          .on('pointerover', () => { this.selected = i; this.refreshSelection(); });
      }
      return txt;
    });
  }

  /** Dedicated Japanese command footer in Hisui Survey Indigo & Gold. */
  private drawJapaneseMenu(): void {
    const labels = ['はじめから', 'つづきから', 'ランキング'];
    const bandW = Math.min(this.W * 0.88, 1080);
    const gap = Math.max(10, bandW * 0.014);
    const cellW = (bandW - gap * 2) / 3;
    const cellH = Phaser.Math.Clamp(this.H * 0.085, 66, 90);
    const y = this.H * 0.805;
    const startX = this.W / 2 - bandW / 2 + cellW / 2;

    const rail = this.add.graphics().setDepth(4);
    rail.fillStyle(0x0c1526, 0.82);
    rail.fillRoundedRect(this.W / 2 - bandW / 2 - 18, y - cellH / 2 - 18, bandW + 36, cellH + 36, 18);
    rail.lineStyle(1.6, 0xe2b653, 0.62);
    rail.strokeRoundedRect(this.W / 2 - bandW / 2 - 18, y - cellH / 2 - 18, bandW + 36, cellH + 36, 18);

    this.menuItems = labels.map((label, i) => {
      const x = startX + i * (cellW + gap);
      const disabled = i === 1 && !this.hasSave;
      const plate = this.add.rectangle(x, y, cellW, cellH, 0x132036, disabled ? 0.54 : 0.90)
        .setStrokeStyle(2, disabled ? 0x3b475c : 0x6c84a6, disabled ? 0.45 : 0.78)
        .setDepth(5);
      this.menuPlates.push(plate);
      const labelText = this.add.text(x, y, label, {
        fontSize: `${Phaser.Math.Clamp(Math.round(this.W / 58), 20, 27)}px`,
        color: disabled ? '#647082' : '#fbf5e6',
        fontStyle: 'bold', fontFamily: '"Hiragino Sans", "Yu Gothic", sans-serif',
        stroke: disabled ? undefined : '#0b1322', strokeThickness: disabled ? 0 : 3,
      }).setOrigin(0.5).setDepth(6);
      if (!disabled) {
        plate.setInteractive({ useHandCursor: true })
          .on('pointerdown', () => { this.selected = i; this.confirm(); })
          .on('pointerover', () => { this.selected = i; this.refreshSelection(); });
        labelText.setInteractive({ useHandCursor: true })
          .on('pointerdown', () => { this.selected = i; this.confirm(); })
          .on('pointerover', () => { this.selected = i; this.refreshSelection(); });
      }
      return labelText;
    });

    this.add.text(this.W / 2, y + cellH / 2 + 31, '◀ ▶  選択　　A / ENTER  決定', {
      fontSize: '13px', color: '#e6d3a7', letterSpacing: 1,
      fontFamily: '"Hiragino Sans", "Yu Gothic", sans-serif',
    }).setOrigin(0.5).setDepth(6);
  }

  // ── Save info ─────────────────────────────────────────────────────────────

  private drawSaveInfo() {
    if (!this.hasSave) return;
    const save = SaveManager.load();
    if (!save) return;

    let name = save.starterName; let level = save.starterLevel;
    try {
      const party = JSON.parse((save.data?.party as string) ?? '[]') as { name?: string; level?: number }[];
      if (party[0]?.name) name = party[0].name;
      if (typeof party[0]?.level === 'number') level = party[0].level;
    } catch { /* keep the stored values */ }

    const localizedName = name ? pokeNameEn(name) : name;
    const info = localizedName
      ? `${localizedName}  Lv.${level}  ·  ${SaveManager.formatDate(save.timestamp)}`
      : SaveManager.formatDate(save.timestamp);

    const isJapanese = getLang() === 'ja';
    this.add.text(this.W / 2, this.H * (isJapanese ? 0.925 : 0.835), t(`Save data: ${info}`, `저장 데이터: ${info}`, `セーブデータ：${info}`), {
      fontSize: '13px', color: '#f3e3b8', backgroundColor: '#0e182acc', padding: { x: 12, y: 5 },
    }).setOrigin(0.5).setDepth(6);
  }

  private drawRestoreOption() {
    if (!SaveManager.hasBackup()) return;
    const txt = this.add.text(this.W / 2, this.H * (getLang() === 'ja' ? 0.962 : 0.88), tr('↩  Restore previous save'), {
      fontSize: '13px', color: '#d8e6f8', backgroundColor: '#101b2ecc', padding: { x: 10, y: 4 },
    }).setOrigin(0.5).setDepth(6).setInteractive({ useHandCursor: true });
    txt.on('pointerover', () => txt.setColor('#ffe89e'));
    txt.on('pointerout',  () => txt.setColor('#d8e6f8'));
    txt.on('pointerdown', () => { if (SaveManager.restoreBackup()) this.scene.restart(); });
  }

  // ── Input ─────────────────────────────────────────────────────────────────

  private setupInput() {
    this.cursors    = this.input.keyboard!.createCursorKeys();
    this.confirmKey = this.input.keyboard!.addKey(Phaser.Input.Keyboard.KeyCodes.SPACE);

    this.input.keyboard!.addKey(Phaser.Input.Keyboard.KeyCodes.ENTER)
      .on('down', () => this.confirm());

    this.cursors.up.on('down',    () => { if (this.confirming) { this.confirmChoice = 0; this.refreshConfirm(); return; } this.selected = Math.max(0, this.selected - 1); this.refreshSelection(); });
    this.cursors.down.on('down',  () => { if (this.confirming) { this.confirmChoice = 1; this.refreshConfirm(); return; } this.selected = Math.min(2, this.selected + 1); this.refreshSelection(); });
    this.cursors.left.on('down',  () => {
      if (this.confirming) { this.confirmChoice = 0; this.refreshConfirm(); return; }
      if (getLang() === 'ja') { this.selected = Math.max(0, this.selected - 1); this.refreshSelection(); }
    });
    this.cursors.right.on('down', () => {
      if (this.confirming) { this.confirmChoice = 1; this.refreshConfirm(); return; }
      if (getLang() === 'ja') { this.selected = Math.min(2, this.selected + 1); this.refreshSelection(); }
    });
    this.input.keyboard!.addKey(Phaser.Input.Keyboard.KeyCodes.ESC).on('down', () => { if (this.confirming) this.resolveConfirm(false); });
    this.confirmKey.on('down', () => this.confirm());
  }

  private refreshSelection() {
    this.menuItems.forEach((txt, i) => {
      const disabled = i === 1 && !this.hasSave;
      if (disabled) return;
      const active = i === this.selected;
      txt.setColor(active ? '#fff0ad' : '#fbf5e6')
         .setScale(active ? 1.04 : 1);
      txt.setStroke(active ? '#1d2d4a' : '#0b1322', active ? 4 : 3);
      const plate = this.menuPlates[i];
      if (plate) {
        plate.setFillStyle(active ? 0x243a60 : 0x152338, active ? 0.96 : 0.78)
          .setStrokeStyle(active ? 2.4 : 1.5, active ? 0xeac05b : 0x5c7599, active ? 1 : 0.62);
      }
    });
  }

  // ── Confirm ───────────────────────────────────────────────────────────────

  private sceneFromProgress(d: Record<string, unknown>): string {
    if (d['finalePartyPending']) return 'SudoLabScene';
    if (d['waterfallFinalePartyPending'] || d['finaleResumePhase']) return 'WaterfallFinaleScene';
    if (d['partIIStarted'] && !d['trueEndDone']) {
      return d['northReachesDone'] ? 'SacredPeakScene' : 'NorthernReachesScene';
    }
    if (d['chapter11Done'] || d['championDefeated']) return 'CapitolCityScene';
    if (d['sunriseGymDefeated'] || d['seventhTablet']) return 'SunriseCityScene';
    if (d['forestGymDefeated'])   return 'ForestCityScene';
    if (d['haeanGymDefeated'])    return 'HaeanCityScene';
    if (d['geumgangGymDefeated']) return 'GeumgangCityScene';
    if (d['baekduGymDefeated'])   return 'BaekduCityScene';
    if (d['gymLeaderDefeated'])   return 'CapitolCityScene';
    if (d['pineVisited'])         return 'PineNeedleTownScene';
    if (d['capitolVisited'] || d['starterChosen']) return 'CapitolCityScene';
    return 'WorldMapScene';
  }

  private confirm() {
    if (this.confirming) { this.resolveConfirm(this.confirmChoice === 1); return; }
    if (this.selected === 1 && !this.hasSave) return;
    if (this.selected === 2) {
      this.scene.start('LeaderboardScene', { returnTo: 'TitleScene' });
      return;
    }
    if (this.selected === 0 && this.hasSave) { this.openNewGameConfirm(); return; }
    this.doSelection();
  }

  private openNewGameConfirm() {
    this.confirming = true;
    this.confirmChoice = 0;
    const cx = this.W / 2, cy = this.H / 2;
    const c = this.add.container(0, 0).setDepth(60);
    c.add(this.add.rectangle(cx, cy, this.W, this.H, 0x050912, 0.76));
    c.add(this.add.rectangle(cx, cy, 584, 234, 0x132036, 0.99).setStrokeStyle(2.5, 0xe2b653));
    c.add(this.add.rectangle(cx, cy, 568, 218, 0x000000, 0).setStrokeStyle(1, 0xf6ecd6, 0.3));
    c.add(this.add.text(cx, cy - 66, tr('Start a new game?'), { fontSize: '24px', color: '#ffe89c', fontStyle: 'bold' }).setOrigin(0.5));
    c.add(this.add.text(cx, cy - 18, tr('Your current saved game will be erased.\nAre you sure you want to start over?'), {
      fontSize: '15px', color: '#efe5cf', align: 'center', lineSpacing: 5,
    }).setOrigin(0.5));
    const no = this.add.text(cx - 120, cy + 58, tr('  No, keep my save  '), { fontSize: '16px', color: '#fbf5e6', backgroundColor: '#243a5e', padding: { x: 12, y: 8 } })
      .setOrigin(0.5).setInteractive({ useHandCursor: true })
      .on('pointerover', () => { this.confirmChoice = 0; this.refreshConfirm(); })
      .on('pointerdown', () => this.resolveConfirm(false));
    const yes = this.add.text(cx + 120, cy + 58, tr('  Yes, start over  '), { fontSize: '16px', color: '#fbf5e6', backgroundColor: '#7a2824', padding: { x: 12, y: 8 } })
      .setOrigin(0.5).setInteractive({ useHandCursor: true })
      .on('pointerover', () => { this.confirmChoice = 1; this.refreshConfirm(); })
      .on('pointerdown', () => this.resolveConfirm(true));
    c.add([no, yes]);
    this.confirmBtns = [no, yes];
    this.confirmOverlay = c;
    this.refreshConfirm();
  }

  private refreshConfirm() {
    this.confirmBtns.forEach((b, i) => {
      const sel = i === this.confirmChoice;
      b.setStyle({ backgroundColor: sel ? (i === 1 ? '#b83b2b' : '#355486') : (i === 1 ? '#7a2824' : '#243a5e') });
      b.setColor(sel ? '#ffe89c' : '#fbf5e6');
    });
  }

  private resolveConfirm(yes: boolean) {
    this.confirming = false;
    this.confirmOverlay?.destroy(true);
    this.confirmOverlay = undefined;
    this.confirmBtns = [];
    if (yes) { this.selected = 0; this.doSelection(); }
  }

  private doSelection() {
    this.cameras.main.fadeOut(500, 0, 0, 0, () => {
      if (this.selected === 0) {
        const wasMuted = !!this.registry.get('bgmMuted');
        stopBgm(this);
        SaveManager.delete();
        this.registry.reset();
        if (wasMuted) this.registry.set('bgmMuted', true);
        SaveManager.beginPlaySession(this.registry);
        LeaderboardProgress.startNewRun(this.registry);
        this.scene.start('IntroScene');
      } else {
        const save = SaveManager.load();
        let target = 'WorldMapScene';
        if (save) {
          SaveManager.restore(this.registry, save);
          purgeLegacyRemovedSpecies(this.registry);
          const d = save.data ?? {};
          const lastScene = (this.registry.get('lastScene') as string | undefined) ?? (d['lastScene'] as string | undefined);
          const lateProgress = !!(d['gymLeaderDefeated'] || d['baekduGymDefeated']
            || d['geumgangGymDefeated'] || d['haeanGymDefeated'] || d['forestGymDefeated']);
          const cand = isSafeResumeScene(lastScene) ? lastScene
            : (isSafeResumeScene(save.scene) ? save.scene : '');
          if (cand && !(cand === 'WorldMapScene' && lateProgress)) {
            target = cand;
          } else {
            target = this.sceneFromProgress(d);
          }
        }
        this.scene.start(target);
      }
    });
  }
}
