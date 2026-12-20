import Phaser from 'phaser';
import { t, tr, speakerName } from '../systems/i18n';
import { playBgm } from '../systems/Music';
import { vanishesAfterDefeat } from '../data/Villains';
import { drawTrainerBody, markProceduralCharacter3D, playerDesign } from '../data/CharacterSprite';
import { DialogBox } from '../ui/DialogBox';
import { SaveManager } from '../utils/SaveManager';
import { maybeLaunchEvolution } from '../systems/EvolutionSystem';
import { EncounterEntry, pickEncounter, randomLevel } from '../data/CustomPokemon';
import { isTouchDevice, MOBILE_ACTION_EVENT } from '../systems/TouchControls';

// ── Dolmoe Mine ──────────────────────────────────────────────────────────────
// The quarry tunnels bore up through the mountain from Dolmoe City toward the
// snowline. A realistic bidirectional 3D steel-rail mine-cart ride connects the
// lower shaft (row 34) and upper shaft (row 24), a collapsed tunnel forces a
// west detour, and rock/ground/steel Pokémon (with ice near the top) roam.

const T = { FLOOR: 0, WALL: 1, ORE: 2, RUBBLE: 3, RAIL: 4, CART: 5 } as const;
type Tile = typeof T[keyof typeof T];
const TILE = 32, COLS = 20, ROWS = 44;
const RAIL_COL = 10;
const RAIL_NORTH_ROW = 24;
const RAIL_SOUTH_ROW = 34;

const COLORS: Record<Tile, number> = {
  [T.FLOOR]: 0x4a4038, [T.WALL]: 0x2a2420, [T.ORE]: 0x5a5262, [T.RUBBLE]: 0x3a322a, [T.RAIL]: 0x5a4a38, [T.CART]: 0x6a5a44,
};
const SOLID = new Set<Tile>([T.WALL, T.ORE, T.RUBBLE]);
const ENCOUNTER = new Set<Tile>([T.FLOOR]);

const MINE_ENCOUNTERS: EncounterEntry[] = [
  { id: 'crystbeetle',  weight: 14, minLevel: 43, maxLevel: 46, isCustom: true,  catchRate: 180 }, // Bug/Rock
  { id: 'silicutis',    weight: 13, minLevel: 43, maxLevel: 46, isCustom: true,  catchRate: 165 }, // Steel/Bug quarry
  { id: 'groundzoome',  weight: 12, minLevel: 43, maxLevel: 46, isCustom: true,  catchRate: 190 }, // Ground/Ghost
  { id: 'groundzomber', weight:  9, minLevel: 45, maxLevel: 47, isCustom: true,  catchRate: 120 }, // Ground/Ghost evolved
  { id: 'nosepassx',    weight: 11, minLevel: 43, maxLevel: 45, isCustom: true,  catchRate: 190 }, // Rock/Psychic
  { id: 'oribioass',    weight:  9, minLevel: 45, maxLevel: 47, isCustom: true,  catchRate: 120 }, // Rock/Psychic evolved
  { id: 'dracoelido',   weight:  3, minLevel: 45, maxLevel: 47, isCustom: true,  catchRate: 95  }, // Rock/Dragon fossil strata
  { id: 'babymammoth',  weight:  8, minLevel: 45, maxLevel: 46, isCustom: true,  catchRate: 200 }, // Ice — near snowline
  { id: 95,  weight: 8, minLevel: 43, maxLevel: 46, isCustom: false, catchRate: 200 }, // Onix
  { id: 305, weight: 8, minLevel: 44, maxLevel: 46, isCustom: false, catchRate: 150 }, // Lairon
];

function buildMap(): Tile[][] {
  const m: Tile[][] = Array.from({ length: ROWS }, () => Array(COLS).fill(T.WALL) as Tile[]);
  const fill = (r1: number, r2: number, c1: number, c2: number, t: Tile) => {
    for (let r = r1; r < r2; r++) for (let c = c1; c < c2; c++)
      if (r >= 0 && r < ROWS && c >= 0 && c < COLS) m[r][c] = t;
  };
  // Carve the main galleries (floor) — an open mine with rock pillars.
  fill(1, ROWS - 1, 2, COLS - 2, T.FLOOR);
  // Rock pillars / ore veins
  for (const [r, c] of [[6,5],[6,13],[12,8],[12,11],[28,5],[28,14],[36,7],[36,12]] as [number,number][]) m[r][c] = T.ORE;
  for (const [r, c] of [[9,4],[16,15],[25,4],[33,15],[40,5],[8,15]] as [number,number][]) m[r][c] = T.ORE;

  // ── Collapsed tunnel (row 20-21): rubble seals the centre; detour west (cols 2-4). ──
  fill(20, 22, 5, COLS - 2, T.RUBBLE);
  fill(20, 22, 2, 5, T.FLOOR);   // the open west detour
  fill(16, 22, 2, 4, T.FLOOR);   // a short west gallery leading into the detour

  // ── Mine-cart rail shaft: continuous railbed from row 24 to row 34.
  //    The live 3D track & animated ore cart are spawned dynamically so no ghost
  //    2D cart decal remains painted behind when the cart rolls away.
  for (let r = RAIL_NORTH_ROW; r <= RAIL_SOUTH_ROW; r++) m[r][RAIL_COL] = T.RAIL;

  // Entrance (south) & exit (north) corridors — carved through to the very edges
  fill(ROWS - 4, ROWS, 9, 11, T.FLOOR);
  fill(0, 4, 9, 11, T.FLOOR);
  return m;
}

