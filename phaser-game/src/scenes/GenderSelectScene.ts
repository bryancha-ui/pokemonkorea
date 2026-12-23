import Phaser from 'phaser';
import { AVATAR_URL } from '../data/PlayerAvatar';
import { rivalTrainerName } from '../data/CharacterSprite';
import { trainerPreview } from '../engine3d/EventStage';
import { promptName, showMessage } from '../systems/NameEntry';
import { t } from '../systems/i18n';

// ── New-game character select (Legends: Arceus Hisui Survey Corps Dossier) ───
// Displays live 3D Hisui Survey Corps protagonist models (`trainer_boy` Rei-style
// & `trainer_girl` Akari-style) on washi-parchment & Survey-indigo cards.

export class GenderSelectScene extends Phaser.Scene {
  private choice: 'boy' | 'girl' = 'boy';
  private panels: Record<'boy' | 'girl', Phaser.GameObjects.Rectangle> = {} as never;
  private seals: Record<'boy' | 'girl', Phaser.GameObjects.Arc> = {} as never;

  private get W() { return this.scale.width; }
  private get H() { return this.scale.height; }

  constructor() { super('GenderSelectScene'); }

  preload() {
    for (const [key, url] of Object.entries(AVATAR_URL)) {
      if (!this.textures.exists(key)) this.load.image(key, url);
    }
  }

  create() {
    this.confirmed = false;
    this.choice = 'boy';
    this.cameras.main.fadeIn(300);

    // Deep Hisui Survey Indigo backdrop with golden celestial ring motif
    this.add.rectangle(this.W / 2, this.H / 2, this.W, this.H, 0x0f1829, 1);
    const deco = this.add.graphics();
    deco.fillGradientStyle(0x1b2d4a, 0x1b2d4a, 0x0b1220, 0x0b1220, 0.5, 0.5, 0.9, 0.9);
    deco.fillRect(0, 0, this.W, this.H);
    deco.lineStyle(1.4, 0xe2b653, 0.22);
    deco.strokeCircle(this.W / 2, this.H / 2 + 10, 295);
    deco.lineStyle(1, 0xf6ecd6, 0.26);
    deco.strokeRoundedRect(22, 18, this.W - 44, this.H - 36, 18);

    this.add.text(this.W / 2, 62, t('Who are you?', '모험을 떠날 주인공을 골라 주세요'), {
      fontSize: '29px', color: '#ffe89c', fontStyle: 'bold', stroke: '#0b1220', strokeThickness: 5,
    }).setOrigin(0.5);
    this.add.text(this.W / 2, 102, t('Choose your character. Your rival will be the opposite.', '캐릭터를 선택하세요. 라이벌은 반대 성별이 됩니다.'), {
      fontSize: '15px', color: '#dfd4bc',
    }).setOrigin(0.5);

    this.buildPanel('boy',  this.W / 2 - 234, t('Boy',  '남자아이'), t('Rival: a girl', '라이벌: 여자아이'));
    this.buildPanel('girl', this.W / 2 + 234, t('Girl', '여자아이'), t('Rival: a boy',  '라이벌: 남자아이'));

    this.add.text(this.W / 2, this.H - 40, t('← →  choose      SPACE / click  confirm', '← →  선택      SPACE / 클릭  확정'), {
      fontSize: '14px', color: '#f2e4c4', backgroundColor: '#111c2fcc', padding: { x: 14, y: 6 },
    }).setOrigin(0.5);

    this.input.keyboard!.on('keydown-LEFT',  () => this.select('boy'));
    this.input.keyboard!.on('keydown-RIGHT', () => this.select('girl'));
    this.input.keyboard!.addKey(Phaser.Input.Keyboard.KeyCodes.SPACE).on('down', () => this.confirm());
    this.input.keyboard!.addKey(Phaser.Input.Keyboard.KeyCodes.ENTER).on('down', () => this.confirm());

    this.select('boy');
  }

