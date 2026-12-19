import { BaseInteriorScene, NPC } from './BaseInteriorScene';
import { rivalTrainerName } from '../../data/CharacterSprite';
import { markRivalPortrait } from '../../data/BattlePortraits';

export class RivalHomeScene extends BaseInteriorScene {
  private minhyukTalked = false;

  public clearSight3D = true;
  // The bedroom model's right wall stops short; a soft sky-grey backdrop reads
  // as the room beyond instead of a black void.
  public backgroundColor3D = 0xd5dee6;
  // A complete Higgsfield-built bedroom (floor, walls, furniture). The 2D room
  // below stays authoritative for collision and the pure-2D renderer.
  public flatTerrain3D = true;
  public interiorModel3D = {
    actorScale: 1.92,
    id: 'rival-home-interior',
    url: 'assets/map3d/interiors/rival_home.glb',
    x: 1, z: 1, width: 16, maxDepth: 11, entranceZ: 13,
    replaceLegacyTerrain: true,
    replacementGroundColor: 0xc9d3dc,
    floorY: 0.31,
  };

  constructor() { super({ key: 'RivalHomeScene' }); }

  protected drawRoom() {
    const g = this.add.graphics().setDepth(0);

    // Walls
    this.drawFloor(g, 0, 0, this.COLS - 1, this.ROWS - 1, 0x334466);
    // Floor (dark cool tone — Minhyuk is serious)
    this.drawFloor(g, 1, 1, this.COLS - 2, this.ROWS - 2, 0xd8d0e8);

    // Subtle floor pattern
    for (let r = 1; r < this.ROWS - 1; r += 2) {
      const p = this.tile(1, r);
      g.fillStyle(0xcec6de, 1);
      g.fillRect(p.x, p.y, (this.COLS - 2) * 32, 32);
    }

    // ── Window (top) ──
    this.drawRect(g, 6, 0, 4, 1, 0x88ccff, 0xffffff);
    this.drawFloor(g, 0, 1, this.COLS - 1, 1, 0xb8cde0); // back wall face

    // Furniture footprints follow the Higgsfield bedroom model
    // (assets/map3d/interiors/rival_home.glb) so collision matches the 3D room;
    // the flat shapes are the pure-2D fallback.
    // ── Bed (back-left) ──
    this.drawRect(g, 1, 2, 5, 4, 0x2244aa, 0x112288);
    this.drawRect(g, 1, 2, 5, 1, 0xffffff, 0xdddddd); // pillow
    this.label('🛏️', 3, 3, 14);
    this.addSolid(1, 2, 5, 5);

    // ── Soccer-ball shelf under the window, bookshelf back-right ──
    this.drawRect(g, 6, 2, 5, 1, 0x8a6030, 0x6a4020);
    this.label('⚽', 7, 2, 12);
    this.addSolid(6, 2, 10, 2);
    this.drawRect(g, 11, 2, 4, 1, 0x5a3a1a, 0x3a2a0a);
    this.addSolid(11, 2, 14, 2);

    // ── Desk + laptop + gaming chair (right wall) ──
    this.drawRect(g, 13, 4, 2, 3, 0x8a6030, 0x6a4020);
    this.label('💻', 13, 5, 14);
    this.addSolid(13, 4, 14, 6);
    this.drawRect(g, 11, 5, 2, 2, 0x223366, 0x112244);
    this.addSolid(11, 5, 12, 6);
    this.addSolid(13, 7, 14, 7); // waste bin

    // ── Trophy cabinet (left wall) ──
    this.drawRect(g, 1, 6, 2, 6, 0xaa8833, 0x886622);
    this.label('🏆', 1, 7, 14);
    this.label('🥇', 1, 9, 14);
    this.addSolid(1, 6, 2, 11);

    // ── Round rug (centre) + punching bag ──
    this.drawRect(g, 5, 4, 6, 5, 0x4466aa, 0x2244cc);
    this.drawRect(g, 7, 10, 2, 1, 0x223366, 0x112244);
    this.label('TRAIN\nHARD', 7, 10, 8, '#ffe44e');
    this.addSolid(7, 10, 8, 10);

    // ── Door: the model's front lip opens at columns 10-12 ──
    const legacyDoor = this.add.graphics().setDepth(1).setData('no3d', true);
    this.drawRect(legacyDoor, 10, 12, 3, 1, 0x886622, 0x664400);

    // Walls
    this.addSolid(0, 0, this.COLS - 1, 1);
    this.addSolid(0, 0, 0, this.ROWS - 1);
    this.addSolid(this.COLS - 1, 0, this.COLS - 1, this.ROWS - 1);
    this.addSolid(0, this.ROWS - 1, 9, this.ROWS - 1);
    this.addSolid(13, this.ROWS - 1, this.COLS - 1, this.ROWS - 1);
  }

  protected setupNPCs() {
    const rn = rivalTrainerName(this.registry);
    const minhyuk = this.createNPCGraphic(7, 6, 0x1133aa, 0x110033, false, 0);
    markRivalPortrait(minhyuk.graphic, this.registry);
    this.add.text(
      this.tile(7, 6).x + 16,
      this.tile(7, 6).y - 6,
      rn, { fontSize: '10px', color: '#ffe44e', backgroundColor: '#00000099', padding: { x: 3, y: 1 } }
    ).setOrigin(0.5, 1).setDepth(16);
    this.npcs.push(minhyuk);
  }

  protected placePlayer() {
    this.createPlayerGraphic(11, 11);
  }

  protected onInteract(_npc: NPC) {
    const rn = rivalTrainerName(this.registry);
    if (!this.minhyukTalked) {
      this.minhyukTalked = true;
      this.dialog.show([
        `${rn}: Oh, it's you. You finally got started?`,
        `${rn}: I've been training every day.\nDon't expect it to be easy.`,
        `${rn}: My Pokémon will be the strongest.\nCount on it.`,
      ]);
    } else {
      const lines = [
        [`${rn}: Still here? Go train.`, `${rn}: When we battle, I won't hold back.`],
        [`${rn}: I heard you battled near the waterfall.`, `${rn}: Don't get overconfident.`],
        [`${rn}: ...What? Stop staring at my trophies.`, `${rn}: Go get your own.`],
      ];
      this.dialog.show(lines[Math.floor(Math.random() * lines.length)]);
    }
  }

  protected checkExit() {
    const { y } = this.tile(7, 12);
    if (this.py > y + 20) this.exitToWorld();
  }
}