interface MineTrainer {
  key: string; name: string; label: string; col: number; row: number; color: number;
  line: string; pokemon: string; expPool: number;
}

export class DolmoeMineScene extends Phaser.Scene {
  readonly terrainTiles3D = T;
  private map!: Tile[][];
  /** A mine: force cave-floor treatment so the dark floor stays walkable ground
   *  and its walls stay low, instead of tall tiles that hide the player. */
  public caveFloorHint = true;
  /** Dynamic 3D track + animated mine cart replace the old static prop. */
  public propPlots: import('../engine3d/TerrainBuilder').PropPlot[] = [];
  private playerG!: Phaser.GameObjects.Graphics;
  private railTrackG!: Phaser.GameObjects.Graphics;
  private mineCartG!: Phaser.GameObjects.Graphics;
  private cartPrompt!: Phaser.GameObjects.Text;
  private cursors!: Phaser.Types.Input.Keyboard.CursorKeys;
  private wasd!: Record<string, Phaser.Input.Keyboard.Key>;
  private shiftKey!: Phaser.Input.Keyboard.Key;
  private spaceKey!: Phaser.Input.Keyboard.Key;
  private zKey!: Phaser.Input.Keyboard.Key;
  private dialog!: DialogBox;
  private px = 10 * TILE + 16;
  private py = (ROWS - 2) * TILE + 16;
  private facing = 1; private walkFrame = 0; private walkTimer = 0;
  private cutsceneActive = false;
  private ridingCart = false;
  private lastDialogAdvanceAt = -Infinity;
  private cartReboardReadyAt = 0;
  private requireActionRelease = false;
  private cartRow: number = RAIL_SOUTH_ROW;
  private cartWheelPhase = 0;
  private mobileActionQueued = false;
  private spawnGuard = false;
  private spawnPx = 0; private spawnPy = 0;
  private steps = 0; private nextEnc = 10;
  private readonly SPEED = 120; private readonly RUN = 250;

  private readonly TRAINERS: MineTrainer[] = [
    { key: 'mine-gapdol', name: 'Miner Gapdol', label: 'Miner', col: 4, row: 32, color: 0x8a6a3a,
      line: "Forty years down these shafts. My Pokémon know every seam of rock. You?",
      pokemon: JSON.stringify([{ id: 0, level: 44, custom: 'crystbeetle' }, { id: 0, level: 45, custom: 'oribioass' }, { id: 95, level: 45 }]), expPool: 1180 },
    { key: 'mine-sunny', name: 'Prospector Sunny', label: 'Pro-\nspector', col: 15, row: 27, color: 0x9a9aa8,
      line: "Steel in the vein, steel in my team. Try to dent it.",
      pokemon: JSON.stringify([{ id: 0, level: 44, custom: 'silicutis' }, { id: 0, level: 45, custom: 'zoltile' }, { id: 82, level: 46 }]), expPool: 1220 },
    { key: 'mine-baru', name: 'Digger Baru', label: 'Digger', col: 3, row: 12, color: 0x7a5a3a,
      line: "You came up through the cave-in? Then you're tougher than the last three. Let's see.",
      pokemon: JSON.stringify([{ id: 0, level: 45, custom: 'groundzoome' }, { id: 0, level: 46, custom: 'groundzomber' }, { id: 51, level: 46 }]), expPool: 1260 },
  ];

  constructor() { super('DolmoeMineScene'); }

  private endCutsceneWithInputGuard(cooldownMs = 550): void {
    this.ridingCart = false;
    this.cutsceneActive = false;
    this.mobileActionQueued = false;
    this.requireActionRelease = true;
    this.cartReboardReadyAt = Math.max(this.cartReboardReadyAt, performance.now() + cooldownMs);
    this.spaceKey?.reset();
    this.zKey?.reset();
  }

  private advanceActiveDialog(): void {
    if (this.ridingCart || !this.dialog?.isOpen()) return;
    const now = performance.now();
    if (now - this.lastDialogAdvanceAt < 120) return;
    this.lastDialogAdvanceAt = now;
    this.dialog.advance();
  }

  private readonly onMobileAction = () => {
    if (!this.sys.isActive()) return;
    if (this.cutsceneActive) {
      this.mobileActionQueued = false;
      this.cartReboardReadyAt = Math.max(this.cartReboardReadyAt, performance.now() + 550);
      this.spaceKey?.reset();
      this.advanceActiveDialog();
      return;
    }
    if (this.requireActionRelease || performance.now() < this.cartReboardReadyAt) return;
    this.mobileActionQueued = true;
  };

