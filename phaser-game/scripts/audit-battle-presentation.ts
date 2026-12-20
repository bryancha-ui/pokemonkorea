import { existsSync, readFileSync } from 'node:fs';
import {
  battle2DSpriteScale, battle3DHoverAltitude, battle3DSizeScale, companion3DTargetHeight, GARCHOMP_BATTLE_MULTIPLIER, spriteScale,
  MAX_BATTLE_3D_SIZE_SCALE, MAX_COMPANION_3D_HEIGHT,
} from '../src/data/SpriteScale';

const failures: string[] = [];
const expect = (condition: unknown, message: string) => { if (!condition) failures.push(message); };

const moveSfx = readFileSync('src/systems/MoveSfx.ts', 'utf8');
const battleFx = readFileSync('src/systems/BattleFX.ts', 'utf8');
const moveFx3D = readFileSync('src/engine3d/MoveFX3D.ts', 'utf8');
const glbModels = readFileSync('src/engine3d/GlbModels.ts', 'utf8');
const battleMirror = readFileSync('src/engine3d/BattleMirror.ts', 'utf8');
const overworldMirror = readFileSync('src/engine3d/OverworldMirror.ts', 'utf8');
const starterPreview = readFileSync('src/engine3d/StarterPreview3D.ts', 'utf8');
const gymBattle = readFileSync('src/scenes/GymLeaderBattleScene.ts', 'utf8');
const rivalBattle = readFileSync('src/scenes/RivalBattleScene.ts', 'utf8');
const trainerBattle = readFileSync('src/scenes/TrainerBattleScene.ts', 'utf8');
const wildBattle = readFileSync('src/scenes/WildBattleScene.ts', 'utf8');
const battlePokemonSprite = readFileSync('src/systems/BattlePokemonSprite.ts', 'utf8');
const battlePortraits = readFileSync('src/data/BattlePortraits.ts', 'utf8');
const productionUi = readFileSync('src/systems/ProductionUi.ts', 'utf8');
const engine3d = readFileSync('src/engine3d/index.ts', 'utf8');
const seoraePass = readFileSync('src/scenes/SeoraePassScene.ts', 'utf8');
const rangrimMountain = readFileSync('src/scenes/RangrimMountain.ts', 'utf8');
const pokemonLeague = readFileSync('src/scenes/PokemonLeagueScene.ts', 'utf8');
const postBattleRewards = readFileSync('src/systems/PostBattleRewards.ts', 'utf8');
const postBattleRewardScene = readFileSync('src/scenes/PostBattleRewardScene.ts', 'utf8');
const hwangeumIntro2D = readFileSync('src/systems/HwangeumIntro2D.ts', 'utf8');
const championChoreo = readFileSync('src/engine3d/ChampionChoreo.ts', 'utf8');
const main = readFileSync('src/main.ts', 'utf8');
const modelManifest = JSON.parse(readFileSync('public/assets/models3d/manifest.json', 'utf8')) as {
  models?: Array<string | { key: string; rotX?: number; rotY?: number }>;
};

const arenaThemes = readFileSync('src/engine3d/BattleArenaThemes.ts', 'utf8');
expect(arenaThemes.includes('pad.position.set(x, -0.017, z)') && arenaThemes.includes('ring.position.set(x, 0.003, z)')
  && glbModels.includes('function measureLowestFloorY('),
  'battlefield floor pads/rings or GLB floor grounding can occlude lower Pokémon feet');
for (const scene of [trainerBattle, gymBattle, rivalBattle, wildBattle]) {
  expect(scene.includes(".setData('pk3dBackdrop', true)"), 'battle arena has no explicit backdrop tag');
  expect(scene.includes('this.add.rectangle(0, this.H - 120'), 'battle dialogue background is part of the arena');
}

const types = [
  'normal', 'fire', 'water', 'electric', 'grass', 'ice', 'fighting', 'poison', 'ground',
  'flying', 'psychic', 'bug', 'rock', 'ghost', 'dragon', 'dark', 'steel', 'fairy',
];
for (const type of types) {
  expect(new RegExp(`\\n\\s*${type}: \\(`).test(moveSfx), `missing ${type} move sound voice`);
}
expect(battleFx.includes("playMoveSfx(scene, move.type, 'cast')"),
  'move launch/status/charge sound hook is missing');
