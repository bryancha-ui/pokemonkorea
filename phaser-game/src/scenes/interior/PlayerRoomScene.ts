import Phaser from 'phaser';
import { BaseInteriorScene, NPC } from './BaseInteriorScene';
import { t } from '../../systems/i18n';
import { PartySystem } from '../../systems/PartySystem';
import { SaveManager } from '../../utils/SaveManager';
import { BADGES } from '../../data/Badges';
import { mapaeCount } from '../../data/Mapae';
import { playerTrainerName } from '../../data/CharacterSprite';
import { currentQuest } from '../../systems/QuestGuide';
import { mobileSafeInsets } from '../../systems/TouchControls';

type RoomSpotKind = 'stairs' | 'bed' | 'pc' | 'console' | 'bookshelf' | 'map';

interface RoomHotspot extends NPC {
  spotKind: RoomSpotKind;
  promptLabel: string;
}

/**
 * 2F Protagonist's Bedroom (`PlayerRoomScene`), connected directly to the 1F
 * living-room staircase in `PlayerHomeScene` (`cols 11..14, rows 6..9`).
 * Rendered in 3D by `buildPlayerRoom3D()` with a recessed 3D oak stairwell.
 */
export class PlayerRoomScene extends BaseInteriorScene {
  public clearSight3D = true;
  private stairGuard = false;
  private arrivedFromStairs = false;

  constructor() {
    super({ key: 'PlayerRoomScene' });
  }

  init(data?: { fromStairs?: boolean }) {
    this.arrivedFromStairs = !!data?.fromStairs || this.registry.get('playerRoomSpawn') === 'stairs';
    this.registry.remove('playerRoomSpawn');
  }

  create() {
    this.stairGuard = true;
    super.create();
    this.mountFloorBadge();

    this.time.delayedCall(520, () => {
      this.stairGuard = false;
    });

    SaveManager.save(this.registry, this.px, this.py, 'PlayerRoomScene');
  }

