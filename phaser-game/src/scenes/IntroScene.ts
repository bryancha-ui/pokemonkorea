import { eventRoom } from '../engine3d/EventStage';
import Phaser from 'phaser';
import { playBgm, TRACKS } from '../systems/Music';
import { t, tr } from '../systems/i18n';

// ── New-game opening — Professor Song's Hisui Survey Hall welcome ────────────
const SONG_KEY = 'npc_song';
const SONG_URL = 'assets/npc/npc_song.webp';

const LINES: string[] = [
  'Hello there! Welcome to the world of Pokémon!',
  'My name is Song. Song Nam-woo. But everyone in the region simply calls me the Professor.',
  'This world is inhabited far and wide by wonderful creatures called Pokémon. We live alongside them — as friends, as partners, and sometimes as rivals in battle.',
  'This land is the Onnuri region: a peninsula of pine-needle towns and misty highlands, of volcanic isles in the south and a cold, watchful North.',
  'For some, Pokémon are beloved companions. For others, they are a subject of study. I have devoted my whole life to understanding the bond between people and Pokémon.',
  'Your very own story is about to unfold. A world of dreams and adventures with Pokémon awaits! Let\'s go!',
  'But first — tell me a little about yourself. Are you a boy? Or are you a girl?',
];

export class IntroScene extends Phaser.Scene {
  private idx = 0;
  private textObj!: Phaser.GameObjects.Text;
  private prompt!: Phaser.GameObjects.Text;
  private portrait?: Phaser.GameObjects.Image;
  private currentLine = '';
  private typingEvent?: Phaser.Time.TimerEvent;
  private busy = false;

  private get W() { return this.scale.width; }
  private get H() { return this.scale.height; }

  constructor() { super('IntroScene'); }

  preload() {
    if (!this.textures.exists(SONG_KEY)) this.load.image(SONG_KEY, SONG_URL);
    if (!this.cache.audio.exists('professorintro') && TRACKS.professorintro) this.load.audio('professorintro', TRACKS.professorintro);
  }