expect(battleFx.includes("playMoveSfx(scene, move.type, 'impact')"),
  'damaging move impact sound hook is missing');
expect(battleFx.includes("if (move.category === 'status') playMoveSfx"),
  'status moves do not play their elemental sound');
expect(battleFx.includes("if (phase === 'charge') playMoveSfx"),
  'two-turn moves do not play a charge sound');

// Signature move presentation: these must not regress to a generic lunge/orb.
expect(battleMirror.includes("moveKey === 'rock throw' || moveKey === 'rock tomb'")
  && battleMirror.includes('this.fx.rockThrow(') && battleMirror.includes('this.fx.rockTomb('),
  'Rock Throw or Rock Tomb is not routed to its dedicated 3D effect');
expect(moveFx3D.includes('rockThrow(') && moveFx3D.includes('new THREE.DodecahedronGeometry(radius, 1)'),
  'Rock Throw has no single large 3D boulder');
expect(moveFx3D.includes('rockTomb(') && moveFx3D.includes('getRockTombSealTex()'),
  'Rock Tomb has no multi-rock burial and X seal');
expect(moveFx3D.includes("name === 'thunderbolt'") && moveFx3D.includes('private thunderbolt(')
  && battleMirror.includes("'thunderbolt',"),
  'Thunderbolt is not routed to its enlarged timed electric effect');
expect(moveFx3D.includes("name === 'fire blast'") && moveFx3D.includes('private fireBlast(')
  && moveFx3D.includes('Chinese') && moveFx3D.includes('0.62, -0.58'),
  'Fire Blast is not drawn as the requested 大-shaped 3D projectile');
expect(battleFx.includes("moveKey === 'fire blast'") && battleFx.includes('playFireBlast2D(')
  && battleFx.includes('glyph.lineBetween(0, -10, -43, 43)'),
  'Fire Blast 2D fallback lost its 大-shaped projectile');
expect(battleFx.includes("moveKey === 'rock throw'") && battleFx.includes("moveKey === 'rock tomb'")
  && battleFx.includes("moveKey === 'thunderbolt'"),
  'signature move presentation is missing its 2D fallback');
expect(battleFx.includes('thunderbolt: 410') && battleFx.includes("moveKey === 'rock tomb' ? 675 : 505"),
  'signature move damage timing is no longer aligned with its visual contact');

// These three reported species are skinned GLBs without clips. They used to be
// copied with Object3D.clone(), leaving their Skeleton bones parented to the
// cached model at world origin and visually ignoring the enemy battle anchor.
const parseGlbJson = (key: string) => {
  const bytes = readFileSync(`public/assets/models3d/${key}.glb`);
  const jsonLength = bytes.readUInt32LE(12);
  return JSON.parse(bytes.subarray(20, 20 + jsonLength).toString().replace(/\0+$/, '')) as {
    skins?: unknown[];
    animations?: unknown[];
  };
};
for (const [key, name] of [['80', 'Slowbro'], ['475', 'Gallade'], ['445', 'Garchomp']] as const) {
  const json = parseGlbJson(key);
  expect((json.skins?.length ?? 0) > 0 && (json.animations?.length ?? 0) === 0,
    `${name} no longer exercises the skinned-without-clips anchor path`);
}
expect(glbModels.includes("import { clone as skeletonClone }"),
  'SkeletonUtils clone is not imported for skinned battle models');
expect(/skinned\s*\|\|\s*src\.animations\.length\s*\?\s*skeletonClone\(src\.group\)/.test(glbModels),
  'skinned battle models can still share cached skeletons and ignore their battle anchor');
expect(battleMirror.includes("'510': 1.65"),
  'Liepard lost its low-silhouette battle size correction');
expect(battleMirror.includes("'445': (spriteScale('445') / 1.15) * GARCHOMP_BATTLE_MULTIPLIER"),
  'Garchomp lost its 1.5× 3D battle enlargement');
expect(Math.abs(battle2DSpriteScale('enemy-445') - 1.45 * GARCHOMP_BATTLE_MULTIPLIER * 1.1) < 0.0001,
  'Garchomp lost its 1.5× 2D battle enlargement');