  update() {
    super.update();
    if (this.exiting || this.dialog.isOpen() || this.scene.isActive('MenuScene')) return;
    this.refreshHotspotPrompt();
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
    // 2D fallback floorplan (hidden in 3D mode while remaining authoritative for bounds)
    const g = this.add.graphics().setDepth(0);

    // Outer walls & warm oak floor
    this.drawFloor(g, 0, 0, this.COLS - 1, this.ROWS - 1, 0x67402c);
    this.drawFloor(g, 1, 1, this.COLS - 2, this.ROWS - 2, 0xdfb483);
    this.drawFloor(g, 0, 1, this.COLS - 1, 1, 0xf2e7d5);

    g.lineStyle(1, 0xc99c6b, 0.45);
    for (let r = 1; r < this.ROWS - 1; r++) {
      const p = this.tile(1, r);
      g.lineBetween(p.x, p.y, p.x + (this.COLS - 2) * 32, p.y);
    }

    // Center circular rug
    const rugCenter = this.tile(7.25, 7.25);
    g.fillStyle(0x324869, 0.9);
    g.fillEllipse(rugCenter.x, rugCenter.y, 4.3 * 32, 3.6 * 32);
    g.fillStyle(0xf6ead5, 0.95);
    g.fillEllipse(rugCenter.x, rugCenter.y, 3.6 * 32, 3.0 * 32);

    // Window (north wall)
    this.drawRect(g, 8.3, 0, 2.3, 1, 0x99dcff, 0xffffff);

    // Bed (top-left) + Nightstand
    this.drawRect(g, 1.1, 1.3, 2.8, 4.1, 0xd94f4e, 0x7a2e2e);
    this.drawRect(g, 1.2, 1.4, 2.6, 0.9, 0xfff8ec, 0xdfd3c0);
    this.drawRect(g, 4.1, 1.3, 0.9, 0.9, 0xc28552, 0x67402c);

    // Study & Gaming Desk + Chair
    this.drawRect(g, 5.25, 1.2, 2.85, 1.15, 0xc28552, 0x67402c);
    this.drawRect(g, 6.2, 2.55, 0.85, 0.8, 0x2e466e, 0x1b2b45);

    // Bookshelf & Map Chest (top-right)
    this.drawRect(g, 11.05, 1.2, 3.65, 1.0, 0x8b5a36, 0x56351e);

    // Wardrobe (mid-left) & TV + Console (bottom-left)
    this.drawRect(g, 1.08, 6.0, 1.15, 2.4, 0xc28552, 0x67402c);
    this.drawRect(g, 1.2, 9.65, 2.95, 1.1, 0x3b2d26, 0x1f1713);

    // Potted plant (front-right)
    this.drawRect(g, 13.45, 10.45, 1.0, 1.0, 0x3b9660, 0x235c3a);

    // Stairwell descending to 1F (right wall: cols 11..14, rows 6..9)
    this.drawRect(g, 11, 6, 4, 3.85, 0xb98556, 0x67402c);
    for (let i = 0; i < 6; i++) {
      g.lineStyle(2, 0x67402c, 0.95);
      const sx = this.tile(11 + i * 0.62, 6).x;
      const sy = this.tile(11, 6).y;
      g.lineBetween(sx, sy + 4, sx, sy + 3.85 * 32 - 4);
    }

    // 3D floating stairwell sign (depth > 10 so OverworldMirror renders as billboard)
    const stairSignPos = this.tile(11.55, 7.9);
    const stairLabel = this.add.text(
      stairSignPos.x,
      stairSignPos.y,
      t('↓ 1F Home', '↓ 1층 거실', '↓ 1F リビング'),
      {
        fontSize: '10px',
        color: '#ffe57f',
        fontStyle: 'bold',
        backgroundColor: '#091428cc',
        padding: { x: 5, y: 2 },
      },
    ).setOrigin(0.5).setDepth(16);
    stairLabel.setData('textElevation3D', 1.32);

    // ── Exact Collision Volumes (aligned 1:1 with PlayerRoom3D.ts) ──
    this.addRoomBox(0, 0, 16, 1.15);        // North wall
    this.addRoomBox(0, 0, 1.02, 13);        // West wall
    this.addRoomBox(14.98, 0, 16, 13);      // East wall
    this.addRoomBox(0, 12.12, 16, 13);      // South cutaway sill (no exterior door on 2F)

    this.addRoomBox(1.10, 1.15, 3.92, 5.42);   // Cozy bed
    this.addRoomBox(4.08, 1.15, 5.02, 2.20);   // Bedside nightstand
    this.addRoomBox(5.24, 1.15, 8.12, 2.38);   // Study & gaming PC desk
    this.addRoomBox(6.20, 2.52, 7.05, 3.32);   // Swivel chair
    this.addRoomBox(11.04, 1.15, 14.72, 2.20); // Bookshelf & storage bench under Onnuri map
    this.addRoomBox(1.05, 5.98, 2.24, 8.46);   // Wardrobe & backpack
    this.addRoomBox(1.20, 9.62, 4.16, 10.76);  // TV stand & docked game console
    this.addRoomBox(13.48, 10.45, 14.45, 11.40); // Potted monstera

    // Stairwell railings & deep steps (leaving west landing mouth x=11.0..12.15, z=6.28..9.58 open!)
    this.addRoomBox(10.96, 5.94, 15.0, 6.28);  // North oak balustrade
    this.addRoomBox(10.96, 9.58, 15.0, 9.94);  // South oak balustrade
    this.addRoomBox(12.18, 6.28, 15.0, 9.58);  // Lower descending steps
  }

  private makeHotspot(
    spotKind: RoomSpotKind,
    col: number,
    row: number,
    radius: number,
    promptLabel: string,
  ): RoomHotspot {
    const p = this.tile(col, row);
    const g = this.add.graphics().setDepth(1).setData('no3d', true);
    return {
      x: p.x,
      y: p.y,
      interactX: p.x,
      interactY: p.y,
      interactRadius: radius,
      graphic: g,
      bodyColor: 0,
      hairColor: 0,
      isFemale: false,
      facing: 0,
      spotKind,
      promptLabel,
    };
  }

  protected setupNPCs() {
    this.npcs.push(
      this.makeHotspot(
        'stairs',
        10.75,
        7.93,
        46,
        t('SPACE — Go downstairs (1F)', 'SPACE — 1층 거실로 내려가기', 'SPACE — 1階リビングへ降りる'),
      ),
      this.makeHotspot(
        'bed',
        3.95,
        3.55,
        48,
        t('SPACE — Rest in bed', 'SPACE — 침대에서 쉬기', 'SPACE — ベッドで休む'),
      ),
      this.makeHotspot(
        'pc',
        6.65,
        3.35,
        46,
        t('SPACE — Check Trainer PC', 'SPACE — 트레이너 PC 확인', 'SPACE — トレーナーPCを見る'),
      ),
      this.makeHotspot(
        'console',
        2.75,
        9.35,
        46,
        t('SPACE — Check Game Console', 'SPACE — 게임기 조사하기', 'SPACE — ゲーム機を調べる'),
      ),
      this.makeHotspot(
        'bookshelf',
        12.15,
        2.45,
        44,
        t('SPACE — Read Bookshelf', 'SPACE — 책장 살펴보기', 'SPACE — 本棚を読む'),
      ),
      this.makeHotspot(
        'map',
        13.98,
        2.45,
        44,
        t('SPACE — View Onnuri Map', 'SPACE — 온누리 지도 보기', 'SPACE — オンヌリ地図を見る'),
      ),
    );
  }

