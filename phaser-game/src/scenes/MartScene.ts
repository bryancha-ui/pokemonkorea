import { BaseInteriorScene, NPC } from './interior/BaseInteriorScene';
import { tr } from '../systems/i18n';

// A Poké Mart interior: walk up to the clerk at the counter and press SPACE to open
// the shopping menu (ShopScene). Returns to whatever city launched it (martReturnScene).
export class MartScene extends BaseInteriorScene {
  // A shop interior rendered in 3D from a complete Higgsfield-built Poké Mart
  // room (floor, walls, counter, shelves). The 2D room below stays
  // authoritative for collision and the pure-2D renderer, and its footprints
  // follow the model.
  public interior3D = true;
  public clearSight3D = true;
  public backgroundColor3D = 0xc8dce8;
  public flatTerrain3D = true;
  public interiorModel3D = {
    actorScale: 1.78,
    id: 'poke-mart-interior',
    url: 'assets/map3d/interiors/poke_mart.glb',
    x: 1, z: 1, width: 16, maxDepth: 11, entranceZ: 13,
    replaceLegacyTerrain: true,
    replacementGroundColor: 0xdfe8ef,
    floorY: 0.64,
  };
  protected bgmKey = 'mart';
  constructor() { super({ key: 'MartScene' }); }

  protected override exitToWorld() {
    this.returnSceneKey = (this.registry.get('martReturnScene') as string) ?? 'WorldMapScene';
    super.exitToWorld();
  }

  protected drawRoom() {
    const g = this.add.graphics().setDepth(0);
    this.drawFloor(g, 0, 0, this.COLS - 1, this.ROWS - 1, 0x2a6a9a);           // walls
    this.drawFloor(g, 1, 1, this.COLS - 2, this.ROWS - 2, 0xe8eef2);           // floor
    g.lineStyle(1, 0xd0dae2, 1);
    for (let r = 1; r < this.ROWS - 1; r++) for (let c = 1; c < this.COLS - 1; c++) {
      if ((r + c) % 2 === 0) { const p = this.tile(c, r); g.fillStyle(0xdce6ee, 1); g.fillRect(p.x, p.y, 32, 32); }
    }

    // Sign
    this.drawRect(g, 1, 1, this.COLS - 2, 1, 0x2a6a9a, 0x11557a);
    this.add.text(400, this.tile(0, 1).y + 16, tr('🏪  POKÉ MART  🏪'), {
      fontSize: '14px', color: '#ffffff', fontStyle: 'bold',
    }).setOrigin(0.5).setDepth(10);

    // Back wall: goods shelves, the L-shaped counter (the clerk stands behind
    // it) and a drinks cooler.
    this.drawRect(g, 1, 2, 12, 1, 0x88aacc, 0x6688aa); this.label('🧴', 3, 2, 14);
    this.addSolid(1, 2, 12, 2);
    this.drawRect(g, 13, 2, 2, 2, 0xcfe4f2, 0x88aacc);
    this.addSolid(13, 2, 14, 3);
    this.drawRect(g, 5, 2, 2, 3, 0x6a4a2a, 0x4a3218);
    this.addSolid(5, 2, 6, 4);
    this.drawRect(g, 5, 4, 8, 2, 0x6a4a2a, 0x4a3218);
    this.label('COUNTER', 9, 4, 10, '#ffe9c0');
    this.addSolid(5, 4, 12, 5);

    // Shopping basket stand (left) and the stock shelf (right wall)
    this.drawRect(g, 1, 5, 1, 2, 0xcc3333, 0x992222);
    this.addSolid(1, 5, 1, 6);
    this.drawRect(g, 13, 7, 2, 5, 0x88aacc, 0x6688aa); this.label('⚽', 13, 9, 14);
    this.addSolid(13, 7, 14, 11);

    // Door (2D only; the model's floor runs straight out to the street)
    const legacyDoor = this.add.graphics().setDepth(1).setData('no3d', true);
    this.drawRect(legacyDoor, 7, 12, 2, 1, 0x886622, 0x664400);

    // Walls (with the door gap at the bottom)
    this.addSolid(0, 0, this.COLS - 1, 1);
    this.addSolid(0, 0, 0, this.ROWS - 1);
    this.addSolid(this.COLS - 1, 0, this.COLS - 1, this.ROWS - 1);
    this.addSolid(0, this.ROWS - 1, 6, this.ROWS - 1);
    this.addSolid(9, this.ROWS - 1, this.COLS - 1, this.ROWS - 1);
  }

  protected setupNPCs() {
    // The clerk stands behind the counter, right at its waist-high top so the
    // face reads clearly from the elevated interior camera.
    const clerk = this.createNPCGraphic(9, 3, 0x33aa66, 0x223322, false, 0);
    (clerk as NPC & { role?: string }).role = 'clerk';
    clerk.graphic.setData('roomOffsetZ3D', -0.42);
    clerk.y += 16;
    clerk.graphic.setPosition(clerk.x, clerk.y);
    const counterFront = this.tile(9, 6);
    clerk.interactX = counterFront.x + 16;
    clerk.interactY = counterFront.y + 16;
    clerk.interactRadius = 44;
    this.add.text(this.tile(9, 3).x + 16, this.tile(9, 3).y - 6, tr('Mart Clerk'),
      { fontSize: '10px', color: '#aaffcc', backgroundColor: '#00000088', padding: { x: 3, y: 1 } }
    ).setOrigin(0.5, 1).setDepth(16);
    this.npcs.push(clerk);
  }

  protected placePlayer() { this.createPlayerGraphic(7, 11); }

  protected onInteract(_npc: NPC) {
    this.dialog.show(['Mart Clerk: Welcome to the Poké Mart! What can I get you?'], () => {
      this.scene.launch('ShopScene', { parentKey: this.scene.key });
      this.scene.pause();
    });
  }

  protected checkExit() {
    const { y } = this.tile(7, 12);
    if (this.py > y + 20) this.exitToWorld();
  }
}
