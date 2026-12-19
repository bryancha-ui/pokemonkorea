import { BaseInteriorScene, NPC } from './BaseInteriorScene';
import { BADGES } from '../../data/Badges';
import { PartySystem } from '../../systems/PartySystem';
import { SaveManager } from '../../utils/SaveManager';
import { t } from '../../systems/i18n';

export class TownHallScene extends BaseInteriorScene {
  private mayorNpc!: NPC;
  private clerkNpc!: NPC;
  private elderNpc!: NPC;

  public clearSight3D = true;
  // A complete Higgsfield-built civic hall (floor, walls, furniture). The 2D
  // room stays authoritative for collision and the pure-2D renderer.
  public flatTerrain3D = true;
  public interiorModel3D = {
    actorScale: 1.78,
    id: 'town-hall-interior',
    url: 'assets/map3d/interiors/town_hall.glb',
    x: 1, z: 1, width: 16, maxDepth: 11, entranceZ: 13,
    replaceLegacyTerrain: true,
    replacementGroundColor: 0xc9a77a,
    floorY: 0.39,
  };

  constructor() { super({ key: 'TownHallScene' }); }

  create() {
    super.create();
    SaveManager.save(this.registry, this.px, this.py, 'TownHallScene');
  }

  protected drawRoom(): void {
    const g = this.add.graphics().setDepth(0);

    // Warm timber & ivory civic walls + polished oak hall floor
    this.drawFloor(g, 0, 0, this.COLS - 1, this.ROWS - 1, 0x4b382a);
    this.drawFloor(g, 1, 1, this.COLS - 2, this.ROWS - 2, 0xead8b4);

    // Subtle oak plank lines
    g.lineStyle(1, 0xd4be94, 0.55);
    for (let r = 1; r < this.ROWS - 1; r++) {
      const p = this.tile(1, r);
      g.lineBetween(p.x, p.y, p.x + (this.COLS - 2) * 32, p.y);
    }

    // Ceremonial celadon-and-gold civic runner carpet up the center aisle
    this.drawRect(g, 6, 4, 4, 8, 0x2f6356, 0xd8b24c);

    // Hall title plaque & sunlit top windows
    this.drawRect(g, 2, 0, 3, 1, 0x9ad8ff, 0xf5efe0);
    this.drawRect(g, 11, 0, 3, 1, 0x9ad8ff, 0xf5efe0);
    this.add.text(
      this.scale.width / 2,
      this.tile(0, 0).y + 16,
      t('🏛️ Waterfall City Town Hall', '🏛️ 폭포시티 마을회관', '🏛️ 滝シティ 町役場・公民館'),
      { fontSize: '12px', color: '#ffe89c', fontStyle: 'bold', backgroundColor: '#1b2824cc', padding: { x: 8, y: 2 } },
    ).setOrigin(0.5).setDepth(10);

    // Furniture footprints follow the Higgsfield town-hall model
    // (assets/map3d/interiors/town_hall.glb) so collision matches the 3D room;
    // the flat shapes are the pure-2D fallback.
    this.drawFloor(g, 0, 1, this.COLS - 1, 1, 0xf3ead8); // back wall face

    // North Mayor's dais & civic desk (cols 5..10, rows 2..4)
    this.drawRect(g, 5, 2, 6, 3, 0x7c5130, 0x4d311b);
    this.drawRect(g, 6, 3, 4, 1, 0x5a3820, 0x3a2412);
    this.label('📜', 6, 3, 13);
    this.label('🖋️', 9, 3, 13);
    this.addSolid(5, 2, 10, 4);

    // West: reception counter + waiting bench
    this.drawRect(g, 1, 3, 4, 1, 0x6d4527, 0x462b17);
    this.addSolid(1, 3, 4, 3);
    this.drawRect(g, 1, 4, 2, 2, 0x8a6038, 0x5a3a1a);
    this.addSolid(1, 4, 2, 5);

    // East: clerk's records desk + stool
    this.drawRect(g, 12, 3, 3, 1, 0x7c5130, 0x4d311b);
    this.label('📋', 13, 3, 13);
    this.addSolid(12, 3, 14, 3);
    this.addSolid(12, 4, 13, 4);

    // Town-map table (west) and newspaper rack (east)
    this.drawRect(g, 3, 8, 3, 2, 0xb9915b, 0x7c5a32);
    this.label('🗺️', 4, 8, 13);
    this.addSolid(3, 8, 5, 9);
    this.drawRect(g, 11, 8, 3, 2, 0xb9915b, 0x7c5a32);
    this.label('📰', 12, 8, 13);
    this.addSolid(11, 8, 13, 9);

    // Corner potted plants
    this.drawRect(g, 1, 10, 2, 2, 0x3f7b44, 0x274f2b);
    this.label('🌿', 1, 10, 15);
    this.addSolid(1, 10, 2, 11);
    this.drawRect(g, 13, 10, 2, 2, 0x3f7b44, 0x274f2b);
    this.label('🌿', 14, 10, 15);
    this.addSolid(13, 10, 14, 11);

    // Entrance welcome mat (cols 7..8, row 12) — 2D only; the model has its own
    const legacyDoor = this.add.graphics().setDepth(1).setData('no3d', true);
    this.drawRect(legacyDoor, 7, 12, 2, 1, 0x8b6914, 0x4a3a0a);
    this.label('▼', 7, 12, 11, '#ffe44e');
    this.label('▼', 8, 12, 11, '#ffe44e');

    // Perimeter walls (the model's back wall stands on row 1)
    this.addSolid(0, 0, this.COLS - 1, 1);
    this.addSolid(0, 0, 0, this.ROWS - 1);
    this.addSolid(this.COLS - 1, 0, this.COLS - 1, this.ROWS - 1);
    this.addSolid(0, this.ROWS - 1, 6, this.ROWS - 1);
    this.addSolid(9, this.ROWS - 1, this.COLS - 1, this.ROWS - 1);
  }