  protected placePlayer() {
    if (this.arrivedFromStairs) {
      // Top landing right beside the 2F stairwell
      this.createPlayerGraphic(9.55, 7.45);
      return;
    }

    // Resume saved position if the player saved inside PlayerRoomScene
    const lastScene = this.registry.get('lastScene') as string | undefined;
    const sx = this.registry.get('playerX') as number | undefined;
    const sy = this.registry.get('playerY') as number | undefined;
    if (lastScene === 'PlayerRoomScene' && typeof sx === 'number' && typeof sy === 'number') {
      const rx = (sx - this.offsetX) / 32;
      const rz = (sy - this.offsetY) / 32;
      const inBounds = rx > 1.3 && rx < 14.5 && rz > 1.5 && rz < 11.8;
      const onStairs = rx >= 10.9 && rz >= 6.1 && rz <= 9.8;
      if (inBounds && !onStairs && !this.collidesAt(sx, sy)) {
        this.createPlayerGraphic(rx - 0.5, rz - 0.5);
        return;
      }
    }

    // Fresh New Game wake-up spot right beside the protagonist's bed!
    this.registry.set('playerRoomVisited', true);
    this.createPlayerGraphic(4.25, 3.35);
  }

  private refreshHotspotPrompt() {
    let nearest: RoomHotspot | null = null;
    let nearestDist = Infinity;
    for (const npc of this.npcs as RoomHotspot[]) {
      const tx = npc.interactX ?? npc.x;
      const ty = npc.interactY ?? npc.y;
      const d = Math.hypot(this.px - tx, this.py - ty);
      if (d < (npc.interactRadius ?? 48) && d < nearestDist) {
        nearest = npc;
        nearestDist = d;
      }
    }
    if (nearest) {
      this.interactPrompt.setText(nearest.promptLabel);
    }
  }

