import Phaser from 'phaser';
import { BaseInteriorScene, NPC } from './BaseInteriorScene';
import { speakerName, t, tr } from '../../systems/i18n';
import { PartySystem } from '../../systems/PartySystem';
import { SaveManager } from '../../utils/SaveManager';
import { mobileSafeInsets } from '../../systems/TouchControls';

// Waterfall City doorway coordinates outside Your Home (doorCol=11, doorRow=36 -> row 37 apron)
const HOME_EXTERIOR_RETURN_X = 11 * 32 + 16;
const HOME_EXTERIOR_RETURN_Y = 37 * 32 + 16;

interface HomeNPC extends NPC {
  isStairs?: boolean;
}

export class PlayerHomeScene extends BaseInteriorScene {
  private momTalked = false;
  private stairGuard = false;
  public clearSight3D = true;
  // A complete Higgsfield-built living room (floor, walls, furniture). The 2D
  // room below stays authoritative for collision and the pure-2D renderer.
  public flatTerrain3D = true;
  public interiorModel3D = {
    actorScale: 1.92,
    id: 'player-home-interior',
    url: 'assets/map3d/interiors/player_home.glb',
    x: 1, z: 1, width: 16, maxDepth: 11, entranceZ: 13,
    replaceLegacyTerrain: true,
    replacementGroundColor: 0xd9b98a,
    floorY: 0.47,
  };

  constructor() { super({ key: 'PlayerHomeScene' }); }

  create() {
    this.stairGuard = true;
    super.create();
    this.mountFloorBadge();

    this.time.delayedCall(520, () => {
      this.stairGuard = false;
    });

    if (!this.registry.get('trueEndingHomecomingPending')) {
      SaveManager.save(this.registry, this.px, this.py, 'PlayerHomeScene');
      return;
    }

    // Consume and immediately persist the one-shot marker. This keeps reloads
    // at home without replaying the homecoming conversation forever.
    this.registry.remove('trueEndingHomecomingPending');
    SaveManager.save(this.registry, this.px, this.py, 'PlayerHomeScene');
    this.time.delayedCall(450, () => {
      this.dialog.show([
        'Mom: Welcome home, Champion. I watched the whole celebration — and I still cannot believe how far you went.',
        'Mom: 환웅 and all the others are safe, the region is at peace, and now you are finally back where your journey began.',
        'Mom: You have earned a long rest. Welcome home.',
      ]);
    });
  }

  update() {
    super.update();
    if (this.exiting || this.dialog.isOpen() || this.scene.isActive('MenuScene')) return;
    this.refreshInteractPromptLabel();
  }

  /** Push an exact room-local tile bounding box `[x0..x1] × [z0..z1]` (1 unit = 32 px). */
  private addRoomBox(x0: number, z0: number, x1: number, z1: number) {
    this.solidRects.push({
      x1: this.offsetX + x0 * 32,
      y1: this.offsetY + z0 * 32,
      x2: this.offsetX + x1 * 32,
      y2: this.offsetY + z1 * 32,
    });
  }

