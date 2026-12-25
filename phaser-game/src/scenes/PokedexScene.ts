import Phaser from 'phaser';
import { caughtOriginForDexKey, POKEDEX, POKEDEX_COUNT, DexEntry } from '../data/Pokedex';
import { DexTracker } from '../systems/DexTracker';
import { TYPE_COLORS } from '../data/StarterData';
import { t, tr, pokeName, typeName, abilityName } from '../systems/i18n';
import { localizedCaughtLocation } from '../data/PokemonOrigin';
import { featureModel } from '../engine3d/EventStage';
import { HisuiSurveySystem, openHisuiCraftingModal } from '../systems/HisuiSurveySystem';
import { playPokemonCry } from '../systems/PokemonCry';

const PER_PAGE = 12;     // 3 columns × 4 rows
const COLS = 3;

/**
 * Pokémon Legends: Arceus inspired Hisui Survey Field Guide Pokédex (히스이 조사 수첩·온누리 도감):
 * Hand-bound deep indigo leather cover, warm hanji/washi parchment notebook pages,
 * Survey Corps Rank (0★–10★), Research Level 0–10 & Vermilion `연구완료` seal stamps,
 * Laventon Research Tasks checklist, and live 3D creature models.
 */
export class PokedexScene extends Phaser.Scene {
  private page = 0;
  private parentKey = 'MenuScene';
  private listContainer!: Phaser.GameObjects.Container;
  private detailContainer?: Phaser.GameObjects.Container;
  private detailEntryKey?: string;
  private pageText!: Phaser.GameObjects.Text;
  private leftKey!: Phaser.Input.Keyboard.Key;
  private rightKey!: Phaser.Input.Keyboard.Key;
  private escKey!: Phaser.Input.Keyboard.Key;
  private spaceKey!: Phaser.Input.Keyboard.Key;

  private get W() { return this.scale.width; }
  private get H() { return this.scale.height; }

  constructor() { super('PokedexScene'); }

  init(data: { parentKey?: string }) { this.parentKey = data.parentKey ?? 'MenuScene'; }