  private mountFloorBadge() {
    const W = this.scale.width;
    const H = this.scale.height;
    const safe = mobileSafeInsets(W, H);
    const badge = this.add.text(
      W - safe.right - 16,
      safe.top + 14,
      t('🏠 2F · Your Room', '🏠 2층 · 주인공의 방', '🏠 2F · 自分の部屋'),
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

  protected onInteract(npc: NPC) {
    const spot = npc as RoomHotspot;
    switch (spot.spotKind) {
      case 'stairs':
        this.descendToLivingRoom();
        return;
      case 'bed':
        this.interactBed();
        return;
      case 'pc':
        this.interactPc();
        return;
      case 'console':
        this.dialog.show([
          t(
            'A sleek two-tone game console is docked right next to the TV!',
            'TV 옆 독에 빨강·하늘색 투톤 컨트롤러가 꽂힌 최신 콘솔 게임기가 연결되어 있다!',
            'テレビの横に赤と水色のコントローラーが付いた最新ゲーム機が接続されている！',
          ),
          t(
            'On screen, a young trainer is sprinting across a sunlit mountain pass… Time to make your own adventure out there!',
            '화면 속 트레이너가 햇살 가득한 고갯길을 달리고 있다… 좋아, 이제 나만의 진짜 모험을 떠나 볼까!',
            '画面の中でトレーナーが陽光の峠を駆け抜けている…よし、自分の冒険に出かけよう！',
          ),
        ]);
        return;
      case 'bookshelf':
        this.dialog.show([
          t(
            'Your bookshelf is packed with Pokémon type charts, adventure journals, and collector Poké Ball replicas.',
            '책장에는 포켓몬 상성 도감과 모험 일지, 수집용 몬스터볼 모형, 그리고 반짝이는 트로피가 정성껏 진열되어 있다.',
            '本棚にはポケモンのタイプ相性表や冒険日誌、モンスターボールの模型が並んでいる。',
          ),
          t(
            'Trainer Note: "Hold SHIFT with Running Shoes to sprint, press C to ride your Bike, and open the Menu with M!"',
            '트레이너 메모: "러닝슈즈 획득 후 SHIFT로 달리기, 자전거는 C키, 가방·포켓몬·타운맵 메뉴는 M키!"',
            'トレーナーメモ：「ランニングシューズ入手後はSHIFTでダッシュ、自転車はC、メニューはM！」',
          ),
        ]);
        return;
      case 'map':
        this.dialog.show([
          t(
            'A framed illustrated map of the Onnuri Peninsula hangs on the wall.',
            '벽에 액자로 장식된 온누리 반도 전체 지도가 걸려 있다.',
            '壁に額装されたオンヌリ半島の地図が飾られている。',
          ),
          t(
            'From Waterfall City in the heart of the land, routes stretch south to Jeju Island and north toward the sacred peaks.',
            '고향인 폭포시티를 중심으로 여덟 체육관 도시와 남쪽 바다 건너 제주, 그리고 북방 어사대와 성스러운 봉우리까지 한눈에 펼쳐져 있다.',
            '故郷のウォーターフォールシティから南の済州島、そして北方の聖なる峰まで道が続いている。',
          ),
        ]);
        return;
    }
  }

  private interactBed() {
    const hasParty = !!this.registry.get('starterChosen');
    this.dialog.show([
      t(
        'Your cozy bed smells like warm sunshine. Would you like to lie down and take a rest?',
        '따스한 햇살 냄새가 나는 포근한 내 침대다. 잠시 누워서 푹 쉴까?',
        'お日さまの香りがするふかふかのベッドだ。少し横になって休もうか？',
      ),
    ], () => {
      this.dialog.showChoice(
        () => {
          this.exiting = true;
          this.cameras.main.fadeOut(260, 0, 0, 0, () => {
            PartySystem.healAll(this.registry);
            this.registry.set('playerHealed', true);
            SaveManager.save(this.registry, this.px, this.py, 'PlayerRoomScene');
            this.cameras.main.fadeIn(280, 0, 0, 0, () => {
              this.exiting = false;
              this.dialog.show([
                hasParty
                  ? t(
                      '…You rested in your bed! You and all your Pokémon are back to full energy! ✨',
                      '…푹 쉬고 나니 몸이 개운해졌다!\n파티 포켓몬들의 체력과 PP도 모두 회복되었다! ✨',
                      '…ぐっすり休んで元気いっぱい！\n手持ちのポケモンもみんな全回復した！ ✨',
                    )
                  : t(
                      '…You stretched out and rested for a moment. You feel completely refreshed! ✨',
                      '…잠시 눈을 붙이고 일어났다. 온몸이 한결 개운하다! ✨',
                      '…少し休んですっかりリフレッシュした！ ✨',
                    ),
              ]);
            });
          });
        },
        () => {},
      );
    });
  }

  private interactPc() {
    const trainer = playerTrainerName(this.registry);
    const badges = BADGES.filter(b => !!this.registry.get(b.flag)).length;
    const mapae = mapaeCount(this.registry);
    const quest = currentQuest(this.registry, 'PlayerRoomScene');
    this.dialog.show([
      t(
        `💻 ${trainer}'s PC — Onnuri Trainer OS is humming quietly on the ultrawide monitor.`,
        `💻 ${trainer}의 PC — 울트라와이드 모니터에 온누리 트레이너 OS가 켜져 있다.`,
        `💻 ${trainer}のパソコン — ワイドモニターにオンヌリ・トレーナーOSが表示されている。`,
      ),
      t(
        `Adventure Record · Gym Badges: ${badges}/8` + (mapae > 0 ? ` · Northern Mapae: ${mapae}/8` : ''),
        `모험 기록 · 체육관 배지: ${badges}/8` + (mapae > 0 ? ` · 북부 마패: ${mapae}/8` : ''),
        `冒険記録 · ジムバッジ: ${badges}/8` + (mapae > 0 ? ` · 北部マペ: ${mapae}/8` : ''),
      ),
      `📌 ${quest.title}: ${quest.detail}`,
    ]);
  }

  protected checkExit() {
    if (this.stairGuard || this.exiting) return;
    const rx = (this.px - this.offsetX) / 32;
    const rz = (this.py - this.offsetY) / 32;
    // Walking onto the top steps of the 2F stairwell (cols 11..12.3, rows 6.3..9.55)
    // automatically descends the stairs to the 1F living room.
    if (rx >= 11.08 && rx <= 12.45 && rz >= 6.28 && rz <= 9.58) {
      this.descendToLivingRoom();
    }
  }

  private descendToLivingRoom() {
    if (this.exiting) return;
    this.exiting = true;
    this.interactPrompt.setVisible(false);
    this.registry.set('playerHomeSpawn', 'stairs');

    // Visually step down onto the 3D oak treads as the camera fades to 1F
    const stepTargetX = Math.min(this.offsetX + 11.95 * 32, this.px + 22);
    this.tweens.add({
      targets: this.playerG,
      x: stepTargetX,
      duration: 240,
      ease: 'Sine.easeInOut',
      onUpdate: (_tw, target, _k, current, _prev) => {
        const p = Math.min(1, Math.max(0, (current - this.px) / 22));
        target.setData('characterElevation3D', -0.26 * p);
      },
    });

    this.cameras.main.fadeOut(320, 0, 0, 0, () => {
      this.scene.start('PlayerHomeScene');
    });
  }
}
