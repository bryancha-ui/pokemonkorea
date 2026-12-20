import Phaser from 'phaser';
import { BaseInteriorScene, NPC } from './interior/BaseInteriorScene';
import { t } from '../systems/i18n';
import { PartySystem } from '../systems/PartySystem';
import { SaveManager } from '../utils/SaveManager';

type ShrineSpotKind = 'keeper' | 'musician' | 'chronicler' | 'incense' | 'pyeonjong' | 'pyeongyeong' | 'stele' | 'wash';

interface ShrineHotspot extends NPC {
  spotKind: ShrineSpotKind;
  promptLabel: string;
}

/**
 * Capitol City State Shrine / Jongmyo Royal Ancestral Sanctuary (`CapitolShrineScene`).
 * Rendered in full AAAA 3D by `buildCapitolShrine3D()` on an exact 20 × 16 interior
 * tile grid with royal Samdo spirit path, 10 entasis vermilion pillars, Ilwolobongdo
 * & 3 golden spirit chambers, Bronze Tripod Incense Ding blessing, Pyeonjong &
 * Pyeongyeong court instruments, and Founding Chronicle Tortoise Stele.
 */
export class CapitolShrineScene extends BaseInteriorScene {
  public clearSight3D = true;
  protected readonly COLS = 20;
  protected readonly ROWS = 16;
  protected returnSceneKey = 'CapitolCityScene';
  protected bgmKey = 'sudo';

  constructor() {
    super({ key: 'CapitolShrineScene' });
  }

  create() {
    super.create();
    SaveManager.save(this.registry, this.px, this.py, 'CapitolShrineScene');
  }

  update() {
    super.update();
    if (this.exiting || this.dialog.isOpen() || this.scene.isActive('MenuScene')) return;
    this.refreshShrinePrompt();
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
    // 2D fallback layout (suppressed in 3D mode while remaining authoritative for bounds)
    const g = this.add.graphics().setDepth(0);

    // Sanctuary perimeter & seasoned Korean zelkova floor planks
    this.drawFloor(g, 0, 0, this.COLS - 1, this.ROWS - 1, 0x3b2314);
    this.drawFloor(g, 1, 1, this.COLS - 2, this.ROWS - 2, 0x5c3b24);

    // Samdo (삼도 / 신로) triple granite & crimson brocade spirit path
    this.drawRect(g, 8.35, 3.8, 3.3, 11.4, 0xd8d3c8, 0x999286);
    this.drawRect(g, 9.42, 3.85, 1.16, 11.3, 0x8f1d22, 0xf2c456);

    // North Royal Sanctuary Dais + 3 Golden Spirit Chambers
    this.drawRect(g, 3.8, 1.1, 12.4, 2.65, 0xd7d2c8, 0x8b8378);
    this.drawRect(g, 4.3, 1.2, 11.4, 2.1, 0x3b2314, 0xf2c456);
    for (const sx of [5.0, 8.95, 13.0]) {
      this.drawRect(g, sx, 1.25, 2.05, 1.25, 0xa82820, 0xf2c456);
    }

    // Royal Ritual Offering Table & Bronze Tripod Incense Brazier
    this.drawRect(g, 8.35, 4.06, 3.3, 0.88, 0xa82820, 0xf2c456);
    this.drawRect(g, 9.48, 5.32, 1.04, 1.04, 0x9c783c, 0xf2c456);

    // 10 Entasis Vermilion Pillars
    for (const rz of [3.6, 6.2, 8.8, 11.4, 13.9]) {
      this.drawRect(g, 2.82, rz - 0.32, 0.66, 0.66, 0xa82820, 0xd7d2c8);
      this.drawRect(g, 16.52, rz - 0.32, 0.66, 0.66, 0xa82820, 0xd7d2c8);
    }

    // West Pyeonjong & East Pyeongyeong Court Instrument Galleries
    this.drawRect(g, 4.48, 6.95, 2.04, 0.9, 0xf2c456, 0xa82820);
    this.drawRect(g, 13.48, 6.95, 2.04, 0.9, 0x569b86, 0xa82820);
    this.drawRect(g, 14.94, 8.14, 0.62, 0.62, 0xa82820, 0xf1e5ce);

    // West Founding Chronicle Tortoise Stele & East Gwansewi Wash Basin
    this.drawRect(g, 4.82, 11.32, 1.26, 1.06, 0x565961, 0xd7d2c8);
    this.drawRect(g, 13.96, 11.38, 1.18, 0.92, 0x3b2314, 0xf2c456);

    // Open South Ceremonial Portal (x = 8.4..11.6)
    const dp = this.tile(8.4, this.ROWS - 1);
    g.fillStyle(0xd7d2c8, 1);
    g.fillRect(dp.x, dp.y, 3.2 * 32, 32);

    // ── Exact 1:1 Collision Volumes Matching CapitolShrine3D.ts ──
    this.addRoomBox(0, 0, 20, 1.12);          // North monumental wall
    this.addRoomBox(0, 0, 1.02, 16);          // West wall
    this.addRoomBox(18.98, 0, 20, 16);        // East wall
    this.addRoomBox(0, 15.10, 8.35, 16);      // South-west granite sill & portal pillar
    this.addRoomBox(11.65, 15.10, 20, 16);    // South-east granite sill & portal pillar

    // North Two-Tier Sanctuary Dais & 3 Spirit Tabernacles
    this.addRoomBox(3.80, 1.10, 16.20, 3.76);
    // Royal Ritual Offering Table (전안상) & Bronze Tripod Incense Ding (청동 향로)
    this.addRoomBox(8.32, 4.04, 11.68, 4.96);
    this.addRoomBox(9.46, 5.32, 10.54, 6.38);

    // 10 Entasis Vermilion Pillars
    for (const pz of [3.6, 6.2, 8.8, 11.4, 13.9]) {
      this.addRoomBox(2.80, pz - 0.34, 3.50, pz + 0.34);
      this.addRoomBox(16.50, pz - 0.34, 17.20, pz + 0.34);
    }

    // Four Sacred Korean Floor Lanterns (장명등)
    for (const [lx, lz] of [[7.55, 5.2], [12.45, 5.2], [7.55, 13.4], [12.45, 13.4]] as [number, number][]) {
      this.addRoomBox(lx - 0.26, lz - 0.26, lx + 0.26, lz + 0.26);
    }

    // Pyeonjong (편종), Pyeongyeong (편경) + Royal Drum (절고)
    this.addRoomBox(4.46, 6.95, 6.54, 7.86);
    this.addRoomBox(13.46, 6.95, 15.54, 7.86);
    this.addRoomBox(14.92, 8.12, 15.58, 8.78);

    // Founding Chronicle Tortoise Stele (공덕비) & Gwansewi Ritual Wash Stand (관세위)
    this.addRoomBox(4.80, 11.30, 6.10, 12.40);
    this.addRoomBox(13.94, 11.36, 15.16, 12.34);
  }