expect(battle3DSizeScale('enemy-306', 0.73) === 1.00
  && Math.abs(battle2DSpriteScale('enemy-306') - 1.87 * 1.1) < 0.0001,
  'Aggron lost its requested 1.5× reduction');
expect(battle3DSizeScale('enemy-464', 0.73) === 1.32
  && Math.abs(battle2DSpriteScale('enemy-464') - 1.85 * 1.1) < 0.0001,
  'Rhyperior lost its requested enlarged battle presentation');
expect(battle3DSizeScale('enemy-437', 0.6) === 0.92
  && Math.abs(battle2DSpriteScale('enemy-437') - 1.16 * 1.1) < 0.0001,
  'Bronzong lost its requested trimmed battle presentation');
expect(battle3DSizeScale('enemy-395', 0.6) === 1.12
  && Math.abs(battle2DSpriteScale('enemy-395') - 1.50 * 1.1) < 0.0001
  && companion3DTargetHeight('owned-395', 0.6) === 1.26,
  'Empoleon lost its requested enlarged battle and human-taller companion presentation');
expect(battle3DSizeScale('enemy-waterdeer', 1.18) === 0.68
  && companion3DTargetHeight('owned-waterdeer', 0.92) === 0.68,
  'Waterdeer lost its calibrated 3D battle and enlarged companion scale');
expect(battle3DSizeScale('enemy-635', 0.8) === 1.25
  && battle3DSizeScale('enemy-730', 0.8) === 1.18,
  'Hydreigon or Primarina lost its large-final-evolution battle size');
expect(battle3DSizeScale('dracopaia', 0.9) === 1.30
  && battle2DSpriteScale('dracopaia') >= 1.55 * 1.1,
  'Dracopaia lost its enlarged battle presentation');
expect(battleMirror.includes("'95': 90"),
  'Onix lost its -X to +Z battle-facing correction');
const onix3DProposed = Math.max(1, spriteScale('enemy-95') / 1.15) * 0.6;
expect(spriteScale('enemy-95') === 2.10
  && Math.abs(battle2DSpriteScale('enemy-95') - 2.10 * 1.1) < 0.0001
  && Math.abs(battle3DSizeScale('enemy-95', onix3DProposed) - ((1.50 / 1.15) * 0.6 * 1.4)) < 0.0001,
  'Onix lost its requested 1.4× battle enlargement');
expect(battleMirror.includes("'730': 35"),
  'Primarina lost its three-quarter battle presentation');
const garamPortraitPath = `public/assets/npc/${'노스단 scout garam.png'.normalize('NFC')}`;
expect(existsSync(garamPortraitPath)
  && battlePortraits.includes("'rv-scout':    P('노스단 scout garam.png')")
  && battlePortraits.includes("file.normalize('NFC')"),
  'Scout Garam portrait is missing or requested with the wrong Korean filename normalization');
expect(trainerBattle.includes('prepareTrainerPortrait()')
  && trainerBattle.includes('const fallback = trainerClassPortrait(this, this.trainerName)')
  && trainerBattle.includes('this.preparedTrainerPortrait'),
  'a failed authored trainer portrait can still leave a battle with no trainer visible');
expect(trainerBattle.includes(".setData('battleUi2D', true)")
  && productionUi.includes(".setScrollFactor(0).setData('battleUi2D', true)")
  && engine3d.includes("battle && obj.getData?.('pk3dBackdrop') !== true"),
  'trainer portraits or Pokémon HP cards can still be hidden by the 3D loading guard');
expect(seoraePass.includes('markProceduralCharacter3D(g, {')
  && seoraePass.includes("tr.key === 'pass-yuna' ? 'girl' : 'boy'")
  && rangrimMountain.includes("this.cfg.key === 'RangrimSnowfieldScene'")
  && rangrimMountain.includes('markProceduralCharacter3D(g, {'),
  'snow-field trainers do not have guaranteed visible 3D character replacements');
expect(battleMirror.includes('chattyscream: 30'),
  'Chatty Scream lost its three-quarter battle presentation');
expect(/cameraFacingYaw\(cb\.holder\) \+ battleYawOffset/.test(battleMirror),
  'enemy camera tracking overwrites species-specific battle yaw corrections');
const balchataek = modelManifest.models?.find(entry => typeof entry !== 'string' && entry.key === 'balchataek');
expect(typeof balchataek !== 'string' && balchataek?.rotY === 270,
  'Balchataek no longer faces the shared +Z/front axis');
