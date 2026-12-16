import Phaser from 'phaser';
import { battle2DSpriteScale } from '../data/SpriteScale';

/** Authoritative species/model identity carried by every battle sprite.
 *
 * Phaser may temporarily need a transparent texture while a large mobile asset
 * finishes loading. The 3D mirror must still know which Pokémon owns that slot
 * instead of mistaking an arbitrary fallback texture for the combatant. */
export const BATTLE_POKEMON_MODEL_KEY = 'battlePokemonModelKey';

/** Authoritative settled 2D scale for a battle sprite before any send-out or
 *  hit tween modifies `scaleX`/`scaleY`. Prevents `BattleMirror` and
 *  `playBallSendOut` from compounding or adopting transient `0.16×` send-out
 *  scales or `2×2` transparent placeholder dimensions. */
export const BATTLE_POKEMON_FITTED_SCALE = 'battlePokemonFittedScale';

const TRANSPARENT_BATTLE_TEXTURE = '__pk-battle-transparent';

function transparentBattleTexture(scene: Phaser.Scene): string {
  if (!scene.textures.exists(TRANSPARENT_BATTLE_TEXTURE)) {
    const texture = scene.textures.createCanvas(TRANSPARENT_BATTLE_TEXTURE, 2, 2);
    if (!texture) throw new Error('Unable to create the neutral battle texture');
    texture.context.clearRect(0, 0, 2, 2);
    texture.refresh();
  }
  return TRANSPARENT_BATTLE_TEXTURE;
}

/** Return the requested texture or a species-neutral transparent placeholder.
 * Never substitute a different Pokémon: that corrupts both the visible sprite
 * and the 3D mirror's species selection on slow mobile loads. */
export function battlePokemonTextureKey(scene: Phaser.Scene, requestedKey: string): string {
  return requestedKey && scene.textures.exists(requestedKey)
    ? requestedKey
    : transparentBattleTexture(scene);
}

/** Atomically update a battle slot's logical Pokémon and its best 2D texture.
 * Returns true when the real 2D texture is available. A registered GLB can
 * still render from the logical key while the placeholder is transparent. */
export function setBattlePokemonSprite(
  scene: Phaser.Scene,
  sprite: Phaser.GameObjects.Image,
  requestedKey: string,
): boolean {
  sprite.setData(BATTLE_POKEMON_MODEL_KEY, requestedKey);
  const actualKey = battlePokemonTextureKey(scene, requestedKey);
  if (sprite.texture.key !== actualKey) sprite.setTexture(actualKey);
  return actualKey === requestedKey;
}

export function battlePokemonModelKey(sprite: Phaser.GameObjects.Image): string {
  const tagged = sprite.getData(BATTLE_POKEMON_MODEL_KEY);
  return typeof tagged === 'string' && tagged ? tagged : sprite.texture.key;
}

/** Deterministically scale a battle sprite from its logical species key while
 *  ignoring the 2×2 neutral placeholder texture, and record the settled scale
 *  so 3D/2D send-out tweens always share one authoritative baseline. */
export function fitBattlePokemonSprite(
  scene: Phaser.Scene,
  sprite: Phaser.GameObjects.Image,
  baseSize: number,
  maxDisplaySize?: number,
): number {
  const modelKey = battlePokemonModelKey(sprite);
  const scaleMult = battle2DSpriteScale(modelKey);
  const desiredExtent = maxDisplaySize !== undefined
    ? Math.min(maxDisplaySize, baseSize * scaleMult)
    : baseSize * scaleMult;
  let sourceExtent = baseSize;
  if (sprite.texture.key !== TRANSPARENT_BATTLE_TEXTURE && scene.textures.exists(sprite.texture.key)) {
    const src = scene.textures.get(sprite.texture.key).getSourceImage() as { width?: number; height?: number } | undefined;
    const dim = Math.max(Number(src?.width) || 0, Number(src?.height) || 0);
    if (dim > 4) sourceExtent = dim;
  } else if (modelKey && scene.textures.exists(modelKey)) {
    const src = scene.textures.get(modelKey).getSourceImage() as { width?: number; height?: number } | undefined;
    const dim = Math.max(Number(src?.width) || 0, Number(src?.height) || 0);
    if (dim > 4) sourceExtent = dim;
  }
  const fittedScale = desiredExtent / Math.max(1, sourceExtent);
  sprite.setScale(fittedScale);
  sprite.setData(BATTLE_POKEMON_FITTED_SCALE, fittedScale);
  return fittedScale;
}