  protected drawRoom() {
    const g = this.add.graphics().setDepth(0);

    // Outer walls
    this.drawFloor(g, 0, 0, this.COLS - 1, this.ROWS - 1, 0x6b4f3a); // dark wood walls

    // Floor
    this.drawFloor(g, 1, 1, this.COLS - 2, this.ROWS - 2, 0xe8d5aa); // warm wooden floor

    // Floor planks pattern
    g.lineStyle(1, 0xd4bf96, 0.5);
    for (let r = 1; r < this.ROWS - 1; r++) {
      const p = this.tile(1, r);
      g.lineBetween(p.x, p.y, p.x + (this.COLS - 2) * 32, p.y);
    }

    // ── Door (bottom center, rows 12, cols 7-8) ──
    const legacyDoor = this.add.graphics().setDepth(1).setData('no3d', true);
    this.drawRect(legacyDoor, 7, 12, 2, 1, 0x8b6914, 0x4a3a0a); // door mat (2D only; the model has its own)

    // ── Windows (top wall) ──
    this.drawRect(g, 3, 0, 2, 1, 0x88ccff, 0xffffff);
    this.drawRect(g, 11, 0, 2, 1, 0x88ccff, 0xffffff);
    this.drawFloor(g, 0, 1, this.COLS - 1, 1, 0xefe3c8); // back wall face (wainscot)

    // Furniture footprints follow the Higgsfield living-room model
    // (assets/map3d/interiors/player_home.glb) so collision matches what the
    // player sees in 3D; the flat shapes are the pure-2D fallback.
    // ── TV on a low cabinet (back-left corner) ──
    this.drawRect(g, 1, 2, 4, 1, 0x5a4030, 0x3a2a20);
    this.drawRect(g, 1, 2, 2, 1, 0x333333, 0x111111);
    this.label('TV', 2, 2, 12, '#44aaff');
    this.addSolid(1, 2, 4, 2);
    this.addSolid(1, 3, 2, 3);

    // ── Sideboard with plants (back-right) ──
    this.drawRect(g, 13, 2, 2, 1, 0x7a5030, 0x5a3a1a);
    this.addSolid(13, 2, 14, 2);

    // ── Dining table with chairs (centre) ──
    this.drawRect(g, 6, 3, 5, 3, 0x9a7040, 0x7a5020);
    this.drawRect(g, 7, 3, 3, 3, 0xc8a870, 0x9a7a50);
    this.label('🍚', 8, 4, 14);
    this.addSolid(5.4, 3, 10, 5);

    // ── Stairs to 2F Protagonist's Room (right wall: cols 11..14, rows 6..9) ──
    this.drawRect(g, 11, 6, 4, 4, 0xb09070, 0x8a6a50);
    for (let i = 0; i < 4; i++) {
      g.lineStyle(2, 0x8a6a50, 1);
      const sp = this.tile(11, 6 + i);
      g.lineBetween(sp.x, sp.y + 32, sp.x + 128, sp.y + 32);
    }
    this.label('Upstairs', 12, 7, 8, '#6a4a2a');
    // Keep the upper/inner bulk of the 3D staircase solid while opening the
    // front-left step threshold (x = 11.0..12.25, z = 6.35..9.95) so walking
    // onto the stairs smoothly ascends to the 2F bedroom!
    this.addRoomBox(12.25, 6.0, 15.0, 10.0);
    this.addRoomBox(11.0, 6.0, 12.25, 6.32);

    // Floating 3D billboard sign over the 1F staircase
    const stairPos = this.tile(11.75, 7.9);
    const stairSign = this.add.text(
      stairPos.x,
      stairPos.y,
      t('↑ 2F Room', '↑ 2층 내 방', '↑ 2F 自分の部屋'),
      {
        fontSize: '10px',
        color: '#ffe57f',
        fontStyle: 'bold',
        backgroundColor: '#091428cc',
        padding: { x: 5, y: 2 },
      },
    ).setOrigin(0.5).setDepth(16);
    stairSign.setData('textElevation3D', 1.68);

    // ── Sofa on a round rug (front-left) ──
    this.drawRect(g, 1, 7, 3, 4, 0x5566cc, 0x3344aa);
    this.addSolid(1, 7, 2, 10);

    // ── Plant (front-right corner) ──
    this.drawRect(g, 13, 10, 2, 2, 0x4a8040, 0x2a5a20);
    this.add.text(this.tile(13, 10).x + 32, this.tile(13, 10).y + 32, '🌿', { fontSize: '16px' }).setOrigin(0.5).setDepth(5);
    this.addSolid(13, 10, 14, 11);

    // ── Wall solids ──
    this.addSolid(0, 0, this.COLS - 1, 1);           // top wall (the model's back wall stands on row 1)
    this.addSolid(0, 0, 0, this.ROWS - 1);           // left wall
    this.addSolid(this.COLS - 1, 0, this.COLS - 1, this.ROWS - 1); // right wall
    this.addSolid(0, this.ROWS - 1, 6, this.ROWS - 1);             // bottom wall left of door
    this.addSolid(9, this.ROWS - 1, this.COLS - 1, this.ROWS - 1); // bottom wall right of door
  }