  private makeHotspot(
    spotKind: ShrineSpotKind,
    col: number,
    row: number,
    radius: number,
    promptLabel: string,
  ): ShrineHotspot {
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
    // 1. Chief Ritual Officiant (종묘 대축 제관) standing east of the Royal Offering Altar
    const keeper = this.createNPCGraphic(11.6, 5.4, 0x8f1d22, 0x1c1816, false, 0) as ShrineHotspot;
    keeper.spotKind = 'keeper';
    keeper.promptLabel = t('SPACE — Speak with Shrine Officiant', 'SPACE — 종묘 제관과 대화', 'SPACE — 宗廟祭官と話す');
    keeper.interactRadius = 54;
    this.add.text(
      keeper.x,
      keeper.y - 22,
      t('Shrine Officiant', '종묘 제관', '宗廟祭官'),
      { fontSize: '9px', color: '#ffe57f', backgroundColor: '#091428cc', padding: { x: 4, y: 1 } },
    ).setOrigin(0.5, 1).setDepth(16);
    this.npcs.push(keeper);

    // 2. Royal Court Musician (종묘제례악 악공) beside the Pyeonjong gilt-bronze bell rack
    const musician = this.createNPCGraphic(4.9, 8.3, 0x295f4e, 0x241a14, true, 0) as ShrineHotspot;
    musician.spotKind = 'musician';
    musician.promptLabel = t('SPACE — Speak with Court Musician', 'SPACE — 종묘 악공과 대화', 'SPACE — 宮廷楽師と話す');
    musician.interactRadius = 52;
    this.add.text(
      musician.x,
      musician.y - 22,
      t('Court Musician', '종묘 악공', '宮廷楽師'),
      { fontSize: '9px', color: '#9ff2dc', backgroundColor: '#091428cc', padding: { x: 4, y: 1 } },
    ).setOrigin(0.5, 1).setDepth(16);
    this.npcs.push(musician);

    // 3. Royal Shrine Chronicler (종묘 사관) studying the ancestral lineage near the east gallery
    const chronicler = this.createNPCGraphic(13.2, 10.1, 0x2e4c7d, 0x3b3532, false, 2) as ShrineHotspot;
    chronicler.spotKind = 'chronicler';
    chronicler.promptLabel = t('SPACE — Speak with Royal Chronicler', 'SPACE — 종묘 사관과 대화', 'SPACE — 宗廟史官と話す');
    chronicler.interactRadius = 52;
    this.add.text(
      chronicler.x,
      chronicler.y - 22,
      t('Royal Chronicler', '종묘 사관', '宗廟史官'),
      { fontSize: '9px', color: '#cfe6ff', backgroundColor: '#091428cc', padding: { x: 4, y: 1 } },
    ).setOrigin(0.5, 1).setDepth(16);
    this.npcs.push(chronicler);

    // Interactive sacred relics & court instruments
    this.npcs.push(
      this.makeHotspot(
        'incense',
        10.0,
        6.68,
        50,
        t('SPACE — Offer Incense & Receive Blessing', 'SPACE — 청동 향로에 분향하고 축복받기', 'SPACE — 青銅香炉に焼香して祝福を受ける'),
      ),
      this.makeHotspot(
        'pyeonjong',
        6.35,
        7.55,
        48,
        t('SPACE — Sound the Pyeonjong Royal Bells', 'SPACE — 편종(編鐘) 금종 울려 보기', 'SPACE — 編鐘の金鐘を鳴らす'),
      ),
      this.makeHotspot(
        'pyeongyeong',
        14.5,
        8.25,
        50,
        t('SPACE — Sound the Pyeongyeong Jade Chimes', 'SPACE — 편경(編磬) 옥경 울려 보기', 'SPACE — 編磬の玉磬を鳴らす'),
      ),
      this.makeHotspot(
        'stele',
        5.45,
        12.65,
        48,
        t('SPACE — Read Founding Chronicle Stele', 'SPACE — 종묘 공덕비 비문 읽기', 'SPACE — 宗廟功徳碑を読む'),
      ),
      this.makeHotspot(
        'wash',
        14.55,
        12.55,
        48,
        t('SPACE — Rinse Hands at Gwansewi Basin', 'SPACE — 관세위 대야에서 손 씻기', 'SPACE — 盥洗位で手を清める'),
      ),
    );
  }