  create() {
    this.scene.bringToTop();
    DexTracker.syncCaughtFromParty(this.registry);
    this.cameras.main.fadeIn(150);

    // Deep Hisui Survey Indigo leather book binding + warm Washi-Parchment open spread
    this.add.rectangle(this.W / 2, this.H / 2, this.W, this.H, 0x101a2d, 0.98);
    const frame = this.add.graphics();
    frame.fillStyle(0xf2e8d2, 0.98);
    frame.fillRoundedRect(20, 86, this.W - 40, this.H - 144, 14);
    frame.lineStyle(2.5, 0xc99f44, 0.92);
    frame.strokeRoundedRect(20, 86, this.W - 40, this.H - 144, 14);
    frame.lineStyle(1, 0x8d7b5e, 0.45);
    frame.strokeRoundedRect(26, 92, this.W - 52, this.H - 156, 10);

    // Survey Corps Rank badge on top-left of indigo binding
    const rankInfo = HisuiSurveySystem.surveyRank(this.registry);
    const rankBox = this.add.graphics();
    rankBox.fillStyle(0x182947, 0.96);
    rankBox.fillRoundedRect(22, 14, 344, 58, 10);
    rankBox.lineStyle(1.6, 0xe2b652, 0.92);
    rankBox.strokeRoundedRect(22, 14, 344, 58, 10);

    this.add.text(36, 30,
      `★ ${rankInfo.starsText}  ${rankInfo.title}`,
      { fontSize: '15px', color: '#ffe89c', fontStyle: 'bold' }).setOrigin(0, 0.5);
    const ptsTarget = rankInfo.nextThreshold
      ? `${rankInfo.totalPoints} / ${rankInfo.nextThreshold} pt`
      : `${rankInfo.totalPoints} pt (MAX)`;
    this.add.text(36, 53,
      t(
        `Research Pts: ${ptsTarget}  ·  Lv.10 Complete: ${rankInfo.completedSpecies}`,
        `연구 포인트: ${ptsTarget}  ·  연구완료: ${rankInfo.completedSpecies}종`,
        `研究ポイント：${ptsTarget}  ·  研究完了：${rankInfo.completedSpecies}種`,
      ),
      { fontSize: '11px', color: '#9fe6d5', fontStyle: 'bold' }).setOrigin(0, 0.5);

    // Header on indigo Onnuri Pokédex binding
    const seen = DexTracker.seenCount(this.registry);
    const caught = DexTracker.caughtCount(this.registry);
    this.add.text(this.W / 2 + 40, 29, t('📖  ONNURI POKÉDEX', '📖  온누리 포켓몬 도감', '📖  オンヌリポケモン図鑑'), {
      fontSize: '23px', color: '#ffe89c', fontStyle: 'bold',
      stroke: '#09101c', strokeThickness: 4,
    }).setOrigin(0.5);
    this.add.text(this.W / 2 + 40, 58, t(
      `Seen ${seen}    ·    Caught ${caught}    ·    Total ${POKEDEX_COUNT}`,
      `발견 ${seen}    ·    포획 ${caught}    ·    전체 ${POKEDEX_COUNT}`,
      `見つけた数 ${seen}    ·    捕まえた数 ${caught}    ·    全 ${POKEDEX_COUNT}`,
    ), {
      fontSize: '13.5px', color: '#e6d8b8', fontStyle: 'bold',
    }).setOrigin(0.5);

    // Field Crafting quick button
    this.add.text(this.W - 134, 30, t('⚒ CRAFT', '⚒ 휴대 공작', '⚒ クラフト'), {
      fontSize: '13px', color: '#fff2bd', backgroundColor: '#29453c', padding: { x: 10, y: 5 }, fontStyle: 'bold',
    }).setOrigin(1, 0.5).setInteractive({ useHandCursor: true })
      .on('pointerdown', () => openHisuiCraftingModal(this));

    // Close button
    this.add.text(this.W - 24, 30, t('✕ CLOSE', '✕ 닫기'), {
      fontSize: '14px', color: '#dfd3b8', backgroundColor: '#1b2d4b', padding: { x: 10, y: 5 },
    }).setOrigin(1, 0.5).setInteractive({ useHandCursor: true })
      .on('pointerdown', () => this.close())
      .on('pointerover', function (this: Phaser.GameObjects.Text) { this.setColor('#ffe89c'); })
      .on('pointerout', function (this: Phaser.GameObjects.Text) { this.setColor('#dfd3b8'); });

    // Page controls
    this.add.text(38, this.H - 42, t('◀ PREV', '◀ 이전'), {
      fontSize: '15px', color: '#ffe89c', fontStyle: 'bold', backgroundColor: '#1b2d4b', padding: { x: 12, y: 5 },
    }).setInteractive({ useHandCursor: true }).on('pointerdown', () => this.changePage(-1));
    this.add.text(this.W - 38, this.H - 42, t('NEXT ▶', '다음 ▶'), {
      fontSize: '15px', color: '#ffe89c', fontStyle: 'bold', backgroundColor: '#1b2d4b', padding: { x: 12, y: 5 },
    }).setOrigin(1, 0).setInteractive({ useHandCursor: true }).on('pointerdown', () => this.changePage(1));
    this.pageText = this.add.text(this.W / 2, this.H - 36, '', {
      fontSize: '13px', color: '#efe3c6', fontStyle: 'bold',
    }).setOrigin(0.5);

    this.add.text(this.W / 2, this.H - 13, t(
      '← → page   ·   click an entry for Research Tasks & 3D specimen   ·   ESC to close',
      '← → 페이지   ·   항목 클릭 시 도감 연구 과제 및 3D 모델 확인   ·   ESC로 닫기',
      '← → ページ   ·   クリックで図鑑研究タスク＆3Dモデル   ·   ESCで閉じる',
    ), {
      fontSize: '11px', color: '#a8b6cc',
    }).setOrigin(0.5);

    this.listContainer = this.add.container(0, 0);

    this.leftKey  = this.input.keyboard!.addKey(Phaser.Input.Keyboard.KeyCodes.LEFT);
    this.rightKey = this.input.keyboard!.addKey(Phaser.Input.Keyboard.KeyCodes.RIGHT);
    this.escKey   = this.input.keyboard!.addKey(Phaser.Input.Keyboard.KeyCodes.ESC);
    this.spaceKey = this.input.keyboard!.addKey(Phaser.Input.Keyboard.KeyCodes.SPACE);
    this.input.keyboard!.on('keydown-M', () => this.close());

    this.renderPage();
  }

