import Phaser from 'phaser';
import type { Pokemon } from '../battle/Pokemon';
import { drawBattleBall } from './BattleBallFX';
import { PartySystem } from './PartySystem';
import { PROD_UI, type BattleHud } from './ProductionUi';

const RADIUS = 11, GAP = 29, HEIGHT = 34, PAD = 13;
/** Let the HP bar finish draining before the ball goes grey. */
const FAINT_DELAY_MS = 750;

/** Live team state per battle, for anything that cares who is still standing. */
export const BATTLE_TEAMS = new WeakMap<Phaser.Scene, { player?: () => boolean[]; enemy?: () => boolean[] }>();

/**
 * A trainer's team at a glance: one Ball per Pokémon, grey once it has fainted.
 * The strip hangs under the opponent's HP card and sits on top of the player's,
 * and follows that card's position, fade and visibility.
 */
export class BattleTeamBalls {
  private readonly strip: Phaser.GameObjects.Container;
  private readonly panel: Phaser.GameObjects.Graphics;
  private balls: { g: Phaser.GameObjects.Graphics; fainted: boolean; since: number }[] = [];

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly hud: BattleHud,
    private readonly side: 'player' | 'enemy',
    /** true = fainted, in team order. */
    private readonly team: () => boolean[],
  ) {
    const cardX = hud.nameText.x - 17, cardY = hud.nameText.y - 9;
    this.strip = scene.add.container(cardX, side === 'enemy' ? cardY + 96 + 5 : cardY - HEIGHT - 5)
      .setDepth(91).setScrollFactor(0).setData('battleUi2D', true);
    this.panel = scene.add.graphics();
    this.strip.add(this.panel);
    // The card moves everything in this list when the screen is resized.
    hud.objects.push(this.strip);
    BATTLE_TEAMS.set(scene, { ...BATTLE_TEAMS.get(scene), [side]: team });
    scene.events.once('shutdown', () => BATTLE_TEAMS.delete(scene));
    this.sync();
  }

  /** Call every frame. */
  sync(): void {
    // Battle scenes are reused; until the new HUD exists this may be last battle's strip.
    if (!this.strip.scene || !this.hud.nameText.scene) return;
    this.strip.setVisible(this.hud.nameText.visible).setAlpha(this.hud.nameText.alpha);
    const team = this.team(), now = this.scene.time.now;
    if (team.length !== this.balls.length) this.build(team);
    team.forEach((fainted, i) => {
      const ball = this.balls[i];
      if (fainted === ball.fainted) { ball.since = 0; return; }
      // An opponent's fainted Pokémon never comes back, even while the next one loads.
      if (!fainted && this.side === 'enemy') return;
      if (fainted) {
        if (!ball.since) ball.since = now;
        if (now - ball.since < FAINT_DELAY_MS) return;
      }
      ball.fainted = fainted;
      ball.since = 0;
      this.paint(ball.g, fainted);
      this.scene.tweens.add({ targets: ball.g, scale: { from: 1.5, to: 1 }, duration: 320, ease: 'Back.easeOut' });
    });
  }

  private build(team: boolean[]): void {
    this.balls.forEach(({ g }) => g.destroy());
    const width = PAD * 2 + RADIUS * 2 + GAP * Math.max(0, team.length - 1);
    // Line up with the outer edge of the card on each side
    const left = this.side === 'enemy' ? 0 : this.hud.hpWidth + 32 - width;
    this.panel.clear();
    if (team.length) {
      this.panel.fillStyle(PROD_UI.ink, 0.86).fillRoundedRect(left, 0, width, HEIGHT, HEIGHT / 2);
      this.panel.lineStyle(1.2, PROD_UI.gold, 0.7).strokeRoundedRect(left, 0, width, HEIGHT, HEIGHT / 2);
    }
    this.balls = team.map((fainted, i) => {
      const g = this.scene.add.graphics().setPosition(left + PAD + RADIUS + i * GAP, HEIGHT / 2 + 1);
      this.paint(g, fainted);
      this.strip.add(g);
      return { g, fainted, since: 0 };
    });
  }

  private paint(g: Phaser.GameObjects.Graphics, fainted: boolean): void {
    drawBattleBall(g, 0, 0, fainted ? 'fainted' : 'pokeball', RADIUS);
    g.setAlpha(fainted ? 0.8 : 1);
  }
}

/** The player's party, with the battling Pokémon read live rather than from the save. */
export function partyBalls(scene: Phaser.Scene, active: () => { slot: number; mon?: Pokemon }): () => boolean[] {
  let raw: unknown, stored: boolean[] = [];
  return () => {
    const next = scene.registry.get('party');
    if (next !== raw) {
      raw = next;
      stored = PartySystem.get(scene.registry).map(entry => entry.hp <= 0);
    }
    const { slot, mon } = active();
    return stored.map((fainted, i) => (i === slot && mon ? mon.hp <= 0 : fainted));
  };
}