const doribi = modelManifest.models?.find(entry => typeof entry !== 'string' && entry.key === 'doribi');
expect(typeof doribi !== 'string' && doribi?.rotY === 180,
  'Doribi no longer faces the shared +Z/front axis');
expect(glbModels.includes("const MANIFEST_VERSION = '2026-12-20a'"),
  'the corrected creature orientations can be hidden by a stale browser manifest');
expect(glbModels.includes("key === '83'") && glbModels.includes('mat.alphaTest = 0.25'),
  "Farfetch'd (#83) lost its opaque Body + alpha-cutout Eye/Iris material repair");
const pikachuEntry = modelManifest.models?.find(item => typeof item !== 'string' && item.key === '25');
expect(typeof pikachuEntry !== 'string' && pikachuEntry?.rotX === -90,
  'Pikachu (#25) lost its upright rotX=-90 orientation fix');
for (const [key, rotY] of [
  ['squirrel2', 230], ['trumpetcreeper', 0],
  ['halubang', 90], ['munklift', 80],
] as const) {
  const entry = modelManifest.models?.find(item => typeof item !== 'string' && item.key === key);
  expect(typeof entry !== 'string' && entry?.rotY === rotY,
    `${key} lost its requested presentation-axis correction`);
}
{
  const mpero = modelManifest.models?.find(item => typeof item !== 'string' && item.key === 'mperodactyl');
  expect(typeof mpero !== 'string' && mpero?.rotY === undefined,
    'mperodactyl must keep its native +Z head (a manifest rotY turns it to face the camera / walk sideways)');
}
for (const groundedKey of ['prowlnox', 'prowlrock', 'samdumae', 'thunderon', 'gawlhawk', 'jakdangsae'] as const) {
  expect(battle3DHoverAltitude(groundedKey) === 0,
    `${groundedKey} is still hovering instead of standing grounded on the arena floor`);
}
expect(battleMirror.includes("'350': -34") && battleMirror.includes("'384': -28")
  && battleMirror.includes('squirrel2: 52') && battleMirror.includes('mperodactyl: -40')
  && battleMirror.includes('feldaconda: 58') && battleMirror.includes('feldaconda: -34')
  && glbModels.includes('deformFeldacondaHeadPose(scene)')
  && glbModels.includes('sculptAndCoilRayquaza(scene)'),
  'Milotic/Rayquaza/Soarrel/Mperodactyl/Feldaconda 3D presentation fixes regressed');
