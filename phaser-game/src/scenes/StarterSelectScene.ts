import { eventRoom, trainerPreview } from '../engine3d/EventStage';
import Phaser from 'phaser';
import { STARTERS, StarterDef, TYPE_COLORS } from '../data/StarterData';
import { PartySystem } from '../systems/PartySystem';
import { DexTracker } from '../systems/DexTracker';
import { Inventory } from '../systems/Items';
import { rivalTrainerName } from '../data/CharacterSprite';
import { t, tr, pokeNameEn, abilityName, typeName } from '../systems/i18n';
import { sfxBallOpen, sfxConfirm, sfxMove } from '../systems/UiSfx';
import { isTouchDevice } from '../systems/TouchControls';
import { StarterPreview3D } from '../engine3d/StarterPreview3D';
import { preloadModel } from '../engine3d/GlbModels';

// ── Desk + reveal geometry (the lab's authored 800×500 space) ─────────────────
const BALL_XS = [230, 400, 570];
const BALL_REST_Y = 330;
const BALL_LIFT_Y = 322;
const BALL_RADIUS = 21;
const ARTWORK_MAX = 176;
const STAGE_BOTTOM = BALL_LIFT_Y - BALL_RADIUS - 5;
const STAGE_TOP = STAGE_BOTTOM - ARTWORK_MAX;
const NAME_BASELINE = STAGE_TOP - 22;
const BADGE_Y = STAGE_TOP - 12;
const BAND_BOTTOM = 497;

export class StarterSelectScene extends Phaser.Scene {
  private selectedIdx = 0;
  private balls: Phaser.GameObjects.Container[] = [];
  private preview3D?: StarterPreview3D;
  private revealGlow!: Phaser.GameObjects.Container;
  private nameText!: Phaser.GameObjects.Text;
  private typeBadges: Phaser.GameObjects.GameObject[] = [];
  private abilityText!: Phaser.GameObjects.Text;
  private hintText!: Phaser.GameObjects.Text;
  private infoPanel!: Phaser.GameObjects.Graphics;
  private openedIdx = -1;
  private flavText!: Phaser.GameObjects.Text;
  private profText!: Phaser.GameObjects.Text;
  private bubbleGfx!: Phaser.GameObjects.Graphics;
  private profAdvance!: Phaser.GameObjects.Text;
  private confirmPanel!: Phaser.GameObjects.Container;
  private confirmIdx = 0;
  private confirming = false;
  private transitioning = false;

  private leftKey!: Phaser.Input.Keyboard.Key;
  private rightKey!: Phaser.Input.Keyboard.Key;
  private spaceKey!: Phaser.Input.Keyboard.Key;
  private enterKey!: Phaser.Input.Keyboard.Key;
  private upKey!: Phaser.Input.Keyboard.Key;
  private downKey!: Phaser.Input.Keyboard.Key;

  private professorPages: string[] = [];
  private professorPageIdx = -1;
  private professorDialogueActive = false;
  private professorTyping = false;
  private professorFullPage = '';
  private professorTimer?: Phaser.Time.TimerEvent;
  private professorArrowTween?: Phaser.Tweens.Tween;
  private professorOnDone?: () => void;

  constructor() { super('StarterSelectScene'); }

  preload() {
    STARTERS.forEach(s => preloadModel(s.spriteKey));
  }

  create() {
    this.selectedIdx = 0;
    this.openedIdx = -1;
    this.balls = [];
    this.typeBadges = [];
    this.confirmIdx = 0;
    this.confirming = false;
    this.transitioning = false;
    this.professorPages = [];
    this.professorPageIdx = -1;
    this.professorDialogueActive = false;
    this.professorTyping = false;
    this.professorFullPage = '';
    this.cameras.main.fadeIn(500);
    this.cameras.main.setZoom(this.scale.height / 500);
    this.cameras.main.centerOn(400, 250);
    this.drawBackground();
    this.drawProfessor();
    this.createDesk();
    this.createRevealStage();
    this.createBalls();
    this.createInfoArea();
    this.createConfirmPanel();
    this.setupInput();
    this.setDialogueMode(false);
    this.refreshSelection(false);

    this.time.delayedCall(300, () => {
      this.showProfessorDialogue([
        'Prof. Song: Welcome! Three Pokémon from this region are waiting for a trainer.\nChoose the one who calls to you.',
      ]);
    });
  }

