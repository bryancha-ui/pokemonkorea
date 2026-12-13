import Phaser from 'phaser';
import { drawNpcBody } from './CharacterSprite';
import { rasterizeGraphics } from '../engine3d/GraphicsRaster';

// ── Procedural trainer-class battle portraits ────────────────────────────────
// Most story trainers (gym leaders, chiefs, Elite Four, villains) have an
// authored portrait in BattlePortraits. Remaining roadside / gauntlet / grunt
// trainers resolve to an age- and role-accurate trainer class sprite or
// procedural figure read directly from the trainer's display name.

interface ClassLook { outfit: number; hair?: number; skin?: number }

const LOOK: Record<string, ClassLook> = {
  bugcatcher: { outfit: 0x8a9a3a, hair: 0x3a2a10 },
  beauty:     { outfit: 0xd94b78, hair: 0x3d2318 },
  ace:        { outfit: 0x3a5aaa },
  gymtrainer: { outfit: 0x2d5ca8 },
  martial:    { outfit: 0xd8dcd8, hair: 0x1c1c22 },
  scholar:    { outfit: 0x384d6b, hair: 0x22262e },
  keeper:     { outfit: 0x3a7a5c },
  fisher:     { outfit: 0x2a6a5a },
  swimmer:    { outfit: 0x30a8c8 },
  hiker:      { outfit: 0x9a6a3a, hair: 0x2a1c10 },
  skier:      { outfit: 0xc0485a },
  sailor:     { outfit: 0x24407a },
  worker:     { outfit: 0xd8a83a, hair: 0x2a1c10 },
  ranger:     { outfit: 0x2f7a4a },
  farmer:     { outfit: 0x8a7a4a },
  diver:      { outfit: 0x1a5a7a },
  scientist:  { outfit: 0xdfe4ea },
  grunt:      { outfit: 0x2a2a34, hair: 0x101014 },
  veteran:    { outfit: 0x556070, hair: 0x9a9a9a },
  youngster:  { outfit: 0x4278b8, hair: 0x2a1e16 },
  generic:    { outfit: 0x3a5aaa },
};

// Ordered keyword → class rules (first match wins). Matches EN + KO + JA names.
const RULES: [RegExp, string][] = [
  [/beauty|미녀|아가씨|lady|아로마|lass|picnicker|피크닉|medium|무녀|hex|오컬트|psychic|초능력|attendant|시종/i, 'beauty'],
  [/bug|벌레/i,                         'bugcatcher'],
  [/boatswain|갑판장|deckhand|항해사|sailor|뱃사람|선원|해적/i, 'sailor'],
  [/engineer|기관사|기술자|mechanic|worker|miner|digger|prospector|labou?rer|광부|인부|제철|용접|발굴/i, 'worker'],
  [/gym\s*tran?i?ner|체육관|coach|코치|performer|공연자|shadow\s*trainer|shade\s*trainer|그림자/i, 'gymtrainer'],
  [/black\s*belt|무도가|태권도|격투가|disciple|제자|수련생/i, 'martial'],
  [/scholar|학자|inspector|어사|도사/i, 'scholar'],
  [/bird\s*keeper|새기르기|새조련사|dragon\s*tamer|드래곤|herder|목동|camper|캠퍼|photographer|사진가|rich\s*boy|도련님/i, 'keeper'],
  [/ace|에이스|엘리트/i,                'ace'],
  [/fisher|angler|낚시|어부|어시/i,     'fisher'],
  [/swimmer|수영/i,                     'swimmer'],
  [/hiker|mountaineer|climber|등산|산악|cliff/i, 'hiker'],
  [/skier|snow|스키|눈/i,               'skier'],
  [/ranger|레인저|지기/i,               'ranger'],
  [/farmer|염부|농부|salt/i,            'farmer'],
  [/diver|잠수/i,                       'diver'],
  [/scientist|researcher|연구|박사/i,   'scientist'],
  [/노스단|team\s*suri|수리단|grunt|admin|간부|단원|병사|보초|정찰|연락|sentry|soldier|officer|sovereign|troop|scout|courier/i, 'grunt'],
  [/veteran|베테랑|노장|elder|어르신/i, 'veteran'],
  [/youngter|youngster|반바지|school\s*kid|학생|아이|소년/i, 'youngster'],
];

/** Classify a trainer into a reusable class from its display name. */
export function classifyTrainerClass(name: string): string {
  const n = name || '';
  for (const [re, cls] of RULES) if (re.test(n)) return cls;
  return 'generic';
}

/** Build (once) and cache the class figure texture; returns its texture key. */
function ensureTrainerClassTexture(scene: Phaser.Scene, cls: string): string {
  const key = `trnclass-${cls}`;
  if (scene.textures.exists(key)) return key;
  const look = LOOK[cls] ?? LOOK.generic;
  const g = scene.make.graphics({ x: 0, y: 0 });
  drawNpcBody(g, look.outfit, { hair: look.hair, skin: look.skin, frame: 0 });
  const image = rasterizeGraphics(g, 5);
  if (image) scene.textures.addCanvas(key, image.canvas);
  g.destroy();
  return key;
}

const CLASS_SPRITE: Record<string, string> = {
  beauty:     'beauty',
  bugcatcher: 'bugcatcher',
  ace:        'acetrainer',
  gymtrainer: 'acetrainer',
  martial:    'veteran',
  scholar:    'scientist',
  keeper:     'pokemonranger',
  fisher:     'fisherman',
  swimmer:    'swimmer',
  diver:      'swimmer',
  hiker:      'hiker',
  skier:      'acetrainer',
  sailor:     'sailor',
  worker:     'worker',
  ranger:     'pokemonranger',
  farmer:     'ruinmaniac',
  scientist:  'scientist',
  grunt:      'galacticgrunt',
  veteran:    'veteran',
  youngster:  'youngster',
  // Adult trainers without a class prefix must never appear as a child ('youngster').
  generic:    'acetrainer',
};

/**
 * A reusable battle portrait for a trainer that has no authored image, keyed by
 * class. Prefers a vendored Pokémon trainer sprite (one per class); falls back
 * to a procedural figure (already generated) if the class has no sprite.
 */
export function trainerClassPortrait(scene: Phaser.Scene, trainerName: string, procedural = false): { key: string; url: string } {
  const cls = classifyTrainerClass(trainerName);
  const sprite = CLASS_SPRITE[cls];
  if (sprite && !procedural) return { key: `trncls-${sprite}`, url: `assets/trainers/${sprite}.png` };
  return { key: ensureTrainerClassTexture(scene, cls), url: '' };
}