  update() {
    if (this.detailContainer) {
      if (Phaser.Input.Keyboard.JustDown(this.escKey)) this.closeDetail();
      else if (Phaser.Input.Keyboard.JustDown(this.spaceKey) && this.detailEntryKey) {
        playPokemonCry(this, this.detailEntryKey, 'pokedex');
      }
      return;
    }
    if (Phaser.Input.Keyboard.JustDown(this.leftKey))  this.changePage(-1);
    if (Phaser.Input.Keyboard.JustDown(this.rightKey)) this.changePage(1);
    if (Phaser.Input.Keyboard.JustDown(this.escKey))   this.close();
  }

  // ── Page grid (Hisui Washi-Parchment Field Entries) ────────────────────────

  private changePage(dir: number) {
    const maxPage = Math.ceil(POKEDEX_COUNT / PER_PAGE) - 1;
    this.page = Phaser.Math.Clamp(this.page + dir, 0, maxPage);
    this.renderPage();
  }

  private renderPage() {
    this.listContainer.removeAll(true);
    const maxPage = Math.ceil(POKEDEX_COUNT / PER_PAGE) - 1;
    this.pageText.setText(t(`Page ${this.page + 1} / ${maxPage + 1}`, `페이지 ${this.page + 1} / ${maxPage + 1}`));

    const start = this.page * PER_PAGE;
    const slice = POKEDEX.slice(start, start + PER_PAGE);
    const cellW = 382, cellH = 122;
    const gridW = COLS * cellW;
    const ox = (this.W - gridW) / 2 + cellW / 2;
    const oy = 104 + cellH / 2;

    slice.forEach((entry, i) => {
      const col = i % COLS, row = Math.floor(i / COLS);
      const x = ox + col * cellW;
      const y = oy + row * cellH;
      this.makeCell(entry, x, y, cellW - 16, cellH - 12);
    });
  }