  protected setupNPCs(): void {
    // 1. Mayor Kang behind the north civic desk (interacted across the desk at row 4)
    this.mayorNpc = this.createNPCGraphic(7.5, 2, 0x2f5d50, 0x4a4a52, false, 0);
    this.mayorNpc.graphic.setData('characterElevation3D', 0.24).setData('roomOffsetZ3D', 0.44);
    const deskPoint = this.tile(7, 4);
    this.mayorNpc.interactX = deskPoint.x + 16;
    this.mayorNpc.interactY = deskPoint.y + 8;
    this.mayorNpc.interactRadius = 56;
    this.add.text(
      this.tile(7.5, 2).x + 16,
      this.tile(7.5, 2).y - 6,
      t('Mayor Kang', '이장 강산', 'カン村長'),
      { fontSize: '10px', color: '#ffe89c', backgroundColor: '#00000099', padding: { x: 3, y: 1 } },
    ).setOrigin(0.5, 1).setDepth(16);
    this.npcs.push(this.mayorNpc);

    // 2. Town Clerk Miso beside the east records & tea counter
    this.clerkNpc = this.createNPCGraphic(11, 4, 0x3b7898, 0x241822, true, 2);
    this.add.text(
      this.tile(11, 4).x + 16,
      this.tile(11, 4).y - 6,
      t('Clerk Miso', '행정원 미소', '職員 ミソ'),
      { fontSize: '10px', color: '#cfefff', backgroundColor: '#00000088', padding: { x: 3, y: 1 } },
    ).setOrigin(0.5, 1).setDepth(16);
    this.npcs.push(this.clerkNpc);

    // 3. Village Elder by the west chronicle table
    this.elderNpc = this.createNPCGraphic(4, 7, 0x7b5c3e, 0xd8dce2, false, 3);
    this.add.text(
      this.tile(4, 7).x + 16,
      this.tile(4, 7).y - 6,
      t('Village Elder', '마을 어르신', '村のご隠居'),
      { fontSize: '10px', color: '#f3e5c8', backgroundColor: '#00000088', padding: { x: 3, y: 1 } },
    ).setOrigin(0.5, 1).setDepth(16);
    this.npcs.push(this.elderNpc);
  }

  protected placePlayer(): void {
    this.createPlayerGraphic(7, 11);
  }

