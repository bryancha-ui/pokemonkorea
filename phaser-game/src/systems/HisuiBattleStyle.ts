import Phaser from 'phaser';
import type { Move, Pokemon } from '../battle/Pokemon';
import {
  canMasterStyle,
  getActiveMoveStyle,
  hisuiGaugeStateFor,
  setActiveMoveStyle,
  styleModifiers,
  tagBattleSpecies,
  type HisuiMoveStyle,
} from '../battle/HisuiStyleState';
import { effectiveBattleSpeed } from './AbilitySystem';
import { HisuiSurveySystem } from './HisuiSurveySystem';
import { t } from './i18n';
import { mobileSafeInsets } from './TouchControls';

export {
  canMasterStyle,
  getActiveMoveStyle,
  setActiveMoveStyle,
  styleModifiers,
  tagBattleSpecies,
  type HisuiMoveStyle,
};

export function hisuiEffectiveActionSpeed(mon: Pokemon, foe: Pokemon): number {
  return effectiveBattleSpeed(mon, foe);
}

/** Record move usage for Onnuri Pokédex Research Tasks at the end of a move in traditional turn-based battle. */
export function commitMoveStyleAfterUse(
  mon: Pokemon,
  scene?: Phaser.Scene,
  moveCategory: 'physical' | 'special' | 'status' = 'physical',
): HisuiMoveStyle {
  const st = hisuiGaugeStateFor(mon);
  st.recoverySpeedMult = 1;
  st.activeStyle = 'normal';

  if (scene) {
    const species = st.speciesId ?? mon.data.id;
    HisuiSurveySystem.recordTask(
      scene.registry,
      species,
      moveCategory === 'physical' ? 'agileUsed' : 'strongUsed',
      1,
      scene,
    );
  }
  return 'normal';
}

export function earnsAgileExtraTurn(
  _attacker: Pokemon,
  _attackerMove: Move,
  _defender: Pokemon,
  _defenderMove: Move | undefined,
  _style: HisuiMoveStyle,
): boolean {
  return false;
}

export function chooseEnemyMoveStyle(
  _enemy: Pokemon,
  _player: Pokemon,
  _move: Move,
  _tier: 'wild' | 'alpha' | 'trainer' | 'boss',
): HisuiMoveStyle {
  return 'normal';
}

export function playHisuiStyleBanner(
  _scene: Phaser.Scene,
  _userSprite: Phaser.GameObjects.Image,
  _userLabel: string,
  _style: HisuiMoveStyle,
): void {
  // Traditional turn-based battle mode — no action-order style cut-ins.
}

export interface HisuiBattleControllerOptions {
  scene: Phaser.Scene;
  getPlayer: () => Pokemon | undefined;
  getEnemy: () => Pokemon | undefined;
  isMoveSelectionActive: () => boolean;
  onStyleChanged?: (style: HisuiMoveStyle) => void;
}

/**
 * Provides free 3D Battle Camera Orbit (`[Q·E]` or drag on upper 3D arena)
 * while keeping battles 100% traditional turn-based (no CTB action-order timeline
 * or extra-turn style bars).
 */
export class HisuiBattleController {
  private cameraHintText!: Phaser.GameObjects.Text;
  private orbitYaw = 0;
  private orbitPitch = 0;
  private dragState?: { id: number; x: number; y: number };
  private keyQ?: Phaser.Input.Keyboard.Key;
  private keyE?: Phaser.Input.Keyboard.Key;

  constructor(private readonly opts: HisuiBattleControllerOptions) {
    const { scene } = opts;
    const safe = mobileSafeInsets(scene.scale.width, scene.scale.height);
    this.cameraHintText = scene.add.text(
      safe.left + 16,
      safe.top + 118,
      t('🎥 Drag / [Q·E] Orbit 3D Arena', '🎥 드래그 / [Q·E] 3D 배틀 시점 회전', '🎥 ドラッグ / [Q·E] 3D視点回転'),
      {
        fontSize: '10.5px',
        color: '#dfd4b8',
        backgroundColor: '#0e182bb8',
        padding: { x: 8, y: 4 },
        fontStyle: 'bold',
      },
    ).setDepth(89).setScrollFactor(0).setData('battleUi2D', true).setData('no3d', true)
      .setInteractive({ useHandCursor: true })
      .on('pointerdown', () => this.resetOrbit());

    if (scene.input.keyboard) {
      this.keyQ = scene.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.Q);
      this.keyE = scene.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.E);
    }

    const onDown = (p: Phaser.Input.Pointer, over: Phaser.GameObjects.GameObject[]) => {
      if (over.length > 0 || p.y > scene.scale.height - 165) return;
      this.dragState = { id: p.id, x: p.x, y: p.y };
    };
    const onMove = (p: Phaser.Input.Pointer) => {
      if (!this.dragState || this.dragState.id !== p.id || !p.isDown) return;
      const dx = p.x - this.dragState.x;
      const dy = p.y - this.dragState.y;
      this.dragState.x = p.x;
      this.dragState.y = p.y;
      this.orbitYaw = Phaser.Math.Clamp(this.orbitYaw - dx * 0.0055, -0.82, 0.82);
      this.orbitPitch = Phaser.Math.Clamp(this.orbitPitch + dy * 0.0032, -0.18, 0.28);
      this.emitOrbit();
    };
    const onUp = () => { this.dragState = undefined; };

    scene.input.on('pointerdown', onDown);
    scene.input.on('pointermove', onMove);
    scene.input.on('pointerup', onUp);

    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      scene.input.off('pointerdown', onDown);
      scene.input.off('pointermove', onMove);
      scene.input.off('pointerup', onUp);
      scene.registry.set('battleCameraOrbitYaw', 0);
      scene.registry.set('battleCameraOrbitPitch', 0);
    });
    void this.cameraHintText;
  }

  get style(): HisuiMoveStyle {
    return 'normal';
  }

  resetStyle(): void {}
  setStyle(_style: HisuiMoveStyle): void {}
  setHoveredMove(_move?: Move): void {}
  prepareMoveStyle(_player: Pokemon, _move: Move): HisuiMoveStyle { return 'normal'; }
  refresh(): void {}
  refreshTimeline(): void {}

  resetOrbit(): void {
    this.orbitYaw = 0;
    this.orbitPitch = 0;
    this.emitOrbit();
  }

  private emitOrbit(): void {
    this.opts.scene.registry.set('battleCameraOrbitYaw', this.orbitYaw);
    this.opts.scene.registry.set('battleCameraOrbitPitch', this.orbitPitch);
  }

  update(dtSec = 0.016): void {
    if (this.keyQ?.isDown) {
      this.orbitYaw = Phaser.Math.Clamp(this.orbitYaw + dtSec * 1.35, -0.82, 0.82);
      this.emitOrbit();
    } else if (this.keyE?.isDown) {
      this.orbitYaw = Phaser.Math.Clamp(this.orbitYaw - dtSec * 1.35, -0.82, 0.82);
      this.emitOrbit();
    }
  }
}
