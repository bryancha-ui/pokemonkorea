import Phaser from 'phaser';
import { customForm } from '../data/CustomBattle';
import { findForm } from '../data/StarterData';
import { fetchPokemon } from '../data/PokeAPI';
import { modelLoadStatus } from '../engine3d/GlbModels';
import { PartySystem, type PartyEntry } from './PartySystem';

/**
 * Dev-only `?test=battle-gallery` fixture: stages any species as BOTH the wild
 * opponent and the player's lead in a real WildBattleScene, so the 3D battle
 * mirror's size / yaw / headroom rules can be screenshotted for every model.
 *
 *   await window.__battleGallery('woonsa')   // or '706'
 *   window.__battleGalleryState()            // { state, model }
 */
export function installBattleGallery(game: Phaser.Game): void {
  const w = window as unknown as Record<string, unknown>;
  let current = '';
  let sceneKey = 'WildBattleScene';
  w.__battleGallery = async (key: string, level = 50, speed = 1): Promise<void> => {
    const reg = game.registry;
    const numeric = /^\d+$/.test(key);
    let lead: PartyEntry;
    const starter = numeric ? undefined : findForm(key);
    if (starter) {
      // Starter lines can't spawn wild, so stage them in the rival battle.
      lead = {
        name: starter.data.name, level, hp: 200, maxHp: 200, type1: starter.data.type1, type2: starter.data.type2,
        spriteKey: key, spriteUrl: starter.data.spriteUrl, isCustom: true,
        moves: ['Tackle'], exp: 0,
      };
    } else if (numeric) {
      const d = await fetchPokemon(Number(key));
      lead = {
        name: d.name, level, hp: 200, maxHp: 200, type1: d.type1, type2: d.type2,
        spriteKey: `wild-${key}`, spriteUrl: d.spriteUrl, isCustom: false,
        moves: ['Tackle'], exp: 0,
      };
    } else {
      const f = customForm(key);
      if (!f) throw new Error(`unknown custom species: ${key}`);
      lead = {
        name: f.data.name, level, hp: 200, maxHp: 200, type1: f.data.type1, type2: f.data.type2,
        spriteKey: key, spriteUrl: f.data.spriteUrl, isCustom: true,
        moves: f.moves.map(m => m.name), exp: 0,
      };
    }
    current = key;
    reg.set('sceneFlowTest', true);
    reg.set('box', '[]');
    PartySystem.set(reg, [lead]);
    reg.set('starterKey', key);
    reg.set('starterLevel', level);
    reg.set('starterExp', 0);
    reg.set('rivalKey', key);
    reg.set('rivalIntroSeen', true);
    reg.set('wildId', numeric ? Number(key) : key);
    reg.set('wildLevel', level);
    reg.set('wildCustom', !numeric);
    reg.set('wildCatchRate', 45);
    reg.set('wildReturnScene', 'WorldMapScene');
    sceneKey = starter ? 'RivalBattleScene' : 'WildBattleScene';
    for (const k of ['TitleScene', 'WildBattleScene', 'RivalBattleScene']) if (game.scene.isActive(k)) game.scene.stop(k);
    game.scene.start(sceneKey);
    if (speed > 1) {
      const sc = game.scene.getScene(sceneKey);
      sc.events.once(Phaser.Scenes.Events.CREATE, () => {
        sc.tweens.timeScale = speed;
        sc.time.timeScale = speed;
      });
    }
  };
  /** Same species roster as the overworld walking companion: the lead swaps
   *  in place (the companion polls the party), so only the first call loads
   *  Waterfall City. */
  w.__companionGallery = async (key: string): Promise<void> => {
    const reg = game.registry;
    const numeric = /^\d+$/.test(key);
    const starter = numeric ? undefined : findForm(key);
    let lead: PartyEntry;
    if (numeric) {
      const d = await fetchPokemon(Number(key));
      lead = { name: d.name, level: 50, hp: 200, maxHp: 200, type1: d.type1, type2: d.type2,
        spriteKey: `wild-${key}`, spriteUrl: d.spriteUrl, isCustom: false, moves: ['Tackle'], exp: 0 };
    } else {
      const data = starter?.data ?? customForm(key)?.data;
      if (!data) throw new Error(`unknown custom species: ${key}`);
      lead = { name: data.name, level: 50, hp: 200, maxHp: 200, type1: data.type1, type2: data.type2,
        spriteKey: key, spriteUrl: data.spriteUrl, isCustom: true, moves: ['Tackle'], exp: 0 };
    }
    current = key;
    reg.set('sceneFlowTest', true);
    PartySystem.set(reg, [lead]);
    reg.set('starterKey', key);
    if (!game.scene.isActive('WorldMapScene')) {
      for (const k of ['TitleScene', 'WildBattleScene', 'RivalBattleScene']) if (game.scene.isActive(k)) game.scene.stop(k);
      reg.set('starterChosen', true);
      reg.set('rivalBattleDone', true);
      reg.set('hasRunningShoes', true);
      sceneKey = 'WorldMapScene';
      game.scene.start('WorldMapScene');
    }
  };
  w.__battleGalleryState = () => {
    const s = game.scene.getScene(sceneKey) as unknown as { state?: string } | null;
    return {
      key: current,
      scene: sceneKey,
      active: game.scene.isActive(sceneKey),
      state: s?.state ?? null,
      model: current ? modelLoadStatus(current) : null,
    };
  };
}