  protected placePlayer() {
    const lastScene = this.registry.get('lastScene') as string | undefined;
    const sx = this.registry.get('playerX') as number | undefined;
    const sy = this.registry.get('playerY') as number | undefined;
    if (lastScene === 'CapitolShrineScene' && typeof sx === 'number' && typeof sy === 'number') {
      const rx = (sx - this.offsetX) / 32;
      const rz = (sy - this.offsetY) / 32;
      if (rx > 1.4 && rx < 18.6 && rz > 4.0 && rz < 14.5 && !this.collidesAt(sx, sy)) {
        this.createPlayerGraphic(rx - 0.5, rz - 0.5);
        return;
      }
    }
    // Spawn on the Samdo ceremonial entrance steps inside the south portal
    this.createPlayerGraphic(9.5, 13.7);
  }

  private refreshShrinePrompt() {
    let nearest: ShrineHotspot | null = null;
    let nearestDist = Infinity;
    for (const npc of this.npcs as ShrineHotspot[]) {
      const tx = npc.interactX ?? npc.x;
      const ty = npc.interactY ?? npc.y;
      const d = Math.hypot(this.px - tx, this.py - ty);
      if (d < (npc.interactRadius ?? 50) && d < nearestDist) {
        nearest = npc;
        nearestDist = d;
      }
    }
    if (nearest) {
      this.interactPrompt.setText(nearest.promptLabel);
    }
  }

