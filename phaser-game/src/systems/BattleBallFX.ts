import Phaser from 'phaser';
import { captureSound } from './CaptureSequence';
import type { CaptureState } from '../engine3d/CaptureBall';
import { battlePokemonModelKey } from './BattlePokemonSprite';
import { playPokemonCry } from './PokemonCry';

export type BattleBallKey = 'pokeball' | 'greatball' | 'ultraball' | 'masterball' | string;

interface BallStyle {
  top: number;
  wood: number;
  accent: number;
  clasp: number;
  button: number;
}

const BALL_STYLES: Record<string, BallStyle> = {
  pokeball:   { top: 0xc83a28, wood: 0x9a6538, accent: 0xe0b24c, clasp: 0xdda848, button: 0xfff4d8 },
  greatball:  { top: 0x285ea8, wood: 0x966135, accent: 0xd43f2f, clasp: 0xe2b24e, button: 0xfff4d8 },
  ultraball:  { top: 0x272a33, wood: 0x85552e, accent: 0xe8bc4c, clasp: 0xe8bc4c, button: 0xffe69c },
  masterball: { top: 0x6c358e, wood: 0x7d4c2a, accent: 0xe8b84e, clasp: 0xf0c65a, button: 0xfff6e0 },
  // Team display only: the Ball of a Pokémon that can no longer battle
  fainted:    { top: 0x6a6d74, wood: 0x8b8e95, accent: 0x9a9da4, clasp: 0xa6a9b0, button: 0xc2c4c9 },
};

function styleFor(key: BattleBallKey): BallStyle {
  return BALL_STYLES[String(key).toLowerCase()] ?? BALL_STYLES.pokeball;
}

/** Draw handcrafted Pokémon Legends: Arceus Hisui Wooden & Tumblestone Poké Balls
 *  (carved zelkova wood lower bowl, mineral Tumblestone upper dome, dark iron seam,
 *  forged brass front clasp, and top brass steam-vent chimney). */