  // ── Background / professor ────────────────────────────────────────────────

  private drawBackground() {
    if (eventRoom(this, 'lab')) {
      const badge = this.add.graphics().setDepth(4);
      badge.fillStyle(0x132036, 0.92);
      badge.fillRoundedRect(22, 12, 232, 32, 9);
      badge.lineStyle(1.5, 0xe2b653, 0.9);
      badge.strokeRoundedRect(22, 12, 232, 32, 9);
      this.add.text(36, 19, tr("Prof. Song's Pokémon Lab"), {
        fontSize: '13px', color: '#ffe89c', fontStyle: 'bold',
      }).setDepth(5);
      return;
    }
    const g = this.add.graphics();
    g.fillStyle(0xb99262, 1); g.fillRect(-120, 0, 1040, 500);
    g.fillStyle(0xf1e5ce, 1); g.fillRect(-120, 0, 1040, 160);
    g.fillStyle(0x6b4326, 1); g.fillRect(-120, 155, 1040, 8);
    this.drawShelf(g, 10, 20);
    g.fillStyle(0x7d5130, 1); g.fillRect(640, 20, 150, 130);
    g.fillStyle(0x58371f, 1); g.fillRect(640, 140, 150, 10);
    g.fillStyle(0xffebc2, 0.85); g.fillRect(330, 10, 140, 100);
    g.lineStyle(3, 0x5c3820, 1); g.strokeRect(330, 10, 140, 100);
    g.lineBetween(400, 10, 400, 110); g.lineBetween(330, 60, 470, 60);
    g.fillStyle(0x132036, 0.92); g.fillRoundedRect(50, 8, 270, 36, 9);
    g.lineStyle(1.5, 0xe2b653, 0.9); g.strokeRoundedRect(50, 8, 270, 36, 9);
    this.add.text(185, 26, tr("Prof. Song's Pokémon Lab"), {
      fontSize: '14px', color: '#ffe89c', fontStyle: 'bold',
    }).setOrigin(0.5);
  }

  private drawShelf(g: Phaser.GameObjects.Graphics, x: number, y: number) {
    g.fillStyle(0x684226, 1); g.fillRect(x, y, 120, 130);
    const bookColors = [0xb83b2b, 0x243b64, 0x457a54, 0xd4a23e, 0x7c4e2d, 0x365c68, 0xc86d2d];
    bookColors.forEach((c, i) => {
      g.fillStyle(c, 1); g.fillRect(x + 4 + i * 16, y + 8, 13, 50);
    });
    g.fillStyle(0x8a5b36, 1); g.fillRect(x, y + 58, 120, 6);
    bookColors.slice(0, 5).forEach((c, i) => {
      g.fillStyle(c, 1); g.fillRect(x + 4 + i * 22, y + 68, 18, 55);
    });
  }