  private makeCell(entry: DexEntry, x: number, y: number, w: number, h: number) {
    const seen   = DexTracker.isSeen(this.registry, entry.key);
    const caught = DexTracker.isCaught(this.registry, entry.key);
    const research = seen ? HisuiSurveySystem.speciesSummary(this.registry, entry.key) : null;

    // Individual Survey Field Card on warm washi paper
    const bg = this.add.rectangle(x, y, w, h, research?.complete ? 0xfff8e8 : caught ? 0xfaf4e4 : 0xe8dec7, 1)
      .setStrokeStyle(research?.complete ? 2.1 : caught ? 1.8 : 1.2, research?.complete ? 0xc83e2e : caught ? 0x243b64 : 0xb5a689);
    this.listContainer.add(bg);

    // Survey entry number
    this.listContainer.add(this.add.text(x - w / 2 + 10, y - h / 2 + 8,
      `No.${String(entry.num).padStart(3, '0')}`, {
        fontSize: '11px', color: '#566275', fontStyle: 'bold',
      }));

    // Research Level pill & Vermilion Hisui Completion Stamp (`연구완료`)
    if (seen && research) {
      if (research.complete) {
        const seal = this.add.text(x + w / 2 - 10, y - h / 2 + 14,
          t('💮 Lv.10 COMPLETE', '💮 연구완료 Lv.10', '💮 研究完了 Lv.10'),
          {
            fontSize: '10px',
            color: '#fff6ee',
            backgroundColor: '#b93425',
            padding: { x: 6, y: 2 },
            fontStyle: 'bold',
          }).setOrigin(1, 0.5);
        this.listContainer.add(seal);
      } else {
        const lvBadge = this.add.text(x + w / 2 - 10, y - h / 2 + 14,
          t(`Research Lv.${research.level}`, `연구 Lv.${research.level}`, `研究 Lv.${research.level}`),
          {
            fontSize: '10px',
            color: caught ? '#17385c' : '#5e5546',
            backgroundColor: caught ? '#dfeadf' : '#ddd2bb',
            padding: { x: 6, y: 2 },
            fontStyle: 'bold',
          }).setOrigin(1, 0.5);
        this.listContainer.add(lvBadge);
      }
    }

    // Creature illustration circle
    const sx = x - w / 2 + 44, sy = y + 6;
    const medallion = this.add.circle(sx, sy, 31, caught ? 0xede2c9 : 0xded3ba, 0.8)
      .setStrokeStyle(1, 0xc4b393, 0.7);
    this.listContainer.add(medallion);
    if (seen) {
      this.loadAndPlaceSprite(entry, sx, sy, caught);
    } else {
      this.listContainer.add(this.add.text(sx, sy, '?', {
        fontSize: '36px', color: '#9c8f76', fontStyle: 'bold',
      }).setOrigin(0.5));
    }

    // Sumi-ink name + elemental chips + research bar
    const nameX = x - w / 2 + 88;
    if (seen) {
      this.listContainer.add(this.add.text(nameX, y - 24, pokeName(entry.key, entry.name), {
        fontSize: '16px', color: caught ? '#172236' : '#4a5568', fontStyle: 'bold',
      }));
      const types = [entry.type1, entry.type2].filter(Boolean) as string[];
      types.forEach((tp, ti) => {
        const tx = nameX + ti * 64;
        this.listContainer.add(this.add.rectangle(tx + 26, y + 3, 56, 16, TYPE_COLORS[tp] ?? 0x666666, 1)
          .setStrokeStyle(1, 0x1d2636, 0.25));
        this.listContainer.add(this.add.text(tx + 26, y + 3, typeName(tp).toUpperCase(),
          { fontSize: '9px', color: '#fff', fontStyle: 'bold' }).setOrigin(0.5));
      });
      if (research) {
        const barW = 148;
        const pct = Phaser.Math.Clamp(research.level / 10, 0, 1);
        this.listContainer.add(this.add.rectangle(nameX + barW / 2, y + 25, barW, 6, 0xd4c7ad, 1));
        if (pct > 0) {
          this.listContainer.add(this.add.rectangle(
            nameX,
            y + 25,
            barW * pct,
            6,
            research.complete ? 0xc83e2e : 0x2c6e60,
            1,
          ).setOrigin(0, 0.5));
        }
      }
      if (entry.legendary) {
        this.listContainer.add(this.add.text(x + w / 2 - 12, y + 25, t('★ Legendary', '★ 전설'), {
          fontSize: '10px', color: '#a86414', fontStyle: 'bold',
        }).setOrigin(1, 0.5));
      }
    } else {
      this.listContainer.add(this.add.text(nameX, y - 8, '??????', {
        fontSize: '16px', color: '#8b7e66', fontStyle: 'bold',
      }));
    }

    if (seen) {
      bg.setInteractive({ useHandCursor: true })
        .on('pointerover', () => bg.setFillStyle(0xfffaf0).setStrokeStyle(2.2, 0xd8a642))
        .on('pointerout', () => bg
          .setFillStyle(research?.complete ? 0xfff8e8 : caught ? 0xfaf4e4 : 0xe8dec7)
          .setStrokeStyle(research?.complete ? 2.1 : caught ? 1.8 : 1.2, research?.complete ? 0xc83e2e : caught ? 0x243b64 : 0xb5a689))
        .on('pointerdown', () => this.openDetail(entry));
    }
  }