export function drawBattleBall(
  g: Phaser.GameObjects.Graphics,
  x: number,
  y: number,
  key: BattleBallKey,
  radius = 11,
  opening = 0,
  tilt = 0,
): void {
  const style = styleFor(key);
  const ballKey = String(key).toLowerCase();
  const r = radius;

  g.clear();
  g.fillStyle(0x120c08, 0.30);
  g.fillEllipse(x + 2, y + r + 3, r * 1.85, r * 0.46);

  if (opening > 0) {
    const split = Math.min(r * 0.92, opening);
    const topY = y - split - r * 0.22;
    const botY = y + split + r * 0.22;
    // Top brass steam chimney + rising white steam plume on open!
    g.fillStyle(style.clasp, 1);
    g.fillRoundedRect(x - r * 0.26, topY - r * 0.78, r * 0.52, r * 0.32, 1.5);
    g.fillStyle(0xfaf5ea, 0.78);
    g.fillCircle(x, topY - r * 1.05, r * 0.28);
    // Tumblestone upper cap
    g.fillStyle(style.top, 1);
    g.fillEllipse(x, topY, r * 2, r * 0.96);
    g.lineStyle(2, 0x1e1a20, 1);
    g.strokeEllipse(x, topY, r * 2, r * 0.96);
    // Carved zelkova wood lower bowl
    g.fillStyle(style.wood, 1);
    g.fillEllipse(x, botY, r * 2, r * 0.96);
    g.lineStyle(2, 0x1e1a20, 1);
    g.strokeEllipse(x, botY, r * 2, r * 0.96);
    // Warm golden Arceus core flash between the shells
    g.fillStyle(0xffe89c, 0.95);
    g.fillCircle(x, y, r * 0.34);
    g.fillStyle(style.button, 1);
    g.fillCircle(x, y, r * 0.20);
    return;
  }

  const lean = Math.sin(tilt) * r * 0.10;

  // Upper half: mineral Tumblestone / Apricorn dome
  g.fillStyle(style.top, 1);
  g.slice(x, y, r, Phaser.Math.DegToRad(180), Phaser.Math.DegToRad(360), false);
  g.fillPath();

  // Lower half: carved zelkova wood bowl + warm grain highlight
  g.fillStyle(style.wood, 1);
  g.slice(x, y, r, Phaser.Math.DegToRad(0), Phaser.Math.DegToRad(180), false);
  g.fillPath();
  g.lineStyle(Math.max(1, r * 0.09), ballKey === 'fainted' ? 0xa2a5ab : 0xba844f, 0.62);
  g.beginPath();
  g.arc(x, y + r * 0.06, r * 0.70, Phaser.Math.DegToRad(24), Phaser.Math.DegToRad(156), false);
  g.strokePath();

  // Type-specific Hisui Tumblestone inlays remain recognisable in flight
  if (ballKey === 'greatball') {
    g.fillStyle(style.accent, 1);
    g.fillTriangle(x - r * 0.80 + lean, y - r * 0.58, x - r * 0.22 + lean, y - r * 0.46, x - r * 0.54 + lean, y - r * 0.08);
    g.fillTriangle(x + r * 0.80 + lean, y - r * 0.58, x + r * 0.22 + lean, y - r * 0.46, x + r * 0.54 + lean, y - r * 0.08);
  } else if (ballKey === 'ultraball') {
    g.fillStyle(style.accent, 1);
    g.fillRect(x - r * 0.16 + lean, y - r * 0.90, r * 0.32, r * 0.76);
    g.fillRect(x - r * 0.74 + lean, y - r * 0.60, r * 0.46, r * 0.22);
    g.fillRect(x + r * 0.28 + lean, y - r * 0.60, r * 0.46, r * 0.22);
  } else if (ballKey === 'masterball') {
    g.fillStyle(0xc83e35, 1);
    g.fillCircle(x - r * 0.54 + lean, y - r * 0.36, r * 0.23);
    g.fillCircle(x + r * 0.54 + lean, y - r * 0.36, r * 0.23);
    g.lineStyle(Math.max(1.4, r * 0.13), style.accent, 1);
    g.strokeCircle(x + lean, y - r * 0.46, r * 0.34);
  }

  // Signature Hisui top brass steam-vent chimney
  const chimX = x + lean * 0.75;
  g.fillStyle(style.clasp, 1);
  g.fillRoundedRect(chimX - r * 0.26, y - r - r * 0.22, r * 0.52, r * 0.26, 1.5);
  g.fillStyle(ballKey === 'fainted' ? 0xb4b7bd : 0xf5cf6e, 1);
  g.fillRect(chimX - r * 0.18, y - r - r * 0.30, r * 0.36, r * 0.10);
  g.fillStyle(0x201c20, 1);
  g.fillRect(chimX - r * 0.10, y - r - r * 0.31, r * 0.20, r * 0.06);

  // Soft watercolor sheen on upper Tumblestone dome
  g.fillStyle(ballKey === 'fainted' ? 0xffffff : 0xffead2, ballKey === 'fainted' ? 0.16 : 0.38);
  g.fillEllipse(x - r * 0.34 + lean * 0.4, y - r * 0.44, r * 0.40, r * 0.24);

  // Dark forged-iron equatorial seam ring + brass clasp & ivory release stud
  g.fillStyle(0x231f24, 1);
  g.fillRect(x - r * 0.96, y - r * 0.13, r * 1.92, r * 0.26);
  g.fillStyle(style.clasp, 1);
  g.fillRoundedRect(x - r * 0.26 + lean * 0.5, y - r * 0.30, r * 0.52, r * 0.60, 2);
  g.lineStyle(1.2, 0x4b3118, 1);
  g.strokeRoundedRect(x - r * 0.26 + lean * 0.5, y - r * 0.30, r * 0.52, r * 0.60, 2);
  g.fillStyle(style.button, 1);
  g.fillCircle(x + lean * 0.5, y + r * 0.08, r * 0.14);

  g.lineStyle(2, 0x1d191e, 1);
  g.strokeCircle(x, y, r);
}

interface SendOutOptions {
  side: 'player' | 'enemy';
  targetX: number;
  targetY: number;
  ballKey?: BattleBallKey;
  duration?: number;
  onComplete?: () => void;
  /** Skip the flat 2D ball graphic — used when the 3D layer has already thrown a
   *  real ball (the Champion's stage routine). The landing burst and the
   *  Pokémon's materialisation still play. */
  skipBall?: boolean;
}

/**
 * Throw a Hisui Poké Ball from the trainer side, vent chimney steam & golden
 * Arceus sparks at the live 3D Pokémon anchor, then materialise the combatant.
 */