  private buildPanel(g: 'boy' | 'girl', cx: number, label: string, sub: string) {
    const key = g === 'boy' ? 'trainer_boy' : 'trainer_girl';
    const cy = this.H / 2 + 12;

    // Drop shadow + Washi-framed Survey Corps card
    this.add.rectangle(cx + 4, cy + 6, 326, 412, 0x050912, 0.48);
    const panel = this.add.rectangle(cx, cy, 326, 412, 0x16253d, 0.96)
      .setStrokeStyle(3, 0x5c7599)
      .setInteractive({ useHandCursor: true })
      .on('pointerover', () => this.select(g))
      .on('pointerdown', () => { this.select(g); this.confirm(); });
    this.panels[g] = panel;

    // Warm parchment inner portrait stage
    this.add.rectangle(cx, cy - 26, 286, 286, 0xf3ead6, 0.94)
      .setStrokeStyle(1.5, 0xd8ab4c, 0.85);
    const seal = this.add.circle(cx + 120, cy - 146, 11, 0xc83e2e, 0.9);
    this.seals[g] = seal;

    // Live 3D Hisui Survey Corps protagonist model (with automatic 2D portrait fallback)
    const preview3d = trainerPreview(this, key, cx, cy - 24, 276, () => this.choice === g);
    if (!preview3d && this.textures.exists(key)) {
      const img = this.add.image(cx, cy - 24, key);
      const src = this.textures.get(key).getSourceImage();
      img.setScale(Math.min(264 / (src.width as number), 274 / (src.height as number)));
    }

    this.add.text(cx, cy + 148, label, {
      fontSize: '22px', color: '#fbf5e6', fontStyle: 'bold', stroke: '#0c1424', strokeThickness: 3,
    }).setOrigin(0.5);
    this.add.text(cx, cy + 178, sub, {
      fontSize: '13px', color: '#d8c9a8',
    }).setOrigin(0.5);
  }

  private select(g: 'boy' | 'girl') {
    this.choice = g;
    const activeBoy = this.choice === 'boy';
    this.panels.boy
      .setFillStyle(activeBoy ? 0x213659 : 0x152338, 0.98)
      .setStrokeStyle(activeBoy ? 4 : 2.5, activeBoy ? 0xe8bf5a : 0x4f6688);
    this.panels.girl
      .setFillStyle(!activeBoy ? 0x213659 : 0x152338, 0.98)
      .setStrokeStyle(!activeBoy ? 4 : 2.5, !activeBoy ? 0xe8bf5a : 0x4f6688);
    this.seals.boy.setAlpha(activeBoy ? 1 : 0.32);
    this.seals.girl.setAlpha(!activeBoy ? 1 : 0.32);
  }

  private confirmed = false;
  private confirm() {
    if (this.confirmed) return;
    this.confirmed = true;
    this.registry.set('playerGender', this.choice);

    const localName = (n: string) => ({
      Jun: t('Jun', '준', 'ジュン'), Hana: t('Hana', '하나', 'ハナ'),
      Minhyuk: t('Minhyuk', '민혁', 'ミンヒョク'), Soohyun: t('Soohyun', '수현', 'スヒョン'),
    } as Record<string, string>)[n] ?? n;
    const playerDefault = localName(this.choice === 'girl' ? 'Hana' : 'Jun');
    promptName(
      { title: 'What is your name?', subtitle: 'Prof. Song: And what shall I call you, new trainer?', placeholder: 'Your name', defaultValue: playerDefault, maxLength: 10 },
      (playerName) => {
        this.registry.set('playerName', playerName);
        const rivalDefault = localName(rivalTrainerName(this.registry));
        promptName(
          { title: "Your rival's name?", subtitle: `Prof. Song: This spirited young trainer will be your rival, ${playerName}. What is their name?`, placeholder: "Rival's name", defaultValue: rivalDefault, maxLength: 10 },
          (rivalName) => {
            this.registry.set('rivalName', rivalName);
            showMessage(
              `Prof. Song: Now you're all set, ${playerName}! ${rivalName} is waiting to see how far you'll go. I hope you enjoy your adventure!`,
              () => this.cameras.main.fadeOut(400, 0, 0, 0, () => {
                this.registry.set('playerRoomSpawn', 'newgame');
                this.scene.start('PlayerRoomScene');
              }),
            );
          },
        );
      },
    );
  }
}