  protected onInteract(npc: NPC): void {
    const badges = BADGES.filter(b => !!this.registry.get(b.flag)).length;
    const isChamp = !!this.registry.get('championDefeated');
    const northDone = !!this.registry.get('northLeagueDone');

    if (npc === this.mayorNpc) {
      if (northDone) {
        this.dialog.show([
          t(
            'Mayor Kang: Welcome back to Waterfall Town Hall, Grand Champion of both South and North!',
            '이장 강산: 남부와 북부 두 리그를 모두 제패한 자랑스러운 챔피언, 우리 폭포시티 마을회관에 어서 오게!',
            'カン村長: 南北二つのリーグを制した誇り高きチャンピオン、滝シティの公民館へようこそ！',
          ),
          t(
            'Mayor Kang: Your journey from our quiet waterfall square to the summit of Baekdusan is already recorded in the town chronicles!',
            '이장 강산: 이 조용한 폭포 광장에서 출발해 백두산 정상까지 이어진 자네의 발자취를 마을 연대기에 길이 남기고 있다네!',
            'カン村長: この静かな滝の広場から白頭山の頂まで続いた君の歩みは、町の年代記に永遠に刻まれているよ！',
          ),
        ]);
      } else if (isChamp) {
        this.dialog.show([
          t(
            'Mayor Kang: Ah, Onnuri Champion! Everyone in Waterfall City cheered when we heard your victory broadcast!',
            '이장 강산: 오오, 온누리 챔피언! 자네가 리그를 제패했다는 소식에 온 폭포시티 주민들이 잔치를 벌였다네!',
            'カン村長: おお、オンヌリチャンピオン！君の優勝ニュースに町中が大喜びだったよ！',
          ),
          t(
            'Mayor Kang: Notice the express coach parked on Main Street? It connects our town straight to Songhyeon in the north now.',
            '이장 강산: 중앙 도로 정류장에 선 고속버스 보았는가? 이제 우리 마을에서 북부 송현시티까지 바로 갈 수 있다네.',
            'カン村長: 中央通りの高速バスは見たかな？この町から北部のソンヒョンシティへ直行できるようになったんだ。',
          ),
        ]);
      } else {
        this.dialog.show([
          t(
            'Mayor Kang: Welcome to Waterfall City Town Hall! This hall keeps our community records and traveler guides.',
            '이장 강산: 폭포시티 마을회관에 어서 오게! 이곳은 마을의 역사와 여행자들을 위한 길잡이 기록을 보관하는 곳이지.',
            'カン村長: 滝シティ公民館へようこそ！ここは町の歴史や旅人の案内記録を保管している場所だよ。',
          ),
          t(
            `Mayor Kang: Let's see... you've earned ${badges} of 8 Gym Badges so far. Keep looking out for your Pokémon, and our town will always root for you!`,
            `이장 강산: 어디 보자… 지금까지 체육관 배지를 ${badges}개 모았구나. 언제나 포켓몬을 아끼며 나아가게. 온 마을이 자네를 응원하네!`,
            `カン村長: どれどれ…これまでにジムバッジを${badges}個集めたんだね。いつもポケモンを大切に、町みんなで応援しているよ！`,
          ),
        ]);
      }
      return;
    }

    if (npc === this.clerkNpc) {
      PartySystem.healAll(this.registry);
      this.dialog.show([
        t(
          'Clerk Miso: Welcome to the Town Hall hospitality counter! Please enjoy a cup of warm waterfall-herb tea while we refresh your team.',
          '행정원 미소: 마을회관 민원·휴게 창구에 오신 걸 환영합니다! 따뜻한 폭포 약초차를 드시는 동안 포켓몬들도 편히 쉬게 해 드릴게요.',
          '職員 ミソ: 公民館の案内・休憩窓口へようこそ！温かい滝ハーブ茶をどうぞ。ポケモンたちもゆっくり休ませてあげますね。',
        ),
        t(
          '✨ Your Pokémon rested warmly and had their HP & PP fully restored!',
          '✨ 포켓몬들이 편안히 쉬며 체력과 PP를 모두 회복했습니다!',
          '✨ ポケモンたちはゆっくり休んでHPとPPが全回復した！',
        ),
      ]);
      return;
    }

    this.dialog.show([
      t(
        'Village Elder: Long ago, travelers prayed at our great waterfall before setting out across the peninsula.',
        '마을 어르신: 옛날부터 여행자들은 한반도 여정을 떠나기 전 우리 마을의 큰 폭포 앞에서 무사 안녕을 기원했단다.',
        '村のご隠居: 昔から旅人たちは半島を巡る旅に出る前、この町の大きな滝で無事を祈ったものじゃ。',
      ),
      t(
        'Village Elder: South lies Jeju guarded by Nabihalmang, and far north rises sacred Baekdusan beneath Cheonji’s sky.',
        '마을 어르신: 남쪽 바다 건너 제주에는 나비할망의 전설이, 저 멀리 북쪽 끝 백두산 천지에는 하늘의 수호신 전설이 깃들어 있지.',
        '村のご隠居: 南の海を越えた済州にはナビハルマン、遥か北の白頭山・天池には天の守護神の伝説が息づいておるよ。',
      ),
    ]);
  }

  protected checkExit(): void {
    const { y } = this.tile(7, 12);
    if (this.py > y + 20) this.exitToWorld();
  }
}