  private drawProfessor() {
    const g = this.add.graphics().setDepth(5);
    const x = 100, y = 135;
    g.fillStyle(0x000000, 0.18); g.fillEllipse(x, y + 12, 36, 8);
    // Hisui Survey Scholar tweed coat + indigo waistcoat + crimson scarf
    g.fillStyle(0x7a5c43, 1); g.fillRect(x - 18, y - 22, 36, 35);
    g.fillStyle(0x243b64, 1); g.fillRect(x - 7, y - 18, 14, 26);
    g.fillStyle(0xc84332, 1); g.fillRect(x - 8, y - 22, 16, 6);
    g.fillStyle(0x7a5c43, 1); g.fillRect(x - 24, y - 20, 8, 22); g.fillRect(x + 16, y - 20, 8, 22);
    g.fillStyle(0x2d3240, 1); g.fillRect(x - 14, y + 13, 12, 18); g.fillRect(x + 2, y + 13, 12, 18);
    g.fillStyle(0x221e1c, 1); g.fillRect(x - 14, y + 31, 10, 5); g.fillRect(x + 4, y + 31, 10, 5);
    g.fillStyle(0xffcc99, 1); g.fillRect(x - 10, y - 34, 20, 16);
    g.fillStyle(0x3a2a20, 1); g.fillRect(x - 10, y - 34, 20, 6);

    const professor = trainerPreview(this, 'npc_song', 86, 290, 148);
    if (professor) {
      g.setVisible(false);
      this.add.ellipse(86, 350, 78, 15, 0x241812, 0.26).setDepth(2);
      professor.setDepth(4);
    }

    // Legends: Arceus Hanji / Washi Parchment speech scroll
    const bx = 24, by = 380, bw = 752, bh = 96;
    const bub = this.add.graphics().setDepth(5);
    this.bubbleGfx = bub;
    bub.fillStyle(0x060a14, 0.34); bub.fillRoundedRect(bx + 3, by + 4, bw, bh, 12);
    bub.fillStyle(0xf6efe0, 0.98); bub.fillRoundedRect(bx, by, bw, bh, 12);
    bub.lineStyle(2.8, 0x1d2d4a, 1); bub.strokeRoundedRect(bx, by, bw, bh, 12);
    bub.lineStyle(1.2, 0xd8ab4c, 0.88); bub.strokeRoundedRect(bx + 5, by + 5, bw - 10, bh - 10, 9);
    bub.fillStyle(0xc83e2e, 0.95); bub.fillRoundedRect(bx + 11, by + 14, 4, bh - 28, 2);
    bub.fillStyle(0xf6efe0, 0.98);
    bub.fillTriangle(bx + 44, by + 4, bx + 92, by + 4, bx + 54, by - 22);
    bub.lineStyle(2.4, 0x1d2d4a, 1);
    bub.lineBetween(bx + 44, by + 1, bx + 54, by - 22);
    bub.lineBetween(bx + 54, by - 22, bx + 92, by + 1);

    this.profText = this.add.text(bx + 24, by + 14, '', {
      fontSize: '14px', color: '#1b2538', fontStyle: 'bold',
      wordWrap: { width: bw - 46, useAdvancedWrap: true }, lineSpacing: 6,
    }).setDepth(6);
    this.profAdvance = this.add.text(bx + bw - 18, by + bh - 13, tr('▼  ENTER'), {
      fontSize: '11px', color: '#b83b2b', fontStyle: 'bold',
    }).setOrigin(1, 1).setDepth(7).setVisible(false).setData('baseY', by + bh - 13);
  }

  // ── Zelkova Crafting Desk & Handcrafted Hisui Poké Balls ──────────────────

  private createDesk() {
    const g = this.add.graphics().setDepth(3);
    const top = 330, h = 26;
    g.fillStyle(0x000000, 0.22); g.fillEllipse(400, top + h + 26, 566, 26);
    // Seasoned dark zelkova timber table + brass corner studs
    g.fillStyle(0x7c4f2d, 1); g.fillRect(120, top, 560, h);
    g.fillStyle(0x9c683d, 1); g.fillRect(120, top, 560, 6);
    g.fillStyle(0x52321b, 1); g.fillRect(120, top + h, 560, 8);
    g.fillStyle(0x5e3a20, 1);
    g.fillRect(150, top + h + 8, 18, 42); g.fillRect(632, top + h + 8, 18, 42);
    // Deep Hisui Survey Indigo presentation cloth runner with gold & crimson border
    g.fillStyle(0x1b2f52, 0.96); g.fillRect(148, top + 5, 504, 16);
    g.fillStyle(0xe2b653, 0.92); g.fillRect(148, top + 5, 504, 2);
    g.fillStyle(0xc83e2e, 0.88); g.fillRect(148, top + 19, 504, 2);
    for (const bx of BALL_XS) {
      g.lineStyle(1.2, 0xe2b653, 0.55);
      g.strokeEllipse(bx, top + 13, 56, 11);
    }
  }

  private createRevealStage() {
    this.revealGlow = this.add.container(0, 0).setDepth(2);
    this.revealGlow.add([
      this.add.ellipse(0, STAGE_BOTTOM - 66, 304, 198, 0xfff0c4, 0.16),
      this.add.ellipse(0, STAGE_BOTTOM - 44, 212, 134, 0xe8bc52, 0.13),
    ]);

    this.preview3D = new StarterPreview3D(this, {
      x: BALL_XS[0] - ARTWORK_MAX / 2,
      y: STAGE_TOP,
      w: ARTWORK_MAX,
      h: ARTWORK_MAX,
    });

    this.nameText = this.add.text(BALL_XS[0], NAME_BASELINE, '', {
      fontSize: '22px', color: '#fff6dc', fontStyle: 'bold',
      stroke: '#142034', strokeThickness: 5,
    }).setOrigin(0.5, 1).setDepth(12);
  }