  protected setupNPCs() {
    const mom = this.createNPCGraphic(6, 7, 0xdd7799, 0x220011, true, 0) as HomeNPC;
    this.add.text(
      this.tile(6, 7).x + 16,
      this.tile(6, 7).y - 6,
      speakerName('Mom'), { fontSize: '10px', color: '#fff', backgroundColor: '#00000088', padding: { x: 3, y: 1 } }
    ).setOrigin(0.5, 1).setDepth(16);
    this.npcs.push(mom);

    // Invisible interactive hotspot at the foot of the 1F stairs so pressing SPACE / A
    // beside the stairs also climbs up to 2F (in addition to walking onto the steps).
    const sp = this.tile(11.0, 8.2);
    const stairHotspotG = this.add.graphics().setDepth(1).setData('no3d', true);
    const stairNpc: HomeNPC = {
      x: sp.x,
      y: sp.y,
      interactX: sp.x,
      interactY: sp.y,
      interactRadius: 48,
      graphic: stairHotspotG,
      bodyColor: 0,
      hairColor: 0,
      isFemale: false,
      facing: 0,
      isStairs: true,
    };
    this.npcs.push(stairNpc);
  }

  protected placePlayer() {
    const spawn = this.registry.get('playerHomeSpawn') as string | undefined;
    this.registry.remove('playerHomeSpawn');
    if (spawn === 'stairs') {
      // Foot of the 1F staircase, safely clear of Mom and the stair step trigger
      this.createPlayerGraphic(9.65, 7.75);
      return;
    }
    this.createPlayerGraphic(7, 11); // just inside the front door
  }

  private mountFloorBadge() {
    const W = this.scale.width;
    const H = this.scale.height;
    const safe = mobileSafeInsets(W, H);
    const badge = this.add.text(
      W - safe.right - 16,
      safe.top + 14,
      t('🏠 1F · Living Room', '🏠 1층 · 우리 집 거실', '🏠 1F · リビング'),
      {
        fontSize: '12px',
        color: '#ffe57f',
        fontStyle: 'bold',
        backgroundColor: '#091428dd',
        padding: { x: 10, y: 6 },
      },
    ).setOrigin(1, 0).setScrollFactor(0).setDepth(215);
    badge.setData('no3d', true);
  }

  private refreshInteractPromptLabel() {
    let nearest: HomeNPC | null = null;
    let nearestDist = Infinity;
    for (const npc of this.npcs as HomeNPC[]) {
      const tx = npc.interactX ?? npc.x;
      const ty = npc.interactY ?? npc.y;
      const d = Math.hypot(this.px - tx, this.py - ty);
      if (d < (npc.interactRadius ?? 52) && d < nearestDist) {
        nearest = npc;
        nearestDist = d;
      }
    }
    if (nearest?.isStairs) {
      this.interactPrompt.setText(
        t('SPACE — Go upstairs (2F)', 'SPACE — 2층 주인공의 방으로 올라가기', 'SPACE — 2階の自分の部屋へ上がる'),
      );
    } else if (nearest) {
      this.interactPrompt.setText(tr('SPACE  to talk'));
    }
  }