  private loadAndPlaceSprite(entry: DexEntry, x: number, y: number, caught: boolean, target?: Phaser.GameObjects.Container) {
    const key = `dex_${entry.key}`;
    const place = () => {
      if (!this.textures.exists(key)) return;
      const img = this.add.image(x, y, key);
      const tex = this.textures.get(key).getSourceImage();
      const dim = Math.max((tex.width as number) || 1, (tex.height as number) || 1);
      img.setScale(58 / dim);
      if (!caught) img.setTint(0x222634).setAlpha(0.55);
      (target ?? this.listContainer).add(img);
    };
    if (this.textures.exists(key)) { place(); return; }
    this.load.image(key, entry.spriteUrl);
    this.load.once('complete', place);
    this.load.start();
  }

  // ── Detail overlay (Laventon-Style Hisui Survey Report + Research Tasks + 3D Model) ─

  private openDetail(entry: DexEntry) {
    this.detailEntryKey = entry.key;
    playPokemonCry(this, entry.key, 'pokedex');
    const caught = DexTracker.isCaught(this.registry, entry.key);
    const research = HisuiSurveySystem.speciesSummary(this.registry, entry.key);
    const c = this.add.container(0, 0).setDepth(50);
    c.add(this.add.rectangle(this.W / 2, this.H / 2, this.W, this.H, 0x070c16, 0.80));

    const cx = this.W / 2, cy = this.H / 2;
    const pw = Math.min(960, this.W - 36);
    const ph = Math.min(560, this.H - 36);
    const panel = this.add.rectangle(cx, cy, pw, ph, 0xf6efe0, 0.99)
      .setStrokeStyle(3, 0x1d2d4a);
    const innerBorder = this.add.rectangle(cx, cy, pw - 16, ph - 16, 0x000000, 0)
      .setStrokeStyle(1.5, 0xd8ab4c, 0.88);
    const headerBar = this.add.rectangle(cx, cy - ph / 2 + 34, pw - 28, 46, 0x172742, 0.98);
    c.add([panel, innerBorder, headerBar]);

    const titleText = this.add.text(cx - pw / 2 + 28, cy - ph / 2 + 34,
      `No.${String(entry.num).padStart(3, '0')}  ${pokeName(entry.key, entry.name)}`,
      { fontSize: '21px', color: '#ffe89c', fontStyle: 'bold' }).setOrigin(0, 0.5);
    c.add(titleText);

    const cryBtn = this.add.text(
      titleText.x + titleText.width + 16,
      cy - ph / 2 + 34,
      t('🔊 CRY [SPACE]', '🔊 울음소리 [SPACE]', '🔊 鳴き声 [SPACE]'),
      {
        fontSize: '12px',
        color: '#fff6d8',
        backgroundColor: '#29486b',
        padding: { x: 9, y: 4 },
        fontStyle: 'bold',
      },
    ).setOrigin(0, 0.5).setInteractive({ useHandCursor: true });
    cryBtn.on('pointerdown', (
      _p: Phaser.Input.Pointer,
      _lx: number,
      _ly: number,
      ev: Phaser.Types.Input.EventData,
    ) => {
      ev.stopPropagation();
      playPokemonCry(this, entry.key, 'pokedex');
    });
    c.add(cryBtn);

    const bonusPct = Math.round((HisuiSurveySystem.researchCatchBonus(this.registry, entry.key) - 1) * 100);
    const statusBadge = research.complete
      ? t(`💮 RESEARCH COMPLETE (Lv.10 · Catch +${bonusPct}%)`, `💮 연구 완료 (Lv.10 · 포획률 +${bonusPct}%)`, `💮 研究完了 (Lv.10 · 捕獲率+${bonusPct}%)`)
      : t(`📋 Research Lv.${research.level}/10 (Catch +${bonusPct}%)`, `📋 도감 연구 Lv.${research.level}/10 (포획률 +${bonusPct}%)`, `📋 研究 Lv.${research.level}/10 (捕獲率+${bonusPct}%)`);
    c.add(this.add.text(cx + pw / 2 - 28, cy - ph / 2 + 34, statusBadge, {
      fontSize: '12.5px',
      color: research.complete ? '#ffd4ca' : '#a8f0df',
      backgroundColor: research.complete ? '#9e2b20' : '#1f423d',
      padding: { x: 10, y: 5 },
      fontStyle: 'bold',
    }).setOrigin(1, 0.5));

    // Left column: 3D Specimen Turntable + Species Profile & Field Observation Lore
    const leftCx = cx - pw / 2 + 132;
    const specTop = cy - ph / 2 + 178;
    c.add(this.add.rectangle(leftCx, specTop, 212, 208, 0xebe0c8, 0.96)
      .setStrokeStyle(1.5, 0xbca987));
    this.loadAndPlaceSpriteBig(entry, leftCx, specTop, caught, c);

    const types = [entry.type1, entry.type2].filter(Boolean) as string[];
    types.forEach((tp, ti) => {
      const tx = leftCx - (types.length === 2 ? 36 : 0) + ti * 72;
      c.add(this.add.rectangle(tx, specTop + 122, 66, 20, TYPE_COLORS[tp] ?? 0x666666, 1)
        .setStrokeStyle(1, 0x1a2436, 0.3));
      c.add(this.add.text(tx, specTop + 122, typeName(tp).toUpperCase(), {
        fontSize: '10px', color: '#fff', fontStyle: 'bold',
      }).setOrigin(0.5));
    });

    const rawOrigin = caughtOriginForDexKey(entry.key);
    const habitat = rawOrigin ? localizedCaughtLocation(rawOrigin) : t('Unknown location', '알 수 없는 장소', '不明な場所');
    const metaStartX = cx - pw / 2 + 26;
    let metaY = specTop + 146;
    if (entry.ability) {
      c.add(this.add.text(metaStartX, metaY,
        `${t('Ability', '특성')}: ${abilityName(entry.ability)}`,
        { fontSize: '12px', color: '#22385e', fontStyle: 'bold' }));
      metaY += 20;
    }
    c.add(this.add.text(metaStartX, metaY,
      `${t('Habitat', '서식지', '生息地')}: ${habitat}`,
      { fontSize: '11.5px', color: '#3b485e', fontStyle: 'bold', wordWrap: { width: 216 } }));
    metaY += 22;
    if (entry.evolvesTo) {
      const to = POKEDEX.find(e => e.key === entry.evolvesTo);
      c.add(this.add.text(metaStartX, metaY,
        t(
          `Evolves → ${to?.name ?? '???'} (Lv.${entry.evolvesAtLevel})`,
          `진화 → ${to ? pokeName(to.key, to.name) : '???'} (Lv.${entry.evolvesAtLevel})`,
          `進化 → ${to ? pokeName(to.key, to.name) : '???'} (Lv.${entry.evolvesAtLevel})`,
        ),
        { fontSize: '11.5px', color: '#9e3828', fontStyle: 'bold' }));
    }

    // Right column: Professor Laventon's Research Tasks Grid + Field Lore
    const rightLeft = cx - pw / 2 + 258;
    const rightW = pw - 286;
    const taskTop = cy - ph / 2 + 78;

    c.add(this.add.text(rightLeft, taskTop,
      t('📋  ONNURI POKÉDEX RESEARCH TASKS  (⏫ = Double Research Pts)', '📋  온누리 도감 연구 과제  (⏫ 표시는 연구 포인트 2배)', '📋  オンヌリ図鑑研究タスク （⏫は研究ポイント2倍）'),
      { fontSize: '13.5px', color: '#1b2d4b', fontStyle: 'bold' }));

    const rowH = 42;
    research.rows.forEach((row, idx) => {
      const ry = taskTop + 26 + idx * (rowH + 5) + rowH / 2;
      c.add(this.add.rectangle(rightLeft + rightW / 2, ry, rightW, rowH, 0xefe5ce, 0.96)
        .setStrokeStyle(1.1, row.completedTiers > 0 ? 0x3b6e5c : 0xc6b697));

      const boostIcon = row.doublePoints ? '⏫ ' : '  ·  ';
      c.add(this.add.text(rightLeft + 10, ry - 8,
        `${boostIcon}${row.label}`,
        { fontSize: '12.5px', color: row.doublePoints ? '#8e281d' : '#1d293d', fontStyle: 'bold' }).setOrigin(0, 0.5));

      c.add(this.add.text(rightLeft + 24, ry + 10,
        t(`Recorded: ${row.count}`, `달성 횟수: ${row.count}`, `達成数：${row.count}`),
        { fontSize: '10.5px', color: '#4d5b72', fontStyle: 'bold' }).setOrigin(0, 0.5));

      // Milestone tier stamp boxes along the right side of each row
      const boxW = 48;
      const gap = 6;
      const totalBoxesW = row.tiers.length * boxW + (row.tiers.length - 1) * gap;
      const startBoxX = rightLeft + rightW - 12 - totalBoxesW + boxW / 2;
      row.tiers.forEach((tierVal, ti) => {
        const bx = startBoxX + ti * (boxW + gap);
        const done = row.count >= tierVal;
        c.add(this.add.rectangle(bx, ry, boxW, 26, done ? 0xc83e2e : 0xe2d6bc, 1)
          .setStrokeStyle(1.2, done ? 0x8f2217 : 0xb3a284));
        c.add(this.add.text(bx, ry, done ? `✓ ${tierVal}` : `${tierVal}`, {
          fontSize: '11px',
          color: done ? '#fff8eb' : '#5e5545',
          fontStyle: 'bold',
        }).setOrigin(0.5));
      });
    });

    // Field Observation Notes at bottom-right
    const notesY = taskTop + 26 + research.rows.length * (rowH + 5) + 12;
    c.add(this.add.rectangle(rightLeft + rightW / 2, notesY + 46, rightW, 92, 0xfaf4e6, 0.96)
      .setStrokeStyle(1.1, 0xc9b796));
    c.add(this.add.text(rightLeft + 14, notesY + 12, tr(entry.dexText), {
      fontSize: '12.5px',
      color: '#1b2538',
      wordWrap: { width: rightW - 28 },
      lineSpacing: 5,
    }));

    c.add(this.add.text(cx, cy + ph / 2 - 18, t('[ ESC / click to go back ]', '[ ESC / 클릭하면 뒤로 ]'), {
      fontSize: '12px', color: '#4d5b73', fontStyle: 'bold',
    }).setOrigin(0.5));
    panel.setInteractive().on('pointerdown', () => this.closeDetail());
    this.detailContainer = c;
  }

  private loadAndPlaceSpriteBig(entry: DexEntry, x: number, y: number, caught: boolean, target: Phaser.GameObjects.Container) {
    const key = `dex_${entry.key}`;
    const place = () => {
      if (!this.textures.exists(key)) return;
      const img = this.add.image(x, y, key);
      const tex = this.textures.get(key).getSourceImage();
      const dim = Math.max((tex.width as number) || 1, (tex.height as number) || 1);
      img.setScale(164 / dim);
      if (!caught) {
        img.setTint(0x1f2533).setAlpha(0.62);
      } else {
        // Attach live 3D Hisui cel-shaded model turntable when available locally!
        featureModel(this, img, entry.key, 184);
      }
      target.add(img);
    };
    if (this.textures.exists(key)) { place(); return; }
    this.load.image(key, entry.spriteUrl);
    this.load.once('complete', place);
    this.load.start();
  }

  private closeDetail() {
    this.detailContainer?.destroy(true);
    this.detailContainer = undefined;
    this.detailEntryKey = undefined;
  }

  private close() {
    this.cameras.main.fadeOut(150, 0, 0, 0, () => {
      this.scene.stop();
      this.scene.resume(this.parentKey);
    });
  }
}