  private positionRevealStage(idx: number, animated: boolean) {
    const anchorX = BALL_XS[idx] ?? 400;
    this.preview3D?.setRect({
      x: anchorX - ARTWORK_MAX / 2,
      y: STAGE_TOP,
      w: ARTWORK_MAX,
      h: ARTWORK_MAX,
    });
    const followers: Phaser.GameObjects.GameObject[] = [this.revealGlow, this.nameText];
    if (animated) {
      this.tweens.add({ targets: followers, x: anchorX, duration: 180, ease: 'Cubic.Out' });
    } else {
      for (const f of followers) (f as unknown as { x: number }).x = anchorX;
    }
  }

  private createBalls() {
    STARTERS.forEach((s, i) => {
      const ball = this.buildBall(BALL_XS[i], BALL_REST_Y);
      ball.setInteractive(
        new Phaser.Geom.Rectangle(-30, -38, 60, 66),
        Phaser.Geom.Rectangle.Contains,
      );
      ball.on('pointerdown', () => {
        if (this.professorDialogueActive || this.transitioning) return;
        if (this.selectedIdx === i && this.openedIdx === i) return;
        this.selectedIdx = i;
        this.refreshSelection(true);
      });
      ball.on('pointerover', () => {
        if (this.professorDialogueActive || this.transitioning) return;
        this.input.setDefaultCursor('pointer');
      });
      ball.on('pointerout', () => this.input.setDefaultCursor('default'));
      this.balls.push(ball);
      void s;
    });
  }

  /** Handcrafted Legends: Arceus Hisui Wooden & Vermilion-Tumblestone Poké Ball
   *  with forged iron equatorial ring, front brass latch clasp & top steam chimney! */
  private buildBall(x: number, y: number): Phaser.GameObjects.Container {
    const c = this.add.container(x, y).setDepth(11);
    const shadow = this.add.ellipse(0, 21, 46, 12, 0x120c08, 0.34);
    const g = this.add.graphics();
    const R = 21;

    // Dark zelkova wood presentation ring cradle on desk
    g.fillStyle(0x4f311b, 1);
    g.fillEllipse(0, 18, 34, 8);
    g.lineStyle(1.2, 0xd8a644, 0.85);
    g.strokeEllipse(0, 17, 30, 6);

    // Upper dome: carved vermilion-crimson Apricorn / Tumblestone shell
    g.fillStyle(0xc83a28, 1);
    g.slice(0, 0, R, Phaser.Math.DegToRad(180), Phaser.Math.DegToRad(360), false);
    g.fillPath();

    // Lower bowl: seasoned carved zelkova wood with subtle grain highlight
    g.fillStyle(0x9a6638, 1);
    g.slice(0, 0, R, Phaser.Math.DegToRad(0), Phaser.Math.DegToRad(180), false);
    g.fillPath();
    g.lineStyle(1.3, 0xb8814d, 0.65);
    g.beginPath();
    g.arc(0, 1, R * 0.72, Phaser.Math.DegToRad(22), Phaser.Math.DegToRad(158), false);
    g.strokePath();

    // Top brass steam-vent chimney (signature Hisuian Poké Ball silhouette!)
    g.fillStyle(0xd9a443, 1);
    g.fillRoundedRect(-5.5, -R - 4.5, 11, 5.5, 2);
    g.fillStyle(0xf2c864, 1);
    g.fillRect(-3.8, -R - 6.2, 7.6, 2.4);
    g.fillStyle(0x221e22, 1);
    g.fillRect(-2.2, -R - 6.5, 4.4, 1.4);

    // Forged dark-iron equatorial seam band + brass rivets + ink contour
    g.fillStyle(0x252228, 1);
    g.fillRect(-R, -3.2, R * 2, 6.4);
    g.fillStyle(0xe2b44e, 0.95);
    g.fillCircle(-13, 0, 1.4);
    g.fillCircle(13, 0, 1.4);
    g.lineStyle(2.2, 0x1e1a20, 1);
    g.strokeCircle(0, 0, R);

    // Front hinged forged-brass clasp plate & ivory-gold release stud
    g.fillStyle(0xdda848, 1);
    g.fillRoundedRect(-5.6, -6.4, 11.2, 12.8, 3);
    g.lineStyle(1.4, 0x4b3118, 1);
    g.strokeRoundedRect(-5.6, -6.4, 11.2, 12.8, 3);
    g.fillStyle(0x7a4e2a, 1);
    g.fillRect(-3.2, -4.4, 6.4, 3.2);
    g.fillStyle(0xfff4d6, 1);
    g.fillCircle(0, 2.1, 2.7);

    // Soft watercolor specular sheen on upper Tumblestone dome
    g.fillStyle(0xffead2, 0.42);
    g.fillEllipse(-7.5, -9.5, 8.5, 5.2);

    c.add([shadow, g]);
    c.setData('shadow', shadow);
    return c;
  }