  create() {
    this.idx = 0;
    this.busy = false;
    this.currentLine = '';
    this.input.enabled = true;

    this.sound.stopAll();
    const mgr = this.sound as unknown as { sounds?: Phaser.Sound.BaseSound[] };
    (mgr.sounds ?? []).slice().forEach((s) => { try { s.destroy(); } catch { /* already gone */ } });
    this.registry.remove('bgmSound'); this.registry.remove('bgmKey'); this.registry.remove('bgmWanted');
    playBgm(this, 'professorintro');
    this.cameras.main.fadeIn(500);

    // Warm Hisui sumi-indigo & lantern-lit Survey Hall atmosphere
    this.add.rectangle(this.W / 2, this.H / 2, this.W, this.H, 0x101828, 1);
    if (eventRoom(this, 'lab')) {
      this.add.rectangle(this.W / 2, this.H / 2, this.W, this.H, 0x121928, 0.34);
    }

    // Golden Arceus celestial halo & warm lantern spotlight behind Professor Song
    this.add.ellipse(this.W / 2, this.H / 2 - 44, 540, 500, 0xd8a84a, 0.12);
    const halo = this.add.graphics();
    halo.lineStyle(1.6, 0xe6bc58, 0.28);
    halo.strokeCircle(this.W / 2, this.H / 2 - 52, 214);
    halo.lineStyle(1, 0xf6ecd6, 0.16);
    halo.strokeCircle(this.W / 2, this.H / 2 - 52, 186);

    if (this.textures.exists(SONG_KEY)) {
      this.textures.get(SONG_KEY).setFilter(Phaser.Textures.FilterMode.LINEAR);
      const img = this.add.image(this.W / 2, this.H / 2 - 60, SONG_KEY);
      const src = this.textures.get(SONG_KEY).getSourceImage();
      img.setScale(Math.min(380 / (src.width as number), 430 / (src.height as number)));
      img.setAlpha(0);
      this.tweens.add({ targets: img, alpha: 1, duration: 700, ease: 'Sine.easeOut' });
      this.portrait = img;
    }

    // Hisui Survey Corps speaker plaque
    const plateGfx = this.add.graphics();
    plateGfx.fillStyle(0x132036, 0.92);
    plateGfx.fillRoundedRect(this.W / 2 - 118, 22, 236, 36, 10);
    plateGfx.lineStyle(1.8, 0xe2b653, 0.9);
    plateGfx.strokeRoundedRect(this.W / 2 - 118, 22, 236, 36, 10);
    this.add.text(this.W / 2, 40, t('PROF. SONG', '송 박사'), {
      fontSize: '15px', color: '#ffe89c', fontStyle: 'bold', letterSpacing: 3,
    }).setOrigin(0.5);

    // Legends: Arceus Hanji / Washi Parchment Dialogue Scroll
    const boxY = this.H - 96;
    const boxW = this.W - 64;
    const boxH = 136;
    const boxX = this.W / 2 - boxW / 2;
    const boxTop = boxY - boxH / 2;
    const scroll = this.add.graphics();
    scroll.fillStyle(0x050912, 0.46);
    scroll.fillRoundedRect(boxX + 4, boxTop + 6, boxW, boxH, 16);
    scroll.fillStyle(0xf5edd9, 0.97);
    scroll.fillRoundedRect(boxX, boxTop, boxW, boxH, 16);
    scroll.lineStyle(3, 0x1d2d4a, 1);
    scroll.strokeRoundedRect(boxX, boxTop, boxW, boxH, 16);
    scroll.lineStyle(1.5, 0xd8ab4c, 0.88);
    scroll.strokeRoundedRect(boxX + 6, boxTop + 6, boxW - 12, boxH - 12, 11);
    // Vermilion Hisui Survey seal ribbon on left edge
    scroll.fillStyle(0xc83e2e, 0.95);
    scroll.fillRoundedRect(boxX + 14, boxTop + 18, 5, boxH - 36, 2);

    this.textObj = this.add.text(boxX + 32, boxTop + 20, '', {
      fontSize: '17px', color: '#1b2538', fontStyle: 'bold', lineSpacing: 7,
      wordWrap: { width: boxW - 68 },
    }).setOrigin(0, 0);
    this.prompt = this.add.text(boxX + boxW - 26, boxTop + boxH - 22, '▼', {
      fontSize: '16px', color: '#c83e2e', fontStyle: 'bold',
    }).setOrigin(0.5).setAlpha(0);
    this.tweens.add({ targets: this.prompt, alpha: 1, duration: 500, yoyo: true, repeat: -1 });

    this.input.keyboard!.addKey(Phaser.Input.Keyboard.KeyCodes.SPACE).on('down', () => this.advance());
    this.input.keyboard!.addKey(Phaser.Input.Keyboard.KeyCodes.ENTER).on('down', () => this.advance());
    this.input.on('pointerdown', () => this.advance());

    this.showLine();
  }

  private showLine() {
    this.busy = true;
    this.currentLine = tr(LINES[this.idx]);
    this.textObj.setText('');
    let i = 0;
    this.typingEvent?.destroy();
    this.typingEvent = this.time.addEvent({
      delay: 18, repeat: this.currentLine.length - 1,
      callback: () => {
        this.textObj.setText(this.currentLine.slice(0, ++i));
        if (i >= this.currentLine.length) {
          this.typingEvent = undefined;
          this.busy = false;
        }
      },
    });
  }

  private advance() {
    if (this.busy) {
      this.typingEvent?.destroy();
      this.typingEvent = undefined;
      this.textObj.setText(this.currentLine);
      this.busy = false;
      return;
    }
    this.idx++;
    if (this.idx >= LINES.length) { this.finish(); return; }
    this.showLine();
  }

  private finish() {
    this.input.enabled = false;
    this.tweens.add({ targets: this.portrait, alpha: 0, duration: 400 });
    this.cameras.main.fadeOut(500, 0, 0, 0, () => this.scene.start('GenderSelectScene'));
  }
}