  /** Synthesize authentic Joseon court pentatonic bell (편종) or jade stone (편경) harmonics. */
  private playCourtChime(kind: 'bronze' | 'jade' | 'blessing') {
    if (this.game.registry.get('bgmMuted')) return;
    const ctx = (this.sound as Phaser.Sound.WebAudioSoundManager)?.context;
    if (!ctx) return;
    if (ctx.state === 'suspended') void ctx.resume().catch(() => {});
    const now = ctx.currentTime;
    // Joseon Hwangjong pentatonic court scale (황종·태주·중려·임종·남려)
    const notes = kind === 'bronze'
      ? [523.25, 587.33, 698.46, 783.99]
      : kind === 'jade'
        ? [659.25, 783.99, 880.0, 1046.5]
        : [392.0, 523.25, 659.25, 783.99, 1046.5];

    notes.forEach((freq, idx) => {
      const t0 = now + idx * (kind === 'blessing' ? 0.11 : 0.15);
      const osc = ctx.createOscillator();
      const overtone = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = kind === 'jade' ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(freq, t0);
      overtone.type = 'sine';
      overtone.frequency.setValueAtTime(freq * (kind === 'bronze' ? 2.41 : 2.0), t0);

      const dur = kind === 'jade' ? 0.85 : 1.45;
      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.exponentialRampToValueAtTime(0.11, t0 + 0.014);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);

      const overGain = ctx.createGain();
      overGain.gain.setValueAtTime(kind === 'bronze' ? 0.045 : 0.025, t0);
      overGain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur * 0.65);

      osc.connect(gain);
      overtone.connect(overGain);
      overGain.connect(gain);
      gain.connect(ctx.destination);

      osc.start(t0);
      overtone.start(t0);
      osc.stop(t0 + dur + 0.05);
      overtone.stop(t0 + dur + 0.05);
    });
  }

  protected onInteract(npc: NPC) {
    const spot = npc as ShrineHotspot;
    switch (spot.spotKind) {
      case 'keeper':
        this.dialog.show([
          t(
            'Shrine Officiant: Welcome to Jongmyo, the State Ancestral Sanctuary of Onnuri.',
            '종묘 제관: 온누리의 국조와 역대 선왕·수호 트레이너들의 신위를 모신 종묘 정전(正殿)에 오신 것을 환영합니다.',
            '宗廟祭官: オンヌリの歴代先王と守護トレーナーの神位を祀る宗廟・正殿へようこそ。',
          ),
          t(
            'Shrine Officiant: Notice the three stone lanes of the Samdo beneath your feet — the raised center lane is reserved for ancestral spirits, while visitors walk respectfully alongside.',
            '종묘 제관: 발아래 삼도(三道) 가운데 높게 돋운 어도(신로)는 신령께서 오가시는 길이며, 뒤편 일월오봉도 아래 세 신실(神室)에는 태평성대를 지킨 서약이 잠들어 있습니다.',
            '宗廟祭官: 足元の三道のうち中央の高い神路は御霊の通り道であり、奥の日月五峰図の下には三つの神室が鎮座しています。',
          ),
          t(
            'Shrine Officiant: Offer incense at the Bronze Tripod Ding before the altar if your Pokémon grow weary — the sanctuary’s quiet grace restores every bond.',
            '종묘 제관: 여정으로 지친 포켓몬이 있다면 제단 앞 청동 향로에 분향해 보십시오. 고요한 종묘의 기운이 파티의 기력을 온전히 회복해 줄 것입니다.',
            '宗廟祭官: 旅で疲れたポケモンがいれば、祭壇前の青銅香炉に焼香してみてください。手持ちが全回復しますよ。',
          ),
        ]);
        return;

      case 'musician':
        this.playCourtChime('bronze');
        this.dialog.show([
          t(
            'Court Musician: These sixteen gilt-bronze bells are the Pyeonjong, paired across the hall with sixteen celadon jade chimes — the Pyeongyeong.',
            '종묘 악공: 서쪽의 열여섯 금종은 편종(編鐘), 동쪽의 열여섯 옥돌은 편경(編磬)이라 부릅니다. 쇠와 옥이 어우러져 천지의 조화를 울리는 종묘제례악의 핵심 악기지요.',
            '宗廟楽師: 西の十六の金鐘は編鐘、東の十六の玉石は編磬と呼ばれ、宗廟祭礼楽の要となる楽器です。',
          ),
          t(
            'Court Musician: Even fierce Dragon- and Ghost-type Pokémon grow serene when the Hwangjong court tone resonates between these vermilion pillars.',
            '종묘 악공: 배흘림 기둥 사이로 황종(黃鐘)의 맑은 울림이 퍼지면, 사나운 드래곤이나 고스트 포켓몬도 마음을 가라앉힌답니다.',
            '宗廟楽師: 朱塗りの柱の間に清らかな音色が響くと、荒ぶるポケモンたちも穏やかな心を取り戻すのです。',
          ),
        ]);
        return;

      case 'chronicler':
        this.dialog.show([
          t(
            'Royal Chronicler: Six centuries ago, the first sovereign and 나비할망 swore that trainers would stand beside Pokémon as partners, never conquerors.',
            '종묘 사관: 육백 년 전 초대 국조께서 나비할망과 맺은 첫 서약이 이곳 실록에 기록되어 있습니다 — "트레이너는 지배자가 아니라 포켓몬과 나란히 걷는 동반자이리라."',
            '宗廟史官: 六百年前、初代国王とナビハルマンが交わした「トレーナーは支配者ではなく伴走者である」という誓いがここに記されています。',
          ),
          t(
            'Royal Chronicler: Beyond the eight badges of Onnuri and the eight Mapae of the northern 어사대, the ancient spirits 풍백, 우사, and 운사 still remember that oath.',
            '종묘 사관: 온누리 여덟 체육관과 북방 어사대의 여덟 마패, 그리고 풍백·우사·운사 세 옛 정령의 전설까지 모두 이 정전의 맥과 이어져 있지요.',
            '宗廟史官: 八つのバッジと北方御史台の八つのマペ、そして風伯・雨師・雲師の伝承もすべてこの正殿の歴史と繋がっています。',
          ),
        ]);
        return;

      case 'incense': {
        this.playCourtChime('blessing');
        PartySystem.healAll(this.registry);
        this.registry.set('playerHealed', true);
        SaveManager.save(this.registry, this.px, this.py, 'CapitolShrineScene');
        this.cameras.main.flash(360, 255, 224, 150, false);
        this.dialog.show([
          t(
            'Warm sandalwood incense rises from the Bronze Tripod Ding toward the golden spirit chambers…',
            '청동 향로에서 은은한 백단향 연기가 피어올라 일월오봉도와 황금빛 신실 위로 고요히 퍼져 나간다…',
            '青銅の香炉から白檀の香りが立ち昇り、日月五峰図と黄金の神室へと静かに広がっていく…',
          ),
          t(
            '✨ The ancestral blessing of Jongmyo envelops you! All your Pokémon were restored to full HP and PP!',
            '✨ 종묘의 맑고 장엄한 축복이 감돌며 파티 포켓몬 전원의 체력과 PP가 완벽히 회복되었다!',
            '✨ 宗廟の荘厳な祝福に包まれ、手持ちのポケモン全員のHPとPPが全回復した！',
          ),
        ]);
        return;
      }

      case 'pyeonjong':
        this.playCourtChime('bronze');
        this.dialog.show([
          t(
            '🔔 The sixteen gilt-bronze bells of the Pyeonjong ring out in a deep, golden pentatonic chord that shimmers up to the Dancheong rafters.',
            '🔔 편종(編鐘)의 열여섯 황금 종이 장중하고 맑은 오음계 화음을 울리며 단청 대들보 끝까지 은은한 여운을 남긴다.',
            '🔔 編鐘の十六の金鐘が荘厳で澄んだ五音階の和音を響かせ、丹青の梁まで余韻が広がっていく。',
          ),
        ]);
        return;

      case 'pyeongyeong':
        this.playCourtChime('jade');
        this.dialog.show([
          t(
            '🎵 The L-shaped celadon jade stones of the Pyeongyeong chime like crystal mountain water — pure, unyielding, and timeless.',
            '🎵 편경(編磬)의 비취빛 경돌이 산속 옥수처럼 투명하고 청아한 울림을 토해 낸다. 세월이 흘러도 변치 않는 맑은 가락이다.',
            '🎵 編磬の翡翠色の玉石が、山の清水のように澄み切った音色を奏でた。',
          ),
        ]);
        return;

      case 'stele':
        this.dialog.show([
          t(
            '📜 Founding Chronicle Stele (종묘 공덕비): "Carved upon granite tortoise Bixi — Here rest the vows of those who sheltered land, sky, and Pokémon in harmony."',
            '📜 종묘 공덕비(功德碑): 화강암 귀부(龜趺) 위에 세워진 비석이다 — "하늘과 땅, 사람과 포켓몬의 조화를 수호한 역대 선현들의 뜻을 이곳 정전에 영원히 기리노라."',
            '📜 宗廟功徳碑: 花崗岩の亀趺の上に立つ石碑だ — 「天地と人とポケモンの調和を守り抜いた先賢の志をここに永遠に刻む。」',
          ),
        ]);
        return;

      case 'wash':
        this.dialog.show([
          t(
            '💧 Clear ceremonial water gleams inside the golden Gwansewi brass basin. Rinsing your fingertips leaves your mind calm and focused.',
            '💧 관세위(盥洗位) 유기 대야에 맑은 정화수가 담겨 있다. 손끝을 깨끗이 씻자 마음까지 차분하고 경건해진다.',
            '💧 盥洗位の真鍮鉢に清らかな水が湛えられている。指先を清めると心まで澄み渡った。',
          ),
        ]);
        return;
    }
  }

  protected checkExit() {
    const { y } = this.tile(9.5, this.ROWS - 1);
    if (this.py > y + 12) {
      this.exitToWorld();
    }
  }
}