  // ── Info area (bottom) ────────────────────────────────────────────────────

  private createInfoArea() {
    this.infoPanel = this.add.graphics().setDepth(8);

    this.abilityText = this.add.text(400, BAND_BOTTOM, '', {
      fontSize: '11px', color: '#ffe89c', fontStyle: 'bold', align: 'center',
    }).setOrigin(0.5, 0).setDepth(9);

    this.flavText = this.add.text(400, BAND_BOTTOM, '', {
      fontSize: '12px', color: '#f6efe0', wordWrap: { width: 700 }, align: 'center',
      lineSpacing: 2,
    }).setOrigin(0.5, 0).setDepth(9);

    this.hintText = this.add.text(400, BAND_BOTTOM, isTouchDevice()
      ? t('Tap a Poké Ball, then tap again to choose', '몬스터볼을 탭하고 다시 탭하면 결정')
      : t('◀ ▶ to browse     SPACE / ENTER to choose', '◀ ▶ 둘러보기     SPACE / ENTER 선택'), {
      fontSize: '11px', color: '#e6c160', align: 'center',
    }).setOrigin(0.5, 0).setDepth(9);
  }

  private layoutInfoBand() {
    if (!this.infoPanel) return;
    const GAP = 3;
    let y = BAND_BOTTOM;
    let shown = 0;
    const stack = (label: Phaser.GameObjects.Text | undefined) => {
      if (!label?.visible) return;
      shown++;
      y -= label.displayHeight;
      label.setY(Math.round(y));
      y -= GAP;
    };
    stack(this.hintText);
    stack(this.flavText);
    stack(this.abilityText);

    this.infoPanel.clear();
    if (!shown) return;
    const top = Math.round(y - 4);
    this.infoPanel.fillStyle(0x111c2f, 0.94);
    this.infoPanel.fillRect(-120, top, 1040, 500 - top);
    this.infoPanel.lineStyle(2, 0xe2b653, 0.92);
    this.infoPanel.lineBetween(-120, top, 920, top);
  }

  // ── Confirm panel ─────────────────────────────────────────────────────────

  private createConfirmPanel() {
    this.confirmPanel = this.add.container(400, 380).setDepth(50).setVisible(false);
    const bg = this.add.rectangle(0, 0, 316, 104, 0x132036, 0.98)
      .setStrokeStyle(2.4, 0xe2b653);
    const inner = this.add.rectangle(0, 0, 304, 92, 0x000000, 0)
      .setStrokeStyle(1, 0xf6ecd6, 0.32);
    const q = this.add.text(0, -25, '', {
      fontSize: '14px', color: '#fbf5e6', fontStyle: 'bold', align: 'center',
    }).setOrigin(0.5);
    const yes = this.add.text(-62, 14, tr('▶ YES'), { fontSize: '16px', color: '#ffe89c', fontStyle: 'bold' }).setOrigin(0.5);
    const no  = this.add.text(62,  14, tr('  NO'),  { fontSize: '16px', color: '#9aa8be', fontStyle: 'bold' }).setOrigin(0.5);
    this.confirmPanel.add([bg, inner, q, yes, no]);
    this.confirmPanel.setData('q', q);
    this.confirmPanel.setData('yes', yes);
    this.confirmPanel.setData('no', no);
  }