// 곡예산양 was remodelled (Higgsfield, 2026-12-20) with both eyes sculpted in, so
// its old paired-eye overlay must stay gone.
expect(!glbModels.includes('__gorcobatEyeRepair')
  && /moranlovebird: \{ pos: \[-0\.372, 0\.280, 0\.700\]/.test(glbModels)
  && glbModels.includes('MISSING_EYE_REPAIRS[key]'),
  'Gorcobat eye overlay returned or Moranlovebird eye repair is missing');
const waterdeerEntry = modelManifest.models?.find(item => typeof item !== 'string' && item.key === 'waterdeer');
expect(typeof waterdeerEntry !== 'string' && waterdeerEntry?.rotY === 78,
  'Waterdeer lost its +Z presentation-axis orientation correction');
expect(/'148': \[\['Tail1', 25\]/.test(glbModels) && glbModels.includes('applySerpentRestPose(scene, key)'),
  'Dragonair/Dratini are balanced on their tail tips again instead of resting their tails on the ground');
expect(battleMirror.includes('moransae: -75'),
  'Moransae lost its side-profile battle presentation');
expect(/ELONGATED_DEPTH_RATIO = 1\.5/.test(battleMirror) && battleMirror.includes('noteBattleExtent(cb.glbKey, loaded.extent)'),
  'long-bodied Pokémon are shown head-on again instead of in three-quarter view');

// Production GLBs must not inherit obsolete enlargement values from old 2D
// artwork. Disguijar is a small stone swift; other intentional giants retain
// relative presence but are capped before they can cover the arena or trainer.
expect(battle3DSizeScale('enemy-disguijar', 1.4) === 0.45,
  'Disguijar lost its small but readable 3D battle presentation');
expect(companion3DTargetHeight('owned-disguijar', 1.2) === 0.26,
  'Disguijar companion lost its requested 2× (0.26) readability size');
expect(battle3DSizeScale('enemy-kingfisher', 1) === 0.68,
  'Kingfisher is still oversized in 3D battles');
expect(companion3DTargetHeight('owned-kingfisher', 0.9) === 0.26,
  'Kingfisher companion lost its requested 50% (0.26) reduction');
expect(companion3DTargetHeight('banderado', 0.9) === 1.24
  && companion3DTargetHeight('daejangseung', 1.2) === 1.30
  && companion3DTargetHeight('liondance', 0.9) === 1.04
  && companion3DTargetHeight('moransae', 0.9) === 1.08
  && companion3DTargetHeight('mperodactyl', 1.2) === 1.42
  && companion3DTargetHeight('noeryong', 1.2) === 1.10
  && battle3DSizeScale('noeryong', 1.2) === 1.01
  && companion3DTargetHeight('palossandx', 1.1) === 1.32
  && battle3DSizeScale('beardiedragon', 0.9) === 1.18
  && companion3DTargetHeight('beardiedragon', 0.8) === 0.96,
  '2D-proportional companion/battle calibration for banderado/daejangseung/liondance/moransae/mperodactyl/noeryong/palossandx/beardiedragon regressed');
expect(companion3DTargetHeight('owned-ottermudang', 0.58) === 0.70,
  'Ottermudang companion lost its requested readability size');
expect(battleMirror.includes('kingfisher: 24')
  && glbModels.includes("key !== 'kingfisher'")
  && glbModels.includes('__kingfisherEyeRepair'),
  'Kingfisher is missing its three-quarter yaw or paired-eye reconstruction repair');
expect(glbModels.includes("key === '35'")
  && glbModels.includes('__clefairyEyeRepair')
  && glbModels.includes('[-0.067, 0.390, 0.199]')
  && glbModels.includes('[0.067, 0.390, 0.199]'),
  'Clefairy is missing its symmetric paired-eye repair');
const sacredPeak = readFileSync('src/scenes/SacredPeakScene.ts', 'utf8');
expect(battle3DSizeScale('oversized-species', 3) === MAX_BATTLE_3D_SIZE_SCALE,
  'oversized 3D battlers are not capped');
expect(battle3DSizeScale('hwanwoong', 2) === 1.44
  && battle2DSpriteScale('hwanwoong') >= 2.05 * 1.1
  && companion3DTargetHeight('hwanwoong', 2) === 2.16
  && battleMirror.includes("glbKey === 'hwanwoong' ? 2.86 : MAX_ENEMY_TOP_WORLD_Y"),
  'Hwanwoong lost its enlarged divine 3D/2D battle or 2× companion stature');
expect(companion3DTargetHeight('oversized-species', 4) === MAX_COMPANION_3D_HEIGHT,
  'oversized 3D companions are not capped');
expect(battle3DSizeScale('ordinary-species', 1) === 1
  && companion3DTargetHeight('ordinary-species', 0.7) === 0.7,
  'ordinary Pokémon sizes are changed by the oversize guard');
expect(wildBattle.includes('this.ballGraphic = undefined;')
  && wildBattle.includes('!this.ballGraphic || !this.ballGraphic.scene || !this.ballGraphic.active')
  && wildBattle.includes(".setDepth(28)")
  && wildBattle.includes(".setData('no3d', true)"),
  'WildBattleScene can reuse a destroyed ballGraphic across consecutive catches (e.g. Sacred Peak → Hwanwoong)');
expect(sacredPeak.includes('this.launchCatch(s.key, s.level, 8)')
  && sacredPeak.includes("this.launchCatch('hwanwoong', 88, 6)"),
  'Sacred Peak Hwanwoong / Poongbaek / Woosa / Woonsa catch rates or Lv 88 finale scale regressed');
const sudoLab = readFileSync('src/scenes/SudoLabScene.ts', 'utf8');
const endingCreditsVideo = readFileSync('src/systems/EndingCreditsVideo.ts', 'utf8');
expect(sacredPeak.includes('warmEndingCreditsMedia()')
  && wildBattle.includes("if (String(wildId) === 'hwanwoong') warmEndingCreditsMedia()")
  && sudoLab.includes("init() {")
  && sudoLab.includes("this.disable3D = !!this.registry.get('finalePartyPending')")
  && !sudoLab.includes('this.load.audio(key, TRACKS[key])')
  && !endingCreditsVideo.includes('scene.add.video(')
  && endingCreditsVideo.includes("document.createElement('video')")
  && engine3d.includes('this.stage.resetWorld()')
  && engine3d.includes('releaseModelGpuResources()'),
  'post-Hwanwoong ending credits reintroduced WebAudio full-MP3 decode stall, 3D mirror spin-up, or WebGL video texture-upload lag');

// getModel() clones scene nodes but shares the cached geometry, materials and
// textures. Mobile keeps only two decoded models, so loading a switch-in used
// to evict the GPU allocations backing an opponent that was still on screen.
// Every persistent owner must pin its cache entry, and global world cleanup
// must leave pinned entries intact.
expect(/if \(\(modelPins\.get\(key\) \?\? 0\) > 0\) continue;/.test(glbModels),
  'global GPU cleanup can still dispose a model that is visible in another owner');
expect(battleMirror.includes('pinnedGlbKey: string | null'),
  'battle combatants do not track which shared model cache entry they own');
expect(battleMirror.includes('pinModel(cb.glbKey)') && battleMirror.includes('unpinModel(cb.pinnedGlbKey)'),
  'battle Pokémon do not hold their shared GPU resources for their full visible lifetime');
expect(battleMirror.includes('pinModel(w.glbKey)') && battleMirror.includes('unpinModel(w.pinnedGlbKey)'),
  'battle trainer model loads can still evict a visible Pokémon');
expect(overworldMirror.includes('pinModel(t.creatureKey)') && overworldMirror.includes('unpinModel(t.pinnedCreatureKey)'),
  'tagged overworld creatures do not hold their shared GPU resources');
expect(overworldMirror.includes('pinModel(profile.key)') && overworldMirror.includes('unpinModel(this.hatchModelKey)'),
  'the hatch model is not protected while its cutscene is visible');
expect(starterPreview.includes('pinModel(this.currentKey)') && starterPreview.includes('unpinModel(this.pinnedModelKey)'),
  'starter preview models are not protected while visible');

// Every battle type must hand a fainted player's replacement choice back to
// the player. The final `false` makes this a forced, non-cancellable selection
// while still exposing all healthy bench slots on desktop and mobile.
for (const [name, source] of [
  ['gym leader', gymBattle], ['rival', rivalBattle],
  ['trainer', trainerBattle], ['wild', wildBattle],
] as const) {
  expect(source.includes("this.typeDialog('Choose your next Pokémon!')"),
    `${name} battles do not prompt for a replacement after a faint`);
  expect(/openSwitchPanel\(this, this\.activeSlot, \(\) => \{\}, \(idx\) => this\.sendInChosen\(idx\), false\)/.test(source),
    `${name} battles can still auto-select the next healthy Pokémon`);
}

// Slow mobile decoding/loading must never substitute a completely different
// Pokémon. Keep the battle slot's logical identity separate from its temporary
// Phaser texture so the Three.js mirror can still select the correct GLB.
expect(battlePokemonSprite.includes("const TRANSPARENT_BATTLE_TEXTURE = '__pk-battle-transparent'"),
  'battle sprites have no species-neutral loading placeholder');
expect(battlePokemonSprite.includes('sprite.setData(BATTLE_POKEMON_MODEL_KEY, requestedKey)'),
  'battle sprites do not retain their authoritative logical species key');
expect(battleMirror.includes('battlePokemonModelKey(im)') && battleMirror.includes('combatantSignature(im)'),
  'the 3D battle mirror can still infer species solely from a temporary 2D texture');
for (const [name, source] of [
  ['gym leader', gymBattle], ['rival', rivalBattle],
  ['trainer', trainerBattle], ['wild', wildBattle],
] as const) {
  expect(source.includes('battlePokemonTextureKey') && source.includes('setBattlePokemonSprite'),
    `${name} battles do not use the species-safe sprite path`);
}
expect(!trainerBattle.includes("textures.exists(teKey) ? teKey : pKey")
  && !trainerBattle.includes("textures.exists(teKey) ? teKey : 'vipour'")
  && !trainerBattle.includes("registry.set('_teKey'"),
  'trainer battles can still replace an unloaded opponent or reuse a stale opponent texture key');
expect(!wildBattle.includes("textures.exists(wKey) ? wKey : 'disguijar'"),
  'wild battles can still display Disguijar when the requested species is loading');
expect(!gymBattle.includes("this.add.image(900, 100, 'corrpanda')"),
  'gym battles can still display Corrpanda before the active opponent texture resolves');

// Champion Hwangeum's opening team member is Kkaakdang. Its authored 2D and
// 3D assets must both remain packaged so mobile never has to fall back.
expect(pokemonLeague.includes("custom: 'kkaakdang'"),
  "Champion Hwangeum's Kkaakdang is missing from the league roster");
expect(existsSync('public/assets/dex/kkaakdang.png'),
  "Champion Hwangeum's Kkaakdang 2D asset is missing");
expect(existsSync('public/assets/models3d/kkaakdang.glb'),
  "Champion Hwangeum's Kkaakdang 3D asset is missing");
expect(!hwangeumIntro2D.includes('swayTick')
  && !hwangeumIntro2D.includes('Phaser.Scenes.Events.UPDATE')
  && !hwangeumIntro2D.includes('dissolve('),
  "Champion Hwangeum's 2D intro reintroduced per-frame sway or overlapping dissolves");
expect(hwangeumIntro2D.includes('{ key: HWANGEUM_FRAMES.dance1, hold: 600 }')
  && hwangeumIntro2D.includes('{ key: HWANGEUM_FRAMES.dance4, hold: 600 }')
  && hwangeumIntro2D.includes('const beats = [...DANCE, ...THROW]'),
  "Champion Hwangeum's fixed-foot two-gesture intro was replaced by rapid dance cuts");
expect(championChoreo.includes('fixed feet, no hops or spins')
  && !championChoreo.includes('pose.hop = (pose.hop ?? 0)'),
  "Champion Hwangeum's 3D fallback reintroduced continuous hopping");
expect(!battleMirror.includes('w.mixer?.update(dt)')
  && !battleMirror.includes('this.rig.addShake(0.35)'),
  "Champion Hwangeum's intro reintroduced GLB root motion or camera shake");

// Badges and TMs used to be presented while the battle UI was still active.
// Both the bespoke Shadow Gym battle and the shared leader battle flow must
// defer their ceremony until the authored return map is visible.
for (const [name, source] of [
  ['shadow gym', gymBattle], ['shared gym leader', trainerBattle],
] as const) {
  expect(source.includes('queuePostBattleReward(this.registry'),
    `${name} does not queue its badge/TM for post-battle presentation`);
  expect(!source.includes('showRewardCeremony'),
    `${name} can still present a badge before its battle scene closes`);
}
expect(postBattleRewards.includes("scene.scene.key === pending.returnScene")
  && postBattleRewards.includes("game.scene.run('PostBattleRewardScene'"),
  'post-battle rewards can launch before the exact return map is active');
expect(postBattleRewardScene.includes('this.scene.pause(this.parentKey)')
  && postBattleRewardScene.includes('showRewardCeremony(this')
  && postBattleRewardScene.includes('this.resumeParent()'),
  'the return map is not safely paused for the complete badge/TM presentation');
expect(postBattleRewardScene.includes('Received TM')
  && postBattleRewardScene.includes('sfxItemGet(this)'),
  'the post-battle TM delivery panel or its item fanfare is missing');
expect(main.includes('PostBattleRewardScene, ...deferredSceneTypes')
  && main.includes('installPostBattleRewards(game)'),
  'the post-battle reward scene is not registered and globally installed');

console.log(JSON.stringify({
  moveTypesChecked: types.length,
  signatureMoveEffectsChecked: 3,
  anchoredSpeciesChecked: 3,
  speciesPresentationFixesChecked: 4,
  garchompBattleScaleChecks: 2,
  modelSizePoliciesChecked: 7,
  sharedModelOwnersChecked: 5,
  forcedReplacementFlowsChecked: 4,
  speciesSafeBattleFlowsChecked: 4,
  championKkaakdangAssetsChecked: 2,
  championIntroStabilityChecks: 4,
  postBattleRewardFlowsChecked: 2,
  failures,
}, null, 2));
if (failures.length) process.exitCode = 1;
