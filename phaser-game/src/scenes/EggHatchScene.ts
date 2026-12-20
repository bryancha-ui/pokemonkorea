import Phaser from 'phaser';
import { BreedingSystem } from '../systems/BreedingSystem';
import type { PartyEntry } from '../systems/PartySystem';
import { t } from '../systems/i18n';
import { preloadModel } from '../engine3d/GlbModels';

interface EggHatchSceneData {
  parentKey?: string;
  child: PartyEntry;
  destination: 'party' | 'box';
}

interface HatchEngineBridge {
  isRendering(scene: Phaser.Scene): boolean;
  playHatch(scene: Phaser.Scene, profile: { key: string; type1?: string; type2?: string }): boolean;
  stopHatch(scene: Phaser.Scene): void;
}

/**
 * Pure-3D modal hatch cutscene. The volumetric Egg and newborn GLB are rendered
 * inside the existing Three.js overworld renderer while this scene owns the
 * framing, localized copy and input lock without building redundant 2D sprites.
 */
export class EggHatchScene extends Phaser.Scene {
  private parentKey = 'WorldMapScene';
  private child!: PartyEntry;
  private destination: 'party' | 'box' = 'party';
  private hatchStarted = false;
  private ready = false;
  private leaving = false;
  private status!: Phaser.GameObjects.Text;
  private prompt!: Phaser.GameObjects.Text;
  private flash!: Phaser.GameObjects.Rectangle;

  constructor() { super('EggHatchScene'); }

  init(data: EggHatchSceneData): void {
    this.parentKey = data.parentKey ?? 'WorldMapScene';
    this.child = data.child;
    this.destination = data.destination;
    if (data.child && !BreedingSystem.isLegendary(data.child)) {
      preloadModel(data.child.spriteKey);
    }
  }

  create(): void {
    // Hard safety guard: Legendary Pokémon can never hatch from an Egg.
    if (!this.child || BreedingSystem.isLegendary(this.child)) {
      if (this.scene.isPaused(this.parentKey)) this.scene.resume(this.parentKey);
      this.scene.stop();
      return;
    }
    this.scene.bringToTop();
    this.ready = false;
    this.leaving = false;
    this.hatchStarted = false;
    this.ensure3DHatch();

    const w = this.scale.width, h = this.scale.height;
    this.add.rectangle(w / 2, h / 2, w, h, 0x050713, 0.57).setDepth(1);
    this.add.rectangle(w / 2, 0, w, 112, 0x071023, 0.86).setOrigin(0.5, 0).setDepth(2);
    this.add.rectangle(w / 2, h, w, 150, 0x071023, 0.9).setOrigin(0.5, 1).setDepth(2);
    this.add.rectangle(w / 2, 112, Math.min(760, w * 0.72), 2, 0x8ccfff, 0.72).setDepth(3);

    this.flash = this.add.rectangle(w / 2, h / 2, w, h, 0xfff7d2, 0).setDepth(20);
    this.status = this.add.text(w / 2, 54,
      t('What? The Egg is beginning to move!', '어라? 알이 움직이기 시작했다!'), {
        fontSize: '25px', color: '#ffffff', fontStyle: 'bold', align: 'center',
        stroke: '#17213d', strokeThickness: 5, wordWrap: { width: Math.min(980, w - 70) },
      }).setOrigin(0.5).setDepth(30);
    this.prompt = this.add.text(w / 2, h - 46, '', {
      fontSize: '19px', color: '#dcecff', fontStyle: 'bold', align: 'center',
      stroke: '#10172a', strokeThickness: 4,
    }).setOrigin(0.5).setDepth(30);

    this.time.delayedCall(1150, () => {
      this.status.setText(t('Cracks are spreading across the Egg...', '알에 금이 퍼지고 있다...'));
    });
    this.time.delayedCall(2550, () => {
      this.flash.setAlpha(0);
      this.tweens.add({ targets: this.flash, alpha: 0.95, duration: 120, yoyo: true });
    });
    this.time.delayedCall(3380, () => this.onPokemonRevealed());
    this.time.delayedCall(4300, () => {
      this.ready = true;
      this.prompt.setText(t('Tap the screen or press A to continue', '화면을 터치하거나 A 버튼을 눌러 계속'));
      this.tweens.add({ targets: this.prompt, alpha: { from: 0.45, to: 1 }, duration: 650, yoyo: true, repeat: -1 });
    });

    const attemptLeave = () => this.finish();
    this.input.on('pointerdown', attemptLeave);
    this.input.keyboard?.on('keydown-SPACE', attemptLeave);
    this.input.keyboard?.on('keydown-ENTER', attemptLeave);
    this.input.keyboard?.on('keydown-Z', attemptLeave);
    this.input.keyboard?.on('keydown-A', attemptLeave);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      const p = this.parentScene();
      if (p) this.engine3D()?.stopHatch(p);
    });
  }

  update(): void {
    if (!this.hatchStarted) this.ensure3DHatch();
  }

  private ensure3DHatch(): void {
    const parent = this.parentScene();
    const engine = this.engine3D();
    if (parent && engine?.playHatch(parent, {
      key: this.child.spriteKey, type1: this.child.type1, type2: this.child.type2,
    })) {
      this.hatchStarted = true;
    }
  }

  private onPokemonRevealed(): void {
    const name = t(this.child.name, this.child.nameKo || this.child.name, this.child.nameJa || this.child.name);
    const where = this.destination === 'party'
      ? t('It joined your party!', '파티에 합류했다!', 'てもちに 加わった！')
      : t('It was sent to the PC Box.', 'PC 보관함으로 전송되었다.', 'ボックスへ 送られた。');
    this.status.setText(`${t(`${name} hatched from the Egg!`, `알에서 ${name}(이)가 부화했다!`, `タマゴから ${name}が 生まれた！`)}\n${where}`);
  }

  private finish(): void {
    if (!this.ready || this.leaving) return;
    this.leaving = true;
    const parent = this.parentScene();
    if (parent) this.engine3D()?.stopHatch(parent);
    this.cameras.main.fadeOut(260, 0, 0, 0, (_camera: Phaser.Cameras.Scene2D.Camera, progress: number) => {
      if (progress < 1) return;
      if (this.scene.isPaused(this.parentKey)) this.scene.resume(this.parentKey);
      this.scene.stop();
    });
  }

  private parentScene(): Phaser.Scene | null {
    return this.game.scene.getScene(this.parentKey) ?? null;
  }

  private engine3D(): HatchEngineBridge | undefined {
    return (window as unknown as { __pk3d?: HatchEngineBridge }).__pk3d;
  }
}