  // ── Input ─────────────────────────────────────────────────────────────────

  private setupInput() {
    const kb = this.input.keyboard!;
    this.leftKey  = kb.addKey(Phaser.Input.Keyboard.KeyCodes.LEFT);
    this.rightKey = kb.addKey(Phaser.Input.Keyboard.KeyCodes.RIGHT);
    this.spaceKey = kb.addKey(Phaser.Input.Keyboard.KeyCodes.SPACE);
    this.enterKey = kb.addKey(Phaser.Input.Keyboard.KeyCodes.ENTER);
    this.upKey    = kb.addKey(Phaser.Input.Keyboard.KeyCodes.UP);
    this.downKey  = kb.addKey(Phaser.Input.Keyboard.KeyCodes.DOWN);
  }

  update(_time: number, delta: number) {
    this.preview3D?.update(Math.min(0.1, delta / 1000));
    const advancePressed = Phaser.Input.Keyboard.JustDown(this.spaceKey)
      || Phaser.Input.Keyboard.JustDown(this.enterKey);
    if (this.professorDialogueActive) {
      if (advancePressed) this.advanceProfessorDialogue();
      return;
    }
    if (this.confirming) {
      if (Phaser.Input.Keyboard.JustDown(this.leftKey) || Phaser.Input.Keyboard.JustDown(this.rightKey)) {
        this.confirmIdx = this.confirmIdx === 0 ? 1 : 0;
        this.refreshConfirm();
      }
      if (advancePressed) this.handleConfirm();
      return;
    }
    if (Phaser.Input.Keyboard.JustDown(this.leftKey)) {
      const next = Math.max(0, this.selectedIdx - 1);
      if (next !== this.selectedIdx) { this.selectedIdx = next; this.refreshSelection(true); }
    }
    if (Phaser.Input.Keyboard.JustDown(this.rightKey)) {
      const next = Math.min(STARTERS.length - 1, this.selectedIdx + 1);
      if (next !== this.selectedIdx) { this.selectedIdx = next; this.refreshSelection(true); }
    }
    if (advancePressed) this.openConfirm();
  }

  // ── Selection refresh & Hisui Steam-Vent Ball Release ─────────────────────

  private setDialogueMode(active: boolean) {
    this.bubbleGfx?.setVisible(active);
    this.profText?.setVisible(active);
    if (!active) this.profAdvance?.setVisible(false);
    this.flavText?.setVisible(!active);
    this.abilityText?.setVisible(!active);
    this.hintText?.setVisible(!active);
    this.layoutInfoBand();
  }

  private refreshSelection(animated: boolean) {
    const s = STARTERS[this.selectedIdx];
    const changed = this.openedIdx !== this.selectedIdx;
    if (changed && animated) sfxMove(this);

    this.balls.forEach((ball, i) => {
      const selected = i === this.selectedIdx;
      if (animated) {
        this.tweens.add({
          targets: ball,
          scaleX: selected ? 1.18 : 1,
          scaleY: selected ? 1.18 : 1,
          y: selected ? BALL_LIFT_Y : BALL_REST_Y,
          duration: 160, ease: 'Back.Out',
        });
      } else {
        ball.setScale(selected ? 1.18 : 1);
        ball.setY(selected ? BALL_LIFT_Y : BALL_REST_Y);
      }
      ball.setAngle(0);
    });

    this.positionRevealStage(this.selectedIdx, animated);
    if (changed) this.openBall(this.selectedIdx, animated);
    this.flavText.setText(tr(s.flavorA));
    this.layoutInfoBand();
  }