  create() {
    playBgm(this, 'dolmoemine');
    this.cutsceneActive = false;
    this.ridingCart = false;
    this.mobileActionQueued = false;
    this.requireActionRelease = false;
    this.cartReboardReadyAt = 0;
    this.walkFrame = 0; this.walkTimer = 0; this.steps = 0;
    this.input.keyboard?.resetKeys();
    this.px = 10 * TILE + 16; this.py = (ROWS - 4) * TILE + 16;
    const rx = this.registry.get('dolmoeMineReturnX') as number | undefined;
    const ry = this.registry.get('dolmoeMineReturnY') as number | undefined;
    if (rx !== undefined) { this.px = rx; this.py = ry as number; }
    this.registry.remove('dolmoeMineReturnX'); this.registry.remove('dolmoeMineReturnY');

    // Park the cart near whichever half of the mine the player entered or last left it at
    const savedCartRow = this.registry.get('dolmoeCartRow') as number | undefined;
    if (savedCartRow === RAIL_NORTH_ROW || savedCartRow === RAIL_SOUTH_ROW) {
      this.cartRow = savedCartRow;
    } else {
      this.cartRow = this.py < 27 * TILE ? RAIL_NORTH_ROW : RAIL_SOUTH_ROW;
    }

    this.spawnPx = this.px; this.spawnPy = this.py;
    this.spawnGuard = true;
    this.time.delayedCall(500, () => { this.spawnGuard = false; });

    this.map = buildMap();
    this.drawMap();
    this.createMineRailAndCart();
    this.drawTrainers();
    this.createPlayer();
    this.setupCamera();
    this.setupInput();
    this.createUI();

    window.addEventListener(MOBILE_ACTION_EVENT, this.onMobileAction);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      window.removeEventListener(MOBILE_ACTION_EVENT, this.onMobileAction);
    });

    this.cameras.main.fadeIn(400);
    SaveManager.save(this.registry, this.px, this.py, 'DolmoeMineScene');

    if (!this.registry.get('dolmoeMineSeen')) {
      this.registry.set('dolmoeMineSeen', true);
      this.time.delayedCall(500, () => {
        this.cutsceneActive = true;
        this.dialog.show([
          'You step into the Dolmoe Mine — cold air, dripping stone, the clink of picks far below.',
          'A cave-in has sealed the main shaft ahead; the miners say the old cart rail still runs. Ride it up, then detour past the rubble to reach the snow.',
        ], () => { this.endCutsceneWithInputGuard(500); });
      });
    } else {
      this.time.delayedCall(300, () => maybeLaunchEvolution(this));
    }
  }

  // ── Map & 3D Mine-Cart Track ─────────────────────────────────────────────
  private drawMap() {
    const g = this.make.graphics({ x: 0, y: 0 });
    for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
      const tile = this.map[r][c];
      g.fillStyle(COLORS[tile], 1); g.fillRect(c * TILE, r * TILE, TILE, TILE);
      if (tile === T.WALL)   { g.fillStyle(0x1e1a16); g.fillRect(c*TILE+2, r*TILE+2, TILE-4, TILE-4); }
      if (tile === T.ORE)    { g.fillStyle(0x8ad0ff, 0.7); g.fillRect(c*TILE+8, r*TILE+8, 6, 6); g.fillRect(c*TILE+18, r*TILE+16, 5, 5); }
      if (tile === T.RUBBLE) { g.fillStyle(0x2a241c); g.fillTriangle(c*TILE+16, r*TILE+4, c*TILE+4, r*TILE+28, c*TILE+28, r*TILE+28); }
      if (tile === T.RAIL)   { g.fillStyle(0x3a2e22); g.fillRect(c*TILE+8, r*TILE, 3, TILE); g.fillRect(c*TILE+21, r*TILE, 3, TILE); for (let i=0;i<3;i++) g.fillRect(c*TILE+6, r*TILE+4+i*10, 20, 3); }
    }
    const key = '__dolmoeMineMap__';
    if (this.textures.exists(key)) this.textures.remove(key);
    g.generateTexture(key, COLS * TILE, ROWS * TILE); g.destroy();
    this.add.image(0, 0, key).setOrigin(0, 0).setDepth(0);

    this.add.text(10 * TILE, (ROWS - 1.4) * TILE, tr('↓ Dolmoe City'), {
      fontSize: '10px', color: '#fff', backgroundColor: '#00000099', padding: { x: 4, y: 2 },
    }).setOrigin(0.5).setDepth(5);
    this.add.text(10 * TILE, 0.6 * TILE, tr('↑ Seorae Pass'), {
      fontSize: '10px', color: '#cfefff', backgroundColor: '#00000099', padding: { x: 4, y: 2 },
    }).setOrigin(0.5).setDepth(5);
    this.add.text(10 * TILE + 16, 35.1 * TILE, tr('⛏ Lower Cart Station'), {
      fontSize: '8px', color: '#ffe9a0', backgroundColor: '#000000aa', padding: { x: 4, y: 1 },
    }).setOrigin(0.5).setDepth(5);
    this.add.text(10 * TILE + 16, 23.1 * TILE, tr('⛏ Upper Cart Station'), {
      fontSize: '8px', color: '#cfefff', backgroundColor: '#000000aa', padding: { x: 4, y: 1 },
    }).setOrigin(0.5).setDepth(5);
  }

  private createMineRailAndCart() {
    const midRow = (RAIL_NORTH_ROW + RAIL_SOUTH_ROW) / 2;
    const spanTiles = RAIL_SOUTH_ROW - RAIL_NORTH_ROW + 1;

    // 1. 3D Steel Rail Track, Oak Sleepers, Buffer Stops & Station Lanterns
    this.railTrackG = this.add.graphics().setDepth(4);
    this.railTrackG.setPosition(RAIL_COL * TILE + 16, midRow * TILE + 16);
    this.railTrackG.setData('mineCartProp3D', { kind: 'track', tiles: spanTiles });

    // 2. Live Animated 3D Riveted-Iron & Oak Mine Cart (with 2D fallback silhouette)
    this.mineCartG = this.add.graphics().setDepth(14);
    this.drawCart2D(this.mineCartG);
    this.mineCartG.setPosition(RAIL_COL * TILE + 16, this.cartRow * TILE + 16);
    this.mineCartG.setData('mineCartProp3D', { kind: 'cart' });
    this.syncCart3DState(0, 0, 0, this.cartRow === RAIL_SOUTH_ROW ? -1 : 1, 0);
  }

  private drawCart2D(g: Phaser.GameObjects.Graphics) {
    g.clear();
    g.fillStyle(0x000000, 0.28); g.fillEllipse(0, 12, 24, 8);
    g.fillStyle(0x3a3e46, 1); g.fillRoundedRect(-11, -12, 22, 22, 3);
    g.fillStyle(0x6b4a2e, 1); g.fillRect(-9, -10, 18, 18);
    g.fillStyle(0xe3b44c, 1); g.fillCircle(0, -12, 3);
  }

  private syncCart3DState(speed: number, braking: number, sparks: number, dir: number, occupied: number) {
    this.mineCartG.setData('mineCartSpeed3D', speed);
    this.mineCartG.setData('mineCartWheelPhase3D', this.cartWheelPhase);
    this.mineCartG.setData('mineCartBraking3D', braking);
    this.mineCartG.setData('mineCartSparks3D', sparks);
    this.mineCartG.setData('mineCartDir3D', dir);
    this.mineCartG.setData('mineCartOccupied3D', occupied);
  }

  private drawTrainers() {
    for (const trn of this.TRAINERS) {
      if (this.registry.get(`trainerDefeated_${trn.key}`) && vanishesAfterDefeat(trn.key)) continue;
      const g = this.add.graphics().setDepth(8);
      g.setPosition(trn.col * TILE + 16, trn.row * TILE + 16);
      g.fillStyle(0x000000, 0.25); g.fillEllipse(0, 13, 16, 5);
      g.fillStyle(trn.color); g.fillRect(-7, -8, 14, 11); g.fillRect(-11, -7, 5, 8); g.fillRect(6, -7, 5, 8);
      g.fillStyle(0x2a2a2a); g.fillRect(-6, 3, 5, 9); g.fillRect(1, 3, 5, 9);
      g.fillStyle(0xffcc99); g.fillRect(-6, -22, 12, 12);
      g.fillStyle(0xffe066); g.fillRect(-5, -23, 10, 4);   // miner's headlamp band
      g.fillStyle(0x000000); g.fillRect(-3, -16, 2, 2); g.fillRect(1, -16, 2, 2);
      markProceduralCharacter3D(g, { outfit: trn.color, outfitStyle: 'coat' });
      this.add.text(trn.col * TILE + 16, trn.row * TILE - 12, speakerName(trn.name), {
        fontSize: '8px', color: '#fff', backgroundColor: '#00000088', padding: { x: 2, y: 1 }, align: 'center',
      }).setOrigin(0.5).setDepth(9).setName(`${trn.key}__label`)
        .setData('characterLabel3D', true)
        .setData('characterLabelTarget3D', g);
    }
  }

  private createPlayer() { this.playerG = this.add.graphics().setDepth(20); this.drawChar(); }
  private drawChar() {
    drawTrainerBody(this.playerG, this.facing, this.walkFrame, playerDesign(this.registry));
    this.playerG.setPosition(this.px, this.py);
  }
  private setupCamera() {
    this.cameras.main.setBounds(0, 0, COLS * TILE, ROWS * TILE);
    this.cameras.main.setZoom(1.6);
    this.cameras.main.startFollow(this.playerG, true, 0.1, 0.1);
  }
  private setupInput() {
    this.cursors = this.input.keyboard!.createCursorKeys();
    this.wasd = { up: this.input.keyboard!.addKey('W'), down: this.input.keyboard!.addKey('S'), left: this.input.keyboard!.addKey('A'), right: this.input.keyboard!.addKey('D') };
    this.shiftKey = this.input.keyboard!.addKey(Phaser.Input.Keyboard.KeyCodes.SHIFT);
    this.spaceKey = this.input.keyboard!.addKey(Phaser.Input.Keyboard.KeyCodes.SPACE);
    this.zKey = this.input.keyboard!.addKey(Phaser.Input.Keyboard.KeyCodes.Z);
    this.input.keyboard!.addKey(Phaser.Input.Keyboard.KeyCodes.M).on('down', () => { if (!this.cutsceneActive) this.scene.launch('MenuScene'); });
    this.input.keyboard!.addKey(Phaser.Input.Keyboard.KeyCodes.B).on('down', () => { if (!this.cutsceneActive) this.scene.launch('MenuScene'); });
  }
  private createUI() {
    this.dialog = new DialogBox(this, this.scale.width, this.scale.height);
    this.add.rectangle(this.scale.width / 2, 22, 360, 32, 0x000000, 0.6).setScrollFactor(0).setDepth(50);
    this.add.text(this.scale.width / 2, 22, tr('⛏ Dolmoe Mine (돌뫼 광산)'), {
      fontSize: '13px', color: '#fff', fontStyle: 'bold',
    }).setOrigin(0.5).setScrollFactor(0).setDepth(51);
    this.cartPrompt = this.add.text(this.scale.width / 2, this.scale.height - 40, '', {
      fontSize: '13px', color: '#ffe57f', fontStyle: 'bold',
      backgroundColor: '#091428dd', padding: { x: 10, y: 5 },
    }).setOrigin(0.5, 1).setScrollFactor(0).setDepth(55).setVisible(false);
    this.add.text(this.scale.width / 2, this.scale.height - 8, tr('WASD: move  SHIFT: run  SPACE: talk/ride  M: menu'), {
      fontSize: '10px', color: '#ccc', backgroundColor: '#00000088', padding: { x: 5, y: 2 },
    }).setOrigin(0.5, 1).setScrollFactor(0).setDepth(51);
  }

  // ── Update ───────────────────────────────────────────────────────────────
  update(_: number, delta: number) {
    if (this.cutsceneActive) {
      this.cartPrompt?.setVisible(false);
      this.mobileActionQueued = false;
      if (!this.ridingCart && (
        Phaser.Input.Keyboard.JustDown(this.spaceKey)
        || Phaser.Input.Keyboard.JustDown(this.zKey)
        || Phaser.Input.Keyboard.JustDown(this.wasd.left)
      )) {
        this.advanceActiveDialog();
      }
      return;
    }
    const dt = delta / 1000; let dx = 0, dy = 0;
    if (this.cursors.left.isDown  || this.wasd.left.isDown)  { dx = -1; this.facing = 2; }
    if (this.cursors.right.isDown || this.wasd.right.isDown) { dx =  1; this.facing = 3; }
    if (this.cursors.up.isDown    || this.wasd.up.isDown)    { dy = -1; this.facing = 1; }
    if (this.cursors.down.isDown  || this.wasd.down.isDown)  { dy =  1; this.facing = 0; }
    const moving = dx !== 0 || dy !== 0;
    let tookStep = false;
    const running = moving && !!this.registry.get('hasRunningShoes') && this.shiftKey.isDown;
    const speed = running ? this.RUN : this.SPEED;
    if (moving) {
      const len = Math.sqrt(dx * dx + dy * dy);
      const nx = this.px + (dx / len) * speed * dt, ny = this.py + (dy / len) * speed * dt;
      if (!this.collides(nx, this.py)) this.px = nx;
      if (!this.collides(this.px, ny)) this.py = ny;
      this.walkTimer += delta;
      if (this.walkTimer > (running ? 100 : 180)) {
        this.walkFrame ^= 1;
        this.walkTimer = 0;
        this.steps++;
        tookStep = true;
      }
    } else this.walkFrame = 0;
    this.drawChar();
    this.checkTrainers();
    if (!this.cutsceneActive && tookStep) this.checkEncounter();
    if (this.cutsceneActive) return;

    if (this.requireActionRelease) {
      if (!this.spaceKey.isDown && !this.zKey.isDown) {
        this.requireActionRelease = false;
      }
      this.mobileActionQueued = false;
    }
    const canBoardCart = !this.requireActionRelease && performance.now() >= this.cartReboardReadyAt;
    const nearStation = canBoardCart ? this.detectNearbyStation() : null;
    this.updateCartPrompt(nearStation);

    const actionTriggered = Phaser.Input.Keyboard.JustDown(this.spaceKey)
      || Phaser.Input.Keyboard.JustDown(this.zKey)
      || this.mobileActionQueued;
    this.mobileActionQueued = false;
    if (canBoardCart && actionTriggered && nearStation !== null) {
      this.startMineCartSequence(nearStation);
      return;
    }
    this.checkExits();
  }

  private collides(x: number, y: number): boolean {
    const hw = 6;
    return [[x-hw,y-4],[x+hw,y-4],[x-hw,y+8],[x+hw,y+8]].some(([cx, cy]) => {
      const col = Math.floor(cx / TILE), row = Math.floor(cy / TILE);
      if (col < 0 || col >= COLS || row < 0 || row >= ROWS) return true;
      return SOLID.has(this.map[row][col]);
    });
  }

  private detectNearbyStation(): typeof RAIL_SOUTH_ROW | typeof RAIL_NORTH_ROW | null {
    const sx = RAIL_COL * TILE + 16;
    const southY = RAIL_SOUTH_ROW * TILE + 16;
    const northY = RAIL_NORTH_ROW * TILE + 16;
    if (Math.hypot(this.px - sx, this.py - southY) <= TILE * 1.55) return RAIL_SOUTH_ROW;
    if (Math.hypot(this.px - sx, this.py - northY) <= TILE * 1.55) return RAIL_NORTH_ROW;
    return null;
  }

  private updateCartPrompt(station: typeof RAIL_SOUTH_ROW | typeof RAIL_NORTH_ROW | null) {
    if (!this.cartPrompt) return;
    if (station === null) {
      this.cartPrompt.setVisible(false);
      return;
    }
    const keyHint = isTouchDevice() ? t('A / TAP', 'A / 탭', 'A / タップ') : 'SPACE';
    const label = station === RAIL_SOUTH_ROW
      ? t(`⛏ ${keyHint} — Board Mine Cart (↑ Upper Shaft)`, `⛏ ${keyHint} — 광차 탑승 (↑ 상층 갱도행)`, `⛏ ${keyHint} — トロッコに乗る（↑ 上層坑道へ）`)
      : t(`⛏ ${keyHint} — Board Mine Cart (↓ Lower Shaft)`, `⛏ ${keyHint} — 광차 탑승 (↓ 하층 갱도행)`, `⛏ ${keyHint} — トロッコに乗る（↓ 下層坑道へ）`);
    this.cartPrompt.setText(label).setVisible(true);
  }

  // ── WebAudio Metallic Rail-Joint Clatter & Brake Screech SFX ─────────────
  private playCartClunkSfx(pitch = 165) {
    if (this.game.registry.get('bgmMuted')) return;
    const ac = (this.sound as Phaser.Sound.WebAudioSoundManager)?.context;
    if (!ac) return;
    if (ac.state === 'suspended') void ac.resume().catch(() => {});
    const now = ac.currentTime + 0.01;

    // Dual-axle metallic "ka-chunk" over rail joint
    for (const [dt, f, vol] of [[0, pitch, 0.10], [0.055, pitch * 1.24, 0.085]] as [number, number, number][]) {
      const osc = ac.createOscillator();
      const g = ac.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, now + dt);
      osc.frequency.exponentialRampToValueAtTime(f * 0.48, now + dt + 0.075);
      g.gain.setValueAtTime(0.0001, now + dt);
      g.gain.exponentialRampToValueAtTime(vol, now + dt + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, now + dt + 0.085);
      osc.connect(g); g.connect(ac.destination);
      osc.start(now + dt); osc.stop(now + dt + 0.095);
    }
  }

  private playBrakeScreechSfx() {
    if (this.game.registry.get('bgmMuted')) return;
    const ac = (this.sound as Phaser.Sound.WebAudioSoundManager)?.context;
    if (!ac) return;
    if (ac.state === 'suspended') void ac.resume().catch(() => {});
    const now = ac.currentTime + 0.01;
    const dur = 0.58;

    // Filtered metallic friction hiss + high steel harmonic squeal
    const buf = ac.createBuffer(1, Math.max(1, Math.floor(ac.sampleRate * dur)), ac.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < data.length; i++) {
      const env = Math.sin((i / data.length) * Math.PI);
      data[i] = (Math.random() * 2 - 1) * env;
    }
    const noise = ac.createBufferSource();
    noise.buffer = buf;
    const bp = ac.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(2450, now);
    bp.frequency.exponentialRampToValueAtTime(1350, now + dur);
    bp.Q.value = 5.5;
    const ng = ac.createGain();
    ng.gain.setValueAtTime(0.075, now);
    ng.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    noise.connect(bp); bp.connect(ng); ng.connect(ac.destination);
    noise.start(now); noise.stop(now + dur + 0.02);

    const squeal = ac.createOscillator();
    const sg = ac.createGain();
    squeal.type = 'sine';
    squeal.frequency.setValueAtTime(1880, now);
    squeal.frequency.exponentialRampToValueAtTime(1240, now + dur * 0.9);
    sg.gain.setValueAtTime(0.0001, now);
    sg.gain.exponentialRampToValueAtTime(0.032, now + 0.05);
    sg.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    squeal.connect(sg); sg.connect(ac.destination);
    squeal.start(now); squeal.stop(now + dur + 0.02);
  }

  // ── Realistic 3D Mine-Cart Boarding, Ride & Braking Sequence ─────────────
  private startMineCartSequence(fromRow: typeof RAIL_SOUTH_ROW | typeof RAIL_NORTH_ROW) {
    if (this.cutsceneActive || this.ridingCart) return;
    this.cutsceneActive = true;
    this.ridingCart = true;
    this.cartPrompt?.setVisible(false);

    const toRow = fromRow === RAIL_SOUTH_ROW ? RAIL_NORTH_ROW : RAIL_SOUTH_ROW;
    const railX = RAIL_COL * TILE + 16;
    const startY = fromRow * TILE + 16;
    const endY = toRow * TILE + 16;

    // If the cart was parked at the opposite station, winch-roll it smoothly to meet the player first!
    const ensureCartAtStation = (onReady: () => void) => {
      if (this.cartRow === fromRow) {
        onReady();
        return;
      }
      const summonFromY = this.cartRow * TILE + 16;
      const summonDir = fromRow < this.cartRow ? -1 : 1;
      const proxy = { y: summonFromY };
      let lastY = summonFromY;
      this.playCartClunkSfx(150);
      this.tweens.add({
        targets: proxy,
        y: startY,
        duration: 720,
        ease: 'Cubic.easeOut',
        onUpdate: () => {
          const dy = proxy.y - lastY;
          lastY = proxy.y;
          this.cartWheelPhase += (dy / TILE) * 2.2;
          this.mineCartG.setPosition(railX, proxy.y);
          this.syncCart3DState(5.2, Math.abs(startY - proxy.y) < 48 ? 0.8 : 0, 0.45, summonDir, 0);
        },
        onComplete: () => {
          this.cartRow = fromRow;
          this.mineCartG.setPosition(railX, startY);
          this.syncCart3DState(0, 0, 0, toRow < fromRow ? -1 : 1, 0);
          this.playCartClunkSfx(135);
          onReady();
        },
      });
    };

    ensureCartAtStation(() => {
      const dir = toRow < fromRow ? -1 : 1; // -1 = North (up shaft), +1 = South (down shaft)
      this.facing = dir < 0 ? 1 : 0;
      this.hideCompanionDuringRide(true);
      this.playCartClunkSfx(185);

      // Phase 1: Protagonist hops cleanly over the rim into the 3D mine-cart bay!
      const hopStart = { x: this.px, y: this.py };
      const hopState = { p: 0 };
      this.tweens.add({
        targets: hopState,
        p: 1,
        duration: 280,
        ease: 'Quad.easeOut',
        onUpdate: () => {
          const k = hopState.p;
          this.px = Phaser.Math.Linear(hopStart.x, railX, k);
          this.py = Phaser.Math.Linear(hopStart.y, startY, k);
          // Parabolic hop arc settling at 0.22 tiles inside the timber cart floorboard
          const arc = Math.sin(k * Math.PI) * 0.24 + k * 0.22;
          this.playerG.setData('characterElevation3D', arc);
          this.playerG.setData('characterLookAt3D', { x: railX, y: endY });
          this.drawChar();
        },
        onComplete: () => {
          this.px = railX;
          this.py = startY;
          this.playerG.setData('characterElevation3D', 0.22);
          this.syncCart3DState(0.4, 0, 0, dir, 1);
          this.playCartClunkSfx(145);
          this.runCartRailRun(railX, startY, endY, toRow, dir);
        },
      });
    });
  }

  private hideCompanionDuringRide(hidden: boolean) {
    (this as unknown as { hideLeadCompanion3D?: boolean }).hideLeadCompanion3D = hidden;
  }

  private runCartRailRun(railX: number, startY: number, endY: number, toRow: number, dir: number) {
    const totalDistPx = endY - startY;
    const durationMs = 2450;
    const ride = { t: 0 };
    let prevY = startY;
    let nextJointDist = 18;
    let distAccum = 0;
    let brakeSfxPlayed = false;

    // Custom realistic heavy-rail physics curve: slow heavy iron release -> fast haul -> hard brake
    const railCurve = (u: number): number => {
      if (u <= 0) return 0;
      if (u >= 1) return 1;
      // Smooth quintic ease-in-out biased for heavy inertia start and crisp brake stop
      return u < 0.5
        ? 4 * u * u * u
        : 1 - Math.pow(-2 * u + 2, 3) / 2;
    };

    this.tweens.add({
      targets: ride,
      t: 1,
      duration: durationMs,
      ease: 'Linear',
      onUpdate: (_tw, _target) => {
        const u = ride.t;
        const s = railCurve(u);
        const curY = startY + totalDistPx * s;
        const dy = curY - prevY;
        prevY = curY;

        const dtSec = Math.max(0.008, this.game.loop.delta / 1000);
        const tilesPerSec = Math.abs(dy / TILE) / dtSec;
        this.cartWheelPhase += (dy / TILE) * 2.35;

        const braking = u > 0.74 ? Phaser.Math.Clamp((u - 0.74) / 0.24, 0, 1) : 0;
        const sparks = braking > 0.05
          ? Math.min(1, braking * 1.15)
          : tilesPerSec > 4.6
            ? Phaser.Math.Clamp((tilesPerSec - 4.6) * 0.28, 0, 0.55)
            : 0;

        if (braking > 0.14 && !brakeSfxPlayed) {
          brakeSfxPlayed = true;
          this.playBrakeScreechSfx();
          this.cameras.main.shake(420, 0.0042);
        }

        // Trigger rhythmic "ka-chunk" rail-joint clatter synced to actual distance traveled!
        distAccum += Math.abs(dy);
        if (distAccum >= nextJointDist && u < 0.94) {
          distAccum = 0;
          nextJointDist = 28;
          this.playCartClunkSfx(155 + Math.min(95, tilesPerSec * 12));
          if (tilesPerSec > 3.2) this.cameras.main.shake(90, 0.0018);
        }

        // Lock player & 3D cart together with subtle suspension bounce
        const bounce = Math.abs(Math.sin(this.cartWheelPhase * 3.1)) * 0.018 * Math.min(1.2, tilesPerSec / 5.5);
        this.px = railX;
        this.py = curY;
        this.mineCartG.setPosition(railX, curY);
        this.playerG.setData('characterElevation3D', 0.22 + bounce);
        this.playerG.setData('characterLookAt3D', { x: railX, y: curY + dir * 96 });
        this.syncCart3DState(tilesPerSec, braking, sparks, dir, 1);
        this.drawChar();
      },
      onComplete: () => {
        this.cartRow = toRow;
        this.registry.set('dolmoeCartRow', toRow);
        this.mineCartG.setPosition(railX, endY);
        this.syncCart3DState(0, 0, 0, -dir, 0);
        this.playCartClunkSfx(128);

        // Phase 3: Disembark smoothly onto the open walkway clear of the 1.55-tile boarding trigger
        // so trailing or repeated button presses never bounce the player back onto the cart.
        const exitX = toRow === RAIL_NORTH_ROW
          ? (RAIL_COL - 1) * TILE + 16
          : RAIL_COL * TILE + 16;
        const exitY = toRow === RAIL_NORTH_ROW
          ? (RAIL_NORTH_ROW - 1.35) * TILE + 16
          : (RAIL_SOUTH_ROW + 1.68) * TILE + 16;
        const hopOut = { p: 0 };
        this.tweens.add({
          targets: hopOut,
          p: 1,
          duration: 260,
          ease: 'Quad.easeOut',
          onUpdate: () => {
            const k = hopOut.p;
            this.px = Phaser.Math.Linear(railX, exitX, k);
            this.py = Phaser.Math.Linear(endY, exitY, k);
            const arc = (1 - k) * 0.22 + Math.sin(k * Math.PI) * 0.16;
            this.playerG.setData('characterElevation3D', arc);
            this.drawChar();
          },
          onComplete: () => {
            this.px = exitX;
            this.py = exitY;
            this.facing = dir < 0 ? 1 : 0;
            this.playerG.setData('characterElevation3D', 0);
            this.playerG.setData('characterLookAt3D', null);
            this.hideCompanionDuringRide(false);
            this.drawChar();
            this.steps = 0;
            SaveManager.save(this.registry, this.px, this.py, 'DolmoeMineScene');
            this.endCutsceneWithInputGuard(850);
          },
        });
      },
    });
  }

  private checkTrainers() {
    for (const trn of this.TRAINERS) {
      if (this.registry.get(`trainerDefeated_${trn.key}`)) continue;
      const wx = trn.col * TILE + 16, wy = trn.row * TILE + 16;
      const dx = Math.abs(this.px - wx), dy = Math.abs(this.py - wy);
      const spotted = Math.hypot(dx, dy) < TILE * 1.5
        || (dy < TILE * 0.7 && dx < TILE * 6) || (dx < TILE * 0.7 && dy < TILE * 6);
      if (spotted) {
        this.cutsceneActive = true;
        this.registry.set('trainerName', trn.name);
        this.registry.set('trainerKey', trn.key);
        this.registry.set('trainerPokemon', trn.pokemon);
        this.registry.set('trainerExpPool', trn.expPool);
        this.registry.set('trainerReturnScene', 'DolmoeMineScene');
        this.registry.set('dolmoeMineReturnX', this.px); this.registry.set('dolmoeMineReturnY', this.py);
        this.dialog.show([trn.line, `${trn.name}: Into the dark, then!`], () => {
          this.cameras.main.fadeOut(400, 0, 0, 0, () => this.scene.start('TrainerBattleScene'));
        });
        return;
      }
    }
  }

  private checkEncounter() {
    const col = Math.floor(this.px / TILE), row = Math.floor(this.py / TILE);
    const tile = this.map[row]?.[col];
    if (!tile || !ENCOUNTER.has(tile)) { this.steps = 0; return; }
    if (this.steps < this.nextEnc) return;
    if (Math.random() > 0.16) return;
    this.steps = 0; this.nextEnc = 9 + Math.floor(Math.random() * 8);
    const e = pickEncounter(MINE_ENCOUNTERS);
    this.cutsceneActive = true;
    this.registry.set('wildId', e.id);
    this.registry.set('wildLevel', randomLevel(e));
    this.registry.set('wildCustom', e.isCustom);
    this.registry.set('wildCatchRate', e.catchRate);
    this.registry.set('wildReturnScene', 'DolmoeMineScene');
    this.registry.set('dolmoeMineReturnX', this.px); this.registry.set('dolmoeMineReturnY', this.py);
    this.cameras.main.fadeOut(400, 0, 0, 0, () => this.scene.start('WildBattleScene'));
  }

  private checkExits() {
    if (this.cutsceneActive || this.spawnGuard) return;
    if (Math.hypot(this.px - this.spawnPx, this.py - this.spawnPy) < 1.4 * TILE) return;
    if (this.py > (ROWS - 1) * TILE) {   // south → Dolmoe City
      this.cutsceneActive = true;
      this.cameras.main.fadeOut(400, 0, 0, 0, () => {
        this.registry.set('dolmoeReturnX', 11 * 32 + 16); this.registry.set('dolmoeReturnY', 3 * 32);
        this.scene.start('DolmoeCityScene');
      });
    } else if (this.py < 1 * TILE) {   // north → Seorae Pass
      this.cutsceneActive = true;
      this.cameras.main.fadeOut(400, 0, 0, 0, () => {
        this.registry.set('seoraePassReturnX', 10 * 32 + 16); this.registry.set('seoraePassReturnY', 52 * 32);
        this.scene.start('SeoraePassScene');
      });
    }
  }
}