export function playBallSendOut(
  scene: Phaser.Scene,
  pokemon: Phaser.GameObjects.Image,
  options: SendOutOptions,
): void {
  const W = scene.scale.width;
  const H = scene.scale.height;
  const ballKey = options.ballKey ?? 'pokeball';
  const startX = options.side === 'player' ? W * 0.1 : W * 0.9;
  const startY = options.side === 'player' ? H * 0.66 : H * 0.2;
  const taggedFitted = Number(pokemon.getData?.('battlePokemonFittedScale'));
  const baseSX = (Number.isFinite(taggedFitted) && taggedFitted > 1e-4)
    ? taggedFitted
    : (Math.abs(pokemon.scaleX) || 1);
  const baseSY = baseSX;
  pokemon.setData?.('battlePokemonFittedScale', baseSX);

  pokemon.setPosition(options.targetX, options.targetY).setVisible(true).setAlpha(0);
  pokemon.setScale(baseSX * 0.16, baseSY * 0.16);

  const target = { target: pokemon, x: options.targetX, y: options.targetY, heightRatio: 0.48 };
  scene.events.emit('pk3d-screen-target', target);
  const endX = target.x;
  const endY = target.y;

  // The 3D stage throws a real Ball that opens in the air; the drawing below is
  // only for when there is no stage to throw it on.
  const show = (state: CaptureState | null): boolean => {
    const ask = { target: pokemon, state, sendOut: true, handled: false };
    scene.events.emit('pk3d-capture', ask);
    return ask.handled;
  };
  const staged = !options.skipBall && show({ stage: 'flight', k: 0, ballKey });
  const plain = !options.skipBall && !staged;
  if (!options.skipBall) captureSound(scene, 'throw');

  const ball = scene.add.graphics().setDepth(28).setData('no3d', true);
  ball.setVisible(plain);
  const flight = { t: 0 };
  if (plain) drawBattleBall(ball, startX, startY, ballKey, 12);

  scene.tweens.add({
    targets: flight,
    t: 1,
    duration: options.skipBall ? 1 : (options.duration ?? 520),
    ease: 'Cubic.easeOut',
    onUpdate: () => {
      const t = flight.t;
      if (staged) { show({ stage: 'flight', k: t, ballKey }); return; }
      const x = Phaser.Math.Linear(startX, endX, t);
      const y = Phaser.Math.Linear(startY, endY, t) - Math.sin(t * Math.PI) * 105;
      if (plain) drawBattleBall(ball, x, y, ballKey, 12, 0, t * Math.PI * 6);
    },
    onComplete: () => {
      if (plain) drawBattleBall(ball, endX, endY, ballKey, 12, 7);
      if (!options.skipBall) captureSound(scene, 'open');
      if (staged) scene.tweens.addCounter({ from: 0, to: 1, duration: 1050, onUpdate: tw => show({ stage: 'release', k: tw.getValue() ?? 0, ballKey }), onComplete: () => show(null) });
      if (!staged) {
      const flash = scene.add.circle(endX, endY, 9, 0xfff0c2, 0.95)
        .setDepth(27).setBlendMode(Phaser.BlendModes.ADD);
      scene.tweens.add({ targets: flash, scale: 6, alpha: 0, duration: 360, onComplete: () => flash.destroy() });
      // Signature Hisui chimney white steam puffs rising vertically
      for (let p = 0; p < 4; p++) {
        const steam = scene.add.circle(endX + (p - 1.5) * 4, endY - 12, 4.5 + (p % 2) * 2, 0xfaf5ea, 0.84)
          .setDepth(29);
        scene.tweens.add({
          targets: steam,
          x: steam.x + (p - 1.5) * 8,
          y: steam.y - 30 - p * 5,
          scale: 2.1,
          alpha: 0,
          duration: 400 + p * 35,
          ease: 'Quad.easeOut',
          onComplete: () => steam.destroy(),
        });
      }
      // Golden Arceus survey sparks
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2;
        const spark = scene.add.circle(endX, endY, i % 2 ? 3 : 2.2, i % 2 ? 0xfff8e6 : 0xf0c252, 0.92)
          .setDepth(29).setBlendMode(Phaser.BlendModes.ADD);
        scene.tweens.add({
          targets: spark,
          x: endX + Math.cos(a) * (34 + (i % 3) * 9),
          y: endY + Math.sin(a) * (27 + (i % 3) * 7),
          alpha: 0,
          duration: 420,
          onComplete: () => spark.destroy(),
        });
      }
      }
      scene.time.delayedCall(staged ? 150 : 90, () => {
        playPokemonCry(scene, battlePokemonModelKey(pokemon) || pokemon.texture.key, 'sendout', {
          isAlpha: Boolean(pokemon.getData?.('battleBossThreat')),
        });
        scene.tweens.add({
          targets: pokemon,
          alpha: 1,
          scaleX: baseSX,
          scaleY: baseSY,
          duration: 340,
          ease: 'Back.easeOut',
          onComplete: () => {
            pokemon.setScale(baseSX, baseSY).setAlpha(1);
            options.onComplete?.();
          },
        });
        scene.tweens.add({ targets: ball, alpha: 0, duration: 180, onComplete: () => ball.destroy() });
      });
    },
  });
}
