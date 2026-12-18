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
  // Use a new texture key as well as a new file: an already-open tab may still
  // retain the old key whose pixels came from the English background.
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
  private confirming = false;
  private confirmChoice = 0;   // 0 = No (keep save), 1 = Yes (start over)
  private confirmOverlay?: Phaser.GameObjects.Container;
  private confirmBtns: Phaser.GameObjects.Text[] = [];

  // Use actual canvas dimensions so it adapts to any resolution
  private get W() { return this.scale.width; }
  private get H() { return this.scale.height; }

  constructor() { super('TitleScene'); }

  preload() {
    if (standaloneTestMode()) return;
    // Load only the selected localized splash. The other 2.9 MB image is queued
    // if the player switches language and the scene restarts. Starter and battle
    // fallback art already load on demand in the scenes that actually use them.
    const background = TITLE_BACKGROUNDS[getLang()];
    if (!this.textures.exists(background.key)) this.load.image(background.key, background.url);
    if (getLang() === 'ja' && !this.textures.exists(JAPANESE_TITLE_LOGO.key)) {
      this.load.image(JAPANESE_TITLE_LOGO.key, JAPANESE_TITLE_LOGO.url);
    }
  }

  create() {
    // The dedicated Commander Ryeo test window is launched by main.ts. Keep
    // the automatically booted title scene visually empty during that handoff
    // so its menu cannot remain underneath the battle canvas.
    if (standaloneTestMode()) return;
    this.confirming = false;
    this.confirmChoice = 0;
    this.confirmOverlay = undefined;
    this.confirmBtns = [];
    this.stars = [];
    this.floatObjs = [];
    this.hasSave = SaveManager.exists();
    this.cameras.main.fadeIn(900);
    playBgm(this, 'title');   // starts once the browser unlocks audio on first input
    this.events.once('shutdown', () => stopBgm(this));   // never let the title theme bleed into the next scene

    this.drawBackground();
    this.drawMenu();
    this.drawSaveInfo();
    this.drawRestoreOption();
    this.drawLangToggle();
    this.setupInput();
    this.refreshSelection();
  }

  /** Language selector at game start — choose English, Korean, or Japanese.
   *  Laid out right-to-left from the screen edge with scale-aware gaps so the
   *  enlarged mobile font can't make the buttons overlap each other, run off the
   *  edge, or crowd the centred title. Font sizes are unchanged. */
  private drawLangToggle() {
    const lang = getLang();
    const S = fontScaleForScene(this);
    const y = 24;                                   // pinned to the very top, above the logo
    const gap = Math.round(9 * S);
    let rightX = this.W - Math.round(14 * S);

    // Place `txt` with its RIGHT edge at the running cursor, then advance the cursor left.
    const placeRight = (txt: Phaser.GameObjects.Text) => {
      txt.setOrigin(1, 0.5).setPosition(rightX, y).setDepth(20);
      rightX = Math.round(rightX - txt.displayWidth - gap);
    };

    const mk = (label: string, l: 'en' | 'ko' | 'ja') => {
      const on = lang === l;
      const b = this.add.text(0, 0, label, {
        fontSize: '15px', fontStyle: on ? 'bold' : 'normal',
        color: on ? '#ffe44e' : '#8a8ab0',
        backgroundColor: on ? '#3a2a5a' : '#181828',
        padding: { x: 10, y: 5 },
      }).setInteractive({ useHandCursor: true });
      b.on('pointerdown', () => { if (getLang() !== l) { setLang(l); this.scene.restart(); } });
      placeRight(b);
    };

    mk('日本語', 'ja');                              // rightmost
    mk('한국어', 'ko');
    mk('EN', 'en');
    placeRight(this.add.text(0, 0, t('Language', '언어', '言語'), { fontSize: '14px', color: '#9aa8cc' }));
  }

  update() {
    // Twinkle stars
    this.stars.forEach((s, i) => {
      s.alpha = 0.4 + Math.sin(Date.now() / 700 + i) * 0.35;
    });
    // Gentle float on starter silhouettes without accumulating positional drift.
    this.floatObjs.forEach((o, i) => {
      const img = o as Phaser.GameObjects.Image;
      const baseY = (img.getData('titleBaseY') as number | undefined) ?? img.y;
      img.y = baseY + Math.sin(Date.now() / 1200 + i * 2.1) * 5;
    });
  }

  // ── Background ────────────────────────────────────────────────────────────

  private drawBackground() {
    const background = TITLE_BACKGROUNDS[getLang()];
    if (this.textures.exists(background.key)) {
      const backdrop = this.add.image(this.W / 2, this.H / 2, background.key).setDepth(-20);
      const source = this.textures.get(background.key).getSourceImage();
      const coverScale = Math.max(
        this.W / Math.max(1, Number(source.width)),
        this.H / Math.max(1, Number(source.height)),
      );
      // Preserve the authored artwork's aspect ratio and crop only its safe
      // outer margin when the game viewport is wider than the supplied image.
      backdrop.setScale(coverScale);
      this.tweens.add({
        targets: backdrop, scaleX: backdrop.scaleX * 1.035, scaleY: backdrop.scaleY * 1.035,
        duration: 14000, yoyo: true, repeat: -1, ease: 'Sine.easeInOut',
      });
    } else {
      // A safe dark plate if the generated background cannot be read.
      this.add.rectangle(this.W / 2, this.H / 2, this.W, this.H, 0x08000f).setDepth(-20);
    }

    // The Japanese edition owns a separate footer layout; shade only that
    // footer so the clean localized key art remains visible. Existing English
    // and Korean layouts retain their original lower-menu treatment.
    const shade = this.add.graphics().setDepth(-19);
    if (getLang() === 'ja') {
      shade.fillGradientStyle(0x05000b, 0x05000b, 0x05000b, 0x05000b, 0.02, 0.02, 0.9, 0.9);
      shade.fillRect(0, this.H * 0.68, this.W, this.H * 0.32);
    } else {
      shade.fillGradientStyle(0x05000b, 0x05000b, 0x05000b, 0x05000b, 0, 0, 0.82, 0.82);
      shade.fillRect(0, this.H * 0.54, this.W, this.H * 0.46);
    }

    // Thin cinematic letterbox edges give the splash a finished console-game frame.
    shade.fillStyle(0x030006, 0.72);
    shade.fillRect(0, 0, this.W, 8);
    shade.fillRect(0, this.H - 8, this.W, 8);

    if (getLang() === 'ja') this.drawJapaneseTitleLogo();
  }

  /** Japanese edition title treatment. The background is already title-free,
   * so this uses light and motion only—never an opaque patch over another logo. */
  private drawJapaneseTitleLogo(): void {
    const cx = this.W / 2;
    const glow = this.add.ellipse(cx, this.H * 0.215, this.W * 0.72, this.H * 0.27, 0x8f25dc, 0.11)
      .setDepth(-17)
      .setBlendMode(Phaser.BlendModes.ADD);
    this.tweens.add({
      targets: glow, alpha: { from: 0.1, to: 0.24 }, scaleX: 1.035, scaleY: 1.08,
      duration: 1900, yoyo: true, repeat: -1, ease: 'Sine.easeInOut',
    });

    if (!this.textures.exists(JAPANESE_TITLE_LOGO.key)) return;
    const logo = this.add.image(cx, this.H * 0.215, JAPANESE_TITLE_LOGO.key).setDepth(-15);
    // Trim the generated asset's safety margin at render time so the glyphs
    // stay large on phones without storing a second, lossy copy.
    logo.setCrop(45, 118, 1733, 632);
    // Crop does not alter a Phaser Image's intrinsic dimensions, so use one
    // uniform scale derived from the visible crop to preserve the logo ratio.
    const logoScale = Math.min((this.W * 0.82) / 1733, (this.H * 0.4) / 632);
    logo.setScale(logoScale);
    logo.setAlpha(0);
    this.tweens.add({
      targets: logo, alpha: 1, scaleX: logo.scaleX * 1.015, scaleY: logo.scaleY * 1.015,
      duration: 760, ease: 'Cubic.Out',
    });

    // A restrained row of glints binds the logo to the celestial rings without
    // reading as a separate rectangular overlay.
    for (let i = 0; i < 5; i++) {
      const x = Phaser.Math.Linear(this.W * 0.18, this.W * 0.82, i / 4);
      const y = this.H * (0.105 + (i % 2) * 0.19);
      const shard = this.add.star(x, y, 4, 2, 8, 0xe7bdff, 0.42)
        .setDepth(-14)
        .setBlendMode(Phaser.BlendModes.ADD)
        .setAngle(22.5);
      this.tweens.add({
        targets: shard, alpha: { from: 0.12, to: 0.72 }, scaleX: 1.8, scaleY: 1.8,
        duration: 900 + i * 170, delay: i * 110, yoyo: true, repeat: -1,
      });
    }
  }

  // ── Stars ─────────────────────────────────────────────────────────────────

  private drawStars() {
    for (let i = 0; i < 34; i++) {
      const x = Phaser.Math.Between(0, this.W);
      const y = Phaser.Math.Between(18, this.H * 0.55);
      const r = Math.random() < 0.14 ? 2.2 : 1;
      const col = Math.random() < 0.28 ? 0xdca8ff : 0xeaf2ff;
      const s = this.add.arc(x, y, r, 0, 360, false, col, 0.62).setDepth(-10);
      s.setBlendMode(Phaser.BlendModes.ADD);
      this.stars.push(s);
    }
  }

  // ── Starter silhouettes ───────────────────────────────────────────────────

  private drawStarters() {
    const keys = ['munkain', 'vipour', 'onnurian'];
    const xs   = [this.W * 0.12, this.W * 0.5, this.W * 0.88];
    const ys   = [this.H * 0.82, this.H * 0.86, this.H * 0.82];
    const size = 142;

    keys.forEach((key, i) => {
      if (!this.textures.exists(key)) return;
      const glow = this.add.ellipse(xs[i], ys[i] + 26, size * 1.2, size * 0.54, 0x9a3ee8, 0.10)
        .setDepth(0)
        .setBlendMode(Phaser.BlendModes.ADD);
      this.tweens.add({ targets: glow, alpha: { from: 0.05, to: 0.16 }, scaleX: 1.08, duration: 1700 + i * 230, yoyo: true, repeat: -1 });

      const img = this.add.image(xs[i], ys[i], key).setDepth(1).setData('titleBaseY', ys[i]);
      const tex = this.textures.get(key).getSourceImage();
      const dim = Math.max((tex.width as number) || 1, (tex.height as number) || 1);
      img.setScale(size / dim)
         .setAlpha(0.20)
         .setTint(0x7b36ad);

      // Subtle hover reveal
      img.setInteractive()
         .on('pointerover',  () => this.tweens.add({ targets: img, alpha: 0.68, duration: 220 }))
         .on('pointerout',   () => this.tweens.add({ targets: img, alpha: 0.20, duration: 260 }));

      this.floatObjs.push(img);
    });
  }

  // ── Logo area ─────────────────────────────────────────────────────────────

  private drawLogoArea() {
    const cx = this.W / 2;

    // Angular black-violet crest: an original silhouette inspired by the
    // reference's sharp energy rhythm, but built for the STRING identity.
    const crest = this.add.graphics().setDepth(3);
    const cy = this.H * 0.235;
    const points = [
      new Phaser.Geom.Point(cx - 352, cy - 42), new Phaser.Geom.Point(cx - 278, cy - 68),
      new Phaser.Geom.Point(cx - 186, cy - 55), new Phaser.Geom.Point(cx - 122, cy - 78),
      new Phaser.Geom.Point(cx - 38, cy - 62), new Phaser.Geom.Point(cx + 35, cy - 82),
      new Phaser.Geom.Point(cx + 126, cy - 57), new Phaser.Geom.Point(cx + 224, cy - 70),
      new Phaser.Geom.Point(cx + 354, cy - 32), new Phaser.Geom.Point(cx + 315, cy + 48),
      new Phaser.Geom.Point(cx + 218, cy + 54), new Phaser.Geom.Point(cx + 160, cy + 78),
      new Phaser.Geom.Point(cx + 62, cy + 58), new Phaser.Geom.Point(cx - 22, cy + 83),
      new Phaser.Geom.Point(cx - 112, cy + 58), new Phaser.Geom.Point(cx - 205, cy + 72),
      new Phaser.Geom.Point(cx - 300, cy + 48),
    ];
    crest.fillStyle(0x09000f, 0.91); crest.fillPoints(points, true);
    crest.lineStyle(7, 0x1a0727, 1); crest.strokePoints(points, true);
    crest.lineStyle(2, 0xa54cf0, 0.78); crest.strokePoints(points, true);

    const logoGlow = this.add.ellipse(cx, cy, 720, 184, 0x8f28df, 0.12)
      .setDepth(2)
      .setBlendMode(Phaser.BlendModes.ADD);
    this.tweens.add({ targets: logoGlow, alpha: { from: 0.08, to: 0.22 }, scaleX: 1.045, scaleY: 1.08, duration: 1850, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });

    // ── "P O K É M O N" header — small caps, letter-spaced ───────────────
    this.add.text(cx, this.H * 0.105, 'P  O  K  É  M  O  N', {
      fontSize:   '19px',
      color:      '#f4e8ff',
      fontFamily: 'Arial, sans-serif',
      letterSpacing: 4,
      stroke: '#16051f', strokeThickness: 4,
    }).setOrigin(0.5).setDepth(6);

    // ── Main Korean title ─────────────────────────────────────────────────
    // Layer 4 — darkest shadow
    this.addLogoLayer(cx + 8, this.H * 0.235 + 8, '포켓몬스터', '82px', '#07000d',
      { stroke: '#07000d', strokeThickness: 15 });
    this.addLogoLayer(cx + 3, this.H * 0.235 + 2, '포켓몬스터', '82px', '#4c087d',
      { stroke: '#1a002b', strokeThickness: 10 });
    this.addLogoLayer(cx, this.H * 0.235 - 3, '포켓몬스터', '82px', '#a83cf2',
      { stroke: '#e7c6ff', strokeThickness: 3 });

    // ── English subtitle ──────────────────────────────────────────────────
    // Shadow layers
    const ribbon = this.add.graphics().setDepth(4);
    const sy = this.H * 0.39;
    ribbon.fillStyle(0x100018, 0.94);
    ribbon.fillPoints([
      new Phaser.Geom.Point(cx - 202, sy - 29), new Phaser.Geom.Point(cx + 236, sy - 29),
      new Phaser.Geom.Point(cx + 268, sy), new Phaser.Geom.Point(cx + 220, sy + 30),
      new Phaser.Geom.Point(cx - 232, sy + 30), new Phaser.Geom.Point(cx - 266, sy + 2),
    ], true);
    ribbon.lineStyle(3, 0x9b42df, 0.95); ribbon.strokePoints([
      new Phaser.Geom.Point(cx - 202, sy - 29), new Phaser.Geom.Point(cx + 236, sy - 29),
      new Phaser.Geom.Point(cx + 268, sy), new Phaser.Geom.Point(cx + 220, sy + 30),
      new Phaser.Geom.Point(cx - 232, sy + 30), new Phaser.Geom.Point(cx - 266, sy + 2),
    ], true);
    this.addLogoLayer(cx + 4, sy + 5, 'S T R I N G', '51px', '#250039',
      { stroke: '#08000d', strokeThickness: 8 });
    this.addLogoLayer(cx, sy, 'S T R I N G', '51px', '#d685ff',
      { stroke: '#f6eaff', strokeThickness: 2 });

    // ── Decorative line under title ───────────────────────────────────────
    const lineG = this.add.graphics().setDepth(5);
    lineG.fillStyle(0xb95cff, 0.72);
    lineG.fillRect(cx - 244, this.H * 0.455, 488, 2);
    lineG.fillStyle(0xffffff, 0.42);
    lineG.fillRect(cx - 190, this.H * 0.455 + 4, 380, 1);

    // ── Pokéball icon (top-left of title, like the reference) ─────────────
    const pbG = this.add.graphics().setDepth(5);
    const pbx = cx - 326, pby = this.H * 0.205;
    const pbr = 18;
    pbG.fillStyle(0xee2222, 1); pbG.fillCircle(pbx, pby, pbr);
    pbG.fillStyle(0xffffff, 1); pbG.fillRect(pbx - pbr, pby, pbr * 2, pbr);
    pbG.lineStyle(3, 0x222222, 1); pbG.strokeCircle(pbx, pby, pbr);
    pbG.lineStyle(2, 0x222222, 1); pbG.lineBetween(pbx - pbr, pby, pbx + pbr, pby);
    pbG.fillStyle(0xffffff, 1); pbG.fillCircle(pbx, pby, 6);
    pbG.lineStyle(2, 0x222222, 1); pbG.strokeCircle(pbx, pby, 6);

    // Original STRING emblem: a glowing four-point stitch/star inside a ring.
    const mx = cx + 314, my = this.H * 0.385;
    const mark = this.add.graphics().setPosition(mx, my).setDepth(7).setBlendMode(Phaser.BlendModes.ADD);
    mark.lineStyle(3, 0xdba3ff, 0.95); mark.strokeCircle(0, 0, 27);
    mark.fillStyle(0xf4ddff, 0.95);
    mark.fillPoints([
      new Phaser.Geom.Point(0, -32), new Phaser.Geom.Point(7, -7),
      new Phaser.Geom.Point(32, 0), new Phaser.Geom.Point(7, 7),
      new Phaser.Geom.Point(0, 32), new Phaser.Geom.Point(-7, 7),
      new Phaser.Geom.Point(-32, 0), new Phaser.Geom.Point(-7, -7),
    ], true);
    this.tweens.add({ targets: mark, angle: 360, duration: 18000, repeat: -1 });
  }

  private addLogoLayer(
    x: number, y: number, text: string, fontSize: string, color: string,
    extra?: { stroke?: string; strokeThickness?: number },
  ) {
    this.add.text(x, y, text, {
      fontSize,
      color,
      fontStyle:  'bold',
      fontFamily: '"Arial Black", Impact, Arial, sans-serif',
      stroke:          extra?.stroke,
      strokeThickness: extra?.strokeThickness ?? 0,
    }).setOrigin(0.5).setDepth(6);
  }

  // ── Menu ──────────────────────────────────────────────────────────────────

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
    panel.fillStyle(0x09000f, 0.78); panel.fillRoundedRect(cx - 205, panelY - 70, 410, 174, 18);
    panel.lineStyle(2, 0x9b52cf, 0.72); panel.strokeRoundedRect(cx - 205, panelY - 70, 410, 174, 18);
    panel.lineStyle(1, 0xf0d8ff, 0.26); panel.strokeRoundedRect(cx - 197, panelY - 62, 394, 158, 13);

    this.menuItems = options.map((label, i) => {
      const disabled = i === 1 && !this.hasSave;
      const t = this.add.text(cx, panelY - 44 + i * 49, label, {
        fontSize:   i === 2 ? '19px' : '23px',
        color:      disabled ? '#624875' : '#ffffff',
        fontStyle:  'bold',
        fontFamily: '"Arial Black", Arial, sans-serif',
        stroke:     disabled ? undefined : '#330055',
        strokeThickness: disabled ? 0 : 3,
      }).setOrigin(0.5).setDepth(6);

      if (!disabled) {
        t.setInteractive({ useHandCursor: true })
         .on('pointerdown', () => { this.selected = i; this.confirm(); })
         .on('pointerover', () => { this.selected = i; this.refreshSelection(); });
      }
      return t;
    });
  }

  /** Dedicated Japanese command footer: three equal-width choices rather than
   * the English/Korean vertical card. This keeps the key art unobstructed and
   * makes the localized screen read as its own edition. */
  private drawJapaneseMenu(): void {
    const labels = ['はじめから', 'つづきから', 'ランキング'];
    const bandW = Math.min(this.W * 0.88, 1080);
    const gap = Math.max(10, bandW * 0.014);
    const cellW = (bandW - gap * 2) / 3;
    const cellH = Phaser.Math.Clamp(this.H * 0.085, 66, 90);
    const y = this.H * 0.805;
    const startX = this.W / 2 - bandW / 2 + cellW / 2;

    const rail = this.add.graphics().setDepth(4);
    rail.fillStyle(0x05000d, 0.72);
    rail.fillRoundedRect(this.W / 2 - bandW / 2 - 18, y - cellH / 2 - 18, bandW + 36, cellH + 36, 18);
    rail.lineStyle(1, 0xd8a8ff, 0.36);
    rail.strokeRoundedRect(this.W / 2 - bandW / 2 - 18, y - cellH / 2 - 18, bandW + 36, cellH + 36, 18);

    this.menuItems = labels.map((label, i) => {
      const x = startX + i * (cellW + gap);
      const disabled = i === 1 && !this.hasSave;
      const plate = this.add.rectangle(x, y, cellW, cellH, 0x10051d, disabled ? 0.54 : 0.86)
        .setStrokeStyle(2, disabled ? 0x493555 : 0x75439a, disabled ? 0.45 : 0.78)
        .setDepth(5);
      this.menuPlates.push(plate);
      const labelText = this.add.text(x, y, label, {
        fontSize: `${Phaser.Math.Clamp(Math.round(this.W / 58), 20, 27)}px`,
        color: disabled ? '#665b70' : '#f8efff',
        fontStyle: 'bold', fontFamily: '"Hiragino Sans", "Yu Gothic", sans-serif',
        stroke: disabled ? undefined : '#230035', strokeThickness: disabled ? 0 : 3,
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
      fontSize: '13px', color: '#bba8c9', letterSpacing: 1,
      fontFamily: '"Hiragino Sans", "Yu Gothic", sans-serif',
    }).setOrigin(0.5).setDepth(6);
  }

  // ── Save info ─────────────────────────────────────────────────────────────

  private drawSaveInfo() {
    if (!this.hasSave) return;
    const save = SaveManager.load();
    if (!save) return;

    // Read the live party lead straight from the snapshot so the summary always matches
    // the actual team — even for saves written before this was tracked correctly.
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
    this.add.text(this.W / 2, this.H * (isJapanese ? 0.925 : 0.825), t(`Save data: ${info}`, `저장 데이터: ${info}`, `セーブデータ：${info}`), {
      fontSize: '13px', color: '#d6b4eb', backgroundColor: '#08000baa', padding: { x: 10, y: 4 },
    }).setOrigin(0.5).setDepth(6);
  }

  /** If a backup exists (from a previous delete / New Game), offer to restore it. */
  private drawRestoreOption() {
    if (!SaveManager.hasBackup()) return;
    const t = this.add.text(this.W / 2, this.H * (getLang() === 'ja' ? 0.962 : 0.875), tr('↩  Restore previous save'), {
      fontSize: '13px', color: '#88ccff', backgroundColor: '#00000055', padding: { x: 8, y: 4 },
    }).setOrigin(0.5).setDepth(6).setInteractive({ useHandCursor: true });
    t.on('pointerover', () => t.setColor('#ffffff'));
    t.on('pointerout',  () => t.setColor('#88ccff'));
    t.on('pointerdown', () => { if (SaveManager.restoreBackup()) this.scene.restart(); });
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
    this.menuItems.forEach((t, i) => {
      const disabled = i === 1 && !this.hasSave;
      if (disabled) return;
      const active = i === this.selected;
      t.setColor(active ? '#ffec91' : '#ffffff')
       .setScale(active ? (getLang() === 'ja' ? 1.04 : 1.08) : 1);
      // Glow effect for selected
      t.setStroke(active ? '#aa44ff' : '#330055', active ? 5 : 3);
      const plate = this.menuPlates[i];
      if (plate) {
        plate.setFillStyle(active ? 0x392052 : 0x10051d, active ? 0.96 : 0.86)
          .setStrokeStyle(active ? 3 : 2, active ? 0xffdc72 : 0x75439a, active ? 1 : 0.78);
      }
    });
  }

  // ── Confirm ───────────────────────────────────────────────────────────────

  /** Pick the furthest-progressed resumable city from save flags (recovery for old saves). */
  private sceneFromProgress(d: Record<string, unknown>): string {
    // Ending cinematics persist their own exact resume phase. They must win over
    // broad Champion flags or a closed mobile tab skips straight back to town.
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
    // If the "start over?" prompt is open, this resolves it.
    if (this.confirming) { this.resolveConfirm(this.confirmChoice === 1); return; }
    if (this.selected === 1 && !this.hasSave) return;
    if (this.selected === 2) {
      this.scene.start('LeaderboardScene', { returnTo: 'TitleScene' });
      return;
    }
    // New Game with existing save → ask first, so a mis-click can't wipe progress.
    if (this.selected === 0 && this.hasSave) { this.openNewGameConfirm(); return; }
    this.doSelection();
  }

  private openNewGameConfirm() {
    this.confirming = true;
    this.confirmChoice = 0;   // default to the safe option
    const cx = this.W / 2, cy = this.H / 2;
    const c = this.add.container(0, 0).setDepth(60);
    c.add(this.add.rectangle(cx, cy, this.W, this.H, 0x000000, 0.72));
    c.add(this.add.rectangle(cx, cy, 580, 230, 0x1a0d2e, 0.99).setStrokeStyle(2, 0x8855bb));
    c.add(this.add.text(cx, cy - 66, tr('Start a new game?'), { fontSize: '24px', color: '#ffe44e', fontStyle: 'bold' }).setOrigin(0.5));
    c.add(this.add.text(cx, cy - 18, tr('Your current saved game will be erased.\nAre you sure you want to start over?'), {
      fontSize: '15px', color: '#ddd', align: 'center', lineSpacing: 5,
    }).setOrigin(0.5));
    const no = this.add.text(cx - 120, cy + 58, tr('  No, keep my save  '), { fontSize: '16px', color: '#fff', backgroundColor: '#33445a', padding: { x: 12, y: 8 } })
      .setOrigin(0.5).setInteractive({ useHandCursor: true })
      .on('pointerover', () => { this.confirmChoice = 0; this.refreshConfirm(); })
      .on('pointerdown', () => this.resolveConfirm(false));
    const yes = this.add.text(cx + 120, cy + 58, tr('  Yes, start over  '), { fontSize: '16px', color: '#fff', backgroundColor: '#7a2233', padding: { x: 12, y: 8 } })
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
      b.setStyle({ backgroundColor: sel ? (i === 1 ? '#cc3355' : '#4a6a8a') : (i === 1 ? '#7a2233' : '#33445a') });
      b.setColor(sel ? '#ffe44e' : '#ffffff');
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
        this.scene.start('IntroScene');   // Prof. Song's welcome → boy/girl select → adventure
      } else {
        const save = SaveManager.load();
        let target = 'WorldMapScene';
        if (save) {
          SaveManager.restore(this.registry, save);
          purgeLegacyRemovedSpecies(this.registry);
          const d = save.data ?? {};
          const lastScene = (this.registry.get('lastScene') as string | undefined) ?? (d['lastScene'] as string | undefined);
          // A WorldMap save is only trusted if the player has NO mid/late progress —
          // otherwise it's a corrupted stamp, so recover from progress flags instead.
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