  protected onInteract(npc: NPC) {
    if ((npc as HomeNPC).isStairs) {
      this.ascendToBedroom();
      return;
    }

    const starterChosen = this.registry.get('starterChosen') as boolean | undefined;

    if (!starterChosen && !this.momTalked && !this.registry.get('metMomAboutSong')) {
      // First time — send player to Prof. Song
      this.momTalked = true;
      // Advance the top-left quest guide from "head home" → "go to the lab".
      this.registry.set('metMomAboutSong', true);
      this.dialog.show([
        'Mom: Oh, you\'re finally awake!',
        'Mom: Professor Song called earlier. Her lab is up in the north-east of town, right next to the Pokémon Center.',
        'Mom: She said she has something special for new trainers.',
        'Mom: You should go see her! But first...\nWould you like to rest before heading out?',
      ], () => {
        this.dialog.showChoice(
          () => {
            PartySystem.healAll(this.registry);
            this.registry.set('playerHealed', true);
            this.dialog.show([
              '...Your body feels refreshed!\nAll your Pokémon have been healed! ✨',
              'Mom: Now go see Professor Song — north-east of town, right beside the Pokémon Center! 💕',
            ]);
          },
          () => {
            this.dialog.show(['Mom: Okay! Don\'t forget to visit Professor Song. She\'s waiting! 💕']);
          }
        );
      });
    } else if (!starterChosen) {
      this.dialog.show([
        'Mom: Professor Song is waiting at the lab, honey!',
        'Mom: It\'s in the north-east, right next to the Pokémon Center — go choose your Pokémon! 💕',
      ]);
    } else {
      const hasShoes = this.registry.get('hasRunningShoes') as boolean | undefined;

      if (!hasShoes) {
        // First return after getting starter — give running shoes
        this.registry.set('hasRunningShoes', true);
        this.dialog.show([
          `Mom: So you chose ${this.registry.get('starterName') as string}! I'm so proud of you.`,
          'Mom: Oh, before you go — I almost forgot!',
          'Mom: I found these in the closet. They were your father\'s Running Shoes.',
          'Mom: Hold SHIFT while walking and you\'ll move much faster. 👟',
          'Mom: Now, would you like to rest before heading out?',
        ], () => {
          this.dialog.showChoice(
            () => {
              PartySystem.healAll(this.registry);
              this.registry.set('playerHealed', true);
              this.dialog.show([
                '...Your body feels refreshed!\nAll your Pokémon have been healed! ✨',
              ]);
            },
            () => {
              this.dialog.show(['Mom: Stay safe out there! I love you! 💕']);
            }
          );
        });
      } else {
        // Normal visit — rest offer
        this.dialog.show(
          ['Mom: Welcome home! Would you like to rest?'],
          () => {
            this.dialog.showChoice(
              () => {
                PartySystem.healAll(this.registry);
                this.registry.set('playerHealed', true);
                this.dialog.show([
                  'Mom: Good. Rest well, honey.',
                  '...Your body feels refreshed!\nAll your Pokémon have been healed! ✨',
                ]);
              },
              () => {
                this.dialog.show([
                  'Mom: Alright, no worries!',
                  'Mom: Come rest here whenever you want. 💕',
                ]);
              }
            );
          }
        );
      }
    }
  }

  private ascendToBedroom() {
    if (this.exiting) return;
    this.exiting = true;
    this.interactPrompt.setVisible(false);
    this.registry.set('playerRoomSpawn', 'stairs');

    // Visually step up onto the 1F staircase as the camera fades to 2F
    const climbTargetX = Math.min(this.offsetX + 12.05 * 32, this.px + 22);
    this.tweens.add({
      targets: this.playerG,
      x: climbTargetX,
      duration: 240,
      ease: 'Sine.easeInOut',
      onUpdate: (_tw, target, _k, current) => {
        const p = Math.min(1, Math.max(0, (current - this.px) / 22));
        target.setData('characterElevation3D', 0.30 * p);
      },
    });

    this.cameras.main.fadeOut(320, 0, 0, 0, () => {
      this.scene.start('PlayerRoomScene', { fromStairs: true });
    });
  }

  protected checkExit() {
    const { y } = this.tile(7, 12);
    if (this.py > y + 20) {
      if (this.registry.get('returnX') === undefined) {
        this.registry.set('returnX', HOME_EXTERIOR_RETURN_X);
        this.registry.set('returnY', HOME_EXTERIOR_RETURN_Y);
      }
      this.exitToWorld();
      return;
    }

    if (this.stairGuard || this.exiting) return;
    const rx = (this.px - this.offsetX) / 32;
    const rz = (this.py - this.offsetY) / 32;
    // Walking onto the bottom step threshold of the 1F stairs climbs up to 2F
    if (rx >= 11.08 && rx <= 12.45 && rz >= 6.32 && rz <= 9.95) {
      this.ascendToBedroom();
    }
  }
}