  /** Open the Hisui Poké Ball with a golden Arceus spark flash AND a signature
   *  vertical white steam puff shooting from the top brass chimney! */
  private openBall(idx: number, animated: boolean) {
    this.openedIdx = idx;
    const s = STARTERS[idx];
    const ball = this.balls[idx];

    if (animated && ball) {
      sfxBallOpen(this);
      const flash = this.add.circle(ball.x, ball.y, 10, 0xffe89c, 0.92).setDepth(20);
      this.tweens.add({
        targets: flash, radius: 64, alpha: 0,
        duration: 340, ease: 'Cubic.Out',
        onComplete: () => flash.destroy(),
      });
      // Signature Legends: Arceus chimney steam plumes + golden spark motes
      for (let p = 0; p < 5; p++) {
        const puff = this.add.circle(
          ball.x + (p - 2) * 3.5,
          ball.y - BALL_RADIUS - 6,
          4 + (p % 2) * 2.5,
          p % 2 === 0 ? 0xfaf6ec : 0xffe28a,
          0.86,
        ).setDepth(21);
        this.tweens.add({
          targets: puff,
          x: puff.x + (p - 2) * 7,
          y: puff.y - 34 - p * 5,
          scaleX: 2.1,
          scaleY: 2.1,
          alpha: 0,
          duration: 420 + p * 45,
          ease: 'Quad.Out',
          onComplete: () => puff.destroy(),
        });
      }
      this.tweens.add({
        targets: ball, scaleX: 1.42, scaleY: 0.82,
        duration: 90, yoyo: true, ease: 'Quad.Out',
      });
    }

    this.nameText.setText(pokeNameEn(s.data.name));
    this.abilityText.setText(`${t('Ability', '특성')}: ${abilityName(s.ability)}`);
    this.buildTypeBadges(s);

    this.preview3D?.show(s.spriteKey);
  }

  private buildTypeBadges(s: StarterDef) {
    this.typeBadges.forEach(b => b.destroy());
    this.typeBadges = [];
    const types = [s.data.type1, s.data.type2].filter(Boolean) as string[];
    const anchorX = BALL_XS[this.selectedIdx] ?? 400;
    types.forEach((ty, ti) => {
      const bx = anchorX + (types.length === 1 ? 0 : ti === 0 ? -38 : 38);
      const label = this.add.text(bx, BADGE_Y, typeName(ty), {
        fontSize: '9px', color: '#ffffff', fontStyle: 'bold',
      }).setOrigin(0.5).setDepth(13);
      const badge = this.add.rectangle(
        bx, BADGE_Y,
        Math.max(60, Math.round(label.displayWidth + 14)),
        Math.max(16, Math.round(label.displayHeight + 5)),
        TYPE_COLORS[ty] ?? 0x888888, 1,
      ).setStrokeStyle(1.2, 0xf6ecd6, 0.55).setDepth(12);
      this.typeBadges.push(badge, label);
    });
  }

  private openConfirm() {
    if (this.professorDialogueActive || this.transitioning) return;
    sfxConfirm(this);
    const s = STARTERS[this.selectedIdx];
    this.confirming = true;
    this.confirmIdx = 0;
    const q = this.confirmPanel.getData('q') as Phaser.GameObjects.Text;
    const nm = pokeNameEn(s.data.name);
    q.setText(t(`Choose ${nm}?`, `${nm}(으)로 정할까요?`, `${nm}に しますか？`));
    this.confirmPanel.setVisible(true);
    this.refreshConfirm();
  }

  private refreshConfirm() {
    const yes = this.confirmPanel.getData('yes') as Phaser.GameObjects.Text;
    const no  = this.confirmPanel.getData('no')  as Phaser.GameObjects.Text;
    yes.setText(this.confirmIdx === 0 ? '▶ YES' : '  YES').setColor(this.confirmIdx === 0 ? '#ffe89c' : '#8e9cb2');
    no.setText(this.confirmIdx === 1  ? '▶ NO'  : '  NO').setColor(this.confirmIdx === 1 ? '#ffe89c' : '#8e9cb2');
  }

  private handleConfirm() {
    if (this.transitioning) return;

    if (this.confirmIdx === 1) {
      this.confirming = false;
      this.confirmPanel.setVisible(false);
      return;
    }

    this.transitioning = true;
    this.confirming     = false;
    this.confirmPanel.setVisible(false);

    const chosen = STARTERS[this.selectedIdx];
    this.registry.set('starterChosen', true);
    this.registry.set('starterKey',   chosen.spriteKey);
    this.registry.set('starterName',  chosen.data.name);
    this.registry.set('starterLevel', 5);
    this.registry.set('starterExp',   0);

    PartySystem.initFromStarter(this.registry);
    DexTracker.grantPokedex(this.registry);
    DexTracker.markCaught(this.registry, chosen.spriteKey);
    Inventory.add(this.registry, 'expshare');

    const RIVAL_IDX: Record<string, number> = {
      munkain:  1,
      vipour:   2,
      onnurian: 0,
    };
    const rivalIdx = RIVAL_IDX[chosen.spriteKey] ?? 2;
    const rival    = STARTERS[rivalIdx];
    this.registry.set('rivalKey',  rival.spriteKey);
    this.registry.set('rivalName', rivalTrainerName(this.registry));

    this.showProfessorDialogue(
      [`Prof. Song: Excellent choice! ${chosen.data.name} is happy to travel with you.\nAnd take this — your very own Pokédex! Press M, open your BAG,\nand select the Pokémon Encyclopedia to study every Pokémon you meet.`,
       `Prof. Song: One more thing — take this Exp. Share.\nWhile it's ON, every Pokémon in your party gains EXP from battle,\neven benched ones. Open your BAG anytime to switch it on or off.`],
      () => {
        this.cameras.main.fadeOut(400, 0, 0, 0, () => {
          this.scene.start('PokemonLabScene');
        });
      },
    );
  }

  // ── Helpers ───────────────────────────────────────────────────────────────

  private showProfessorDialogue(lines: string[], onDone?: () => void): void {
    this.professorTimer?.destroy();
    this.hideProfessorAdvance();
    this.professorPages = lines.map(tr).flatMap(line => this.paginateProfessorLine(line));
    this.professorPageIdx = -1;
    this.professorDialogueActive = true;
    this.setDialogueMode(true);
    this.professorTyping = false;
    this.professorOnDone = onDone;
    this.showNextProfessorPage();
  }

  private paginateProfessorLine(line: string): string[] {
    const wrapped = this.profText.getWrappedText(line);
    const maxLines = 4;
    const pages: string[] = [];
    for (let i = 0; i < wrapped.length; i += maxLines) {
      pages.push(wrapped.slice(i, i + maxLines).join('\n'));
    }
    return pages.length ? pages : [''];
  }

  private showNextProfessorPage(): void {
    this.hideProfessorAdvance();
    this.professorPageIdx++;
    if (this.professorPageIdx >= this.professorPages.length) {
      this.professorDialogueActive = false;
      this.setDialogueMode(false);
      this.professorTyping = false;
      const done = this.professorOnDone;
      this.professorOnDone = undefined;
      done?.();
      return;
    }

    this.professorFullPage = this.professorPages[this.professorPageIdx];
    this.professorTyping = true;
    this.profText.setText('');
    let charIdx = 0;
    this.professorTimer?.destroy();
    this.professorTimer = this.time.addEvent({
      delay: 22,
      repeat: Math.max(0, this.professorFullPage.length - 1),
      callback: () => {
        this.profText.setText(this.professorFullPage.slice(0, ++charIdx));
        if (charIdx >= this.professorFullPage.length) {
          this.professorTimer?.destroy();
          this.professorTyping = false;
          this.showProfessorAdvance();
        }
      },
    });
  }

  private advanceProfessorDialogue(): void {
    if (this.professorTyping) {
      this.professorTimer?.destroy();
      this.profText.setText(this.professorFullPage);
      this.professorTyping = false;
      this.showProfessorAdvance();
      return;
    }
    this.showNextProfessorPage();
  }

  private showProfessorAdvance(): void {
    const baseY = this.profAdvance.getData('baseY') as number;
    this.profAdvance.setY(baseY).setVisible(true).setAlpha(1);
    this.professorArrowTween?.destroy();
    this.professorArrowTween = this.tweens.add({
      targets: this.profAdvance,
      y: this.profAdvance.y + 3,
      alpha: 0.55,
      duration: 420,
      yoyo: true,
      repeat: -1,
    });
  }

  private hideProfessorAdvance(): void {
    this.professorArrowTween?.destroy();
    this.professorArrowTween = undefined;
    if (this.profAdvance) {
      const baseY = this.profAdvance.getData('baseY') as number;
      this.profAdvance.setY(baseY).setVisible(false).setAlpha(1);
    }
  }
}
