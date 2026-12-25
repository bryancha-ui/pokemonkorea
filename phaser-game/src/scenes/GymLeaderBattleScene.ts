import Phaser from 'phaser';
import { Pokemon, Move } from '../battle/Pokemon';
import {
  deckShowBattleActions, deckHideBattleActions, deckShowMoves, deckHideMoves, deckSetBattleMode,
} from '../systems/TouchControls';
import { MOBILE_ACTION_EVENT } from '../systems/TouchControls';
import { STARTERS, findForm } from '../data/StarterData';
import { fetchPokemon, fetchMove } from '../data/PokeAPI';
import { CORRPANDA_DATA, CORRPANDA_MOVES } from '../data/CustomPokemon';
import { PartySystem } from '../systems/PartySystem';
import { awardBenchExp } from '../systems/BattleExp';
import { buildFromEntry, buildReplacement, persistMovePP, persistSwitchOut, transferReplacementState } from '../systems/PartyBattle';
import { openSwitchPanel } from '../systems/SwitchPanel';
import { DexTracker } from '../systems/DexTracker';
import { ITEMS, Inventory, formatMoney, itemDef, itemName, useItemOnSlot } from '../systems/Items';
import { SaveManager } from '../utils/SaveManager';
import { portraitFor, fitPortrait } from '../data/BattlePortraits';
import { pushBgm, popBgm, stopBgm } from '../systems/Music';
import { createStruggleMove, executeBattleMove, pendingMoveFor } from '../systems/MoveEffects';
import { battle2DSpriteScale } from '../data/SpriteScale';
import { runLevelUpLearning, runBenchLevelUpLearning } from '../systems/MoveLearning';
import type { BenchLevelUp } from '../systems/BattleExp';
import { t, tr, pokeNameEn } from '../systems/i18n';
import { genderedName } from '../data/PokemonGender';
import { HisuiSurveySystem } from '../systems/HisuiSurveySystem';
import {
  HisuiBattleController, canMasterStyle, chooseEnemyMoveStyle,
  earnsAgileExtraTurn, setActiveMoveStyle, tagBattleSpecies,
} from '../systems/HisuiBattleStyle';
import { actsBefore, battleWeather } from '../systems/AbilitySystem';
import { mergeLearnset } from '../data/Learnsets';
import { BattleStatusBadge } from '../systems/BattleStatusBadge';
import { blackoutMessage, blackoutToCenter } from '../systems/Blackout';
import { queuePostBattleReward } from '../systems/PostBattleRewards';
import { configureBattleDialogText, createBattleHud, hpColor, modernButton, modernMoveButton, sortBattleBagItems, styleBattleDialogBar, syncBattleHudTypes, typeBattleDialog, type BattleHud } from '../systems/ProductionUi';
import { animateBattleHp, BATTLE_PACING } from '../systems/BattlePacing';
import { BossPotionAI, type BossPotionUse } from '../systems/BossTrainerItems';
import { playBattleEndTurn } from '../systems/BattleEndTurn';
import { chooseBattleMove } from '../systems/BattleAI';
import { battlePokemonModelKey, battlePokemonTextureKey, fitBattlePokemonSprite, setBattlePokemonSprite } from '../systems/BattlePokemonSprite';
import { playPokemonCry } from '../systems/PokemonCry';

type State = 'intro' | 'playerAction' | 'playerMove' | 'bag' | 'busy' | 'over';
const HP_W = 200;
const ENEMY_STAGE_X = 560;
const ENEMY_STAGE_Y = 130;

export class GymLeaderBattleScene extends Phaser.Scene {
  private player!: Pokemon;
  private enemy!: Pokemon;
  private activeSlot = 0;
  private participants = new Set<number>([0]);
  private battleTurn = 1;
  private lastEnemyMove = '';
  // Guards playerFainted against a duplicate trigger for the same KO and keeps
  // the forced replacement picker single-instance until the player chooses.
  private resolvingFaint = false;
  private bossPotionAI = new BossPotionAI('gym');

  // Leader's team (Umbreon → Murkrow → Corrpanda)
  private leaderTeam: Pokemon[] = [];
  private leaderSlot = 0;

  private state: State = 'intro';
  private dialogText!: Phaser.GameObjects.Text;
  private playerHpBar!: Phaser.GameObjects.Rectangle;
  private enemyHpBar!:  Phaser.GameObjects.Rectangle;
  private hpW = HP_W;   // bar width — widened on mobile to fill the enlarged name box
  private playerHpText!: Phaser.GameObjects.Text;
  private enemyHpText!:  Phaser.GameObjects.Text;
  private playerLvText!: Phaser.GameObjects.Text;
  private enemyLvText!:  Phaser.GameObjects.Text;
  private playerNameText!: Phaser.GameObjects.Text;
  private enemyNameText!:  Phaser.GameObjects.Text;
  private playerStatusBadge?: BattleStatusBadge;
  private enemyStatusBadge?: BattleStatusBadge;
  private playerBattleHud?: BattleHud;
  private enemyBattleHud?: BattleHud;
  private enemySprite!:  Phaser.GameObjects.Image;
  private playerSprite!: Phaser.GameObjects.Image;
  private leaderPortrait?: Phaser.GameObjects.Image;
  private actionPanel!:  Phaser.GameObjects.Container;
  private movePanel!:    Phaser.GameObjects.Container;
  private bagPanel!:     Phaser.GameObjects.Container;
  private bagPage = 0;
  private hudGroup: Phaser.GameObjects.GameObject[] = [];
  private spaceKey!: Phaser.Input.Keyboard.Key;
  private hisuiBattle?: HisuiBattleController;

  private W = 1280; private H = 720;

  constructor() { super('GymLeaderBattleScene'); }

  preload() {
    if (!this.textures.exists('corrpanda'))
      this.load.image('corrpanda', 'assets/corrpanda.png');
    // Leader Jin's battle portrait (shown during the intro).
    const jin = portraitFor('capitol-jin');
    if (jin && !this.textures.exists(jin.key)) this.load.image(jin.key, jin.url);
    STARTERS.forEach(s => { if (!this.textures.exists(s.spriteKey)) this.load.image(s.spriteKey, s.data.spriteUrl); });
    PartySystem.get(this.registry).forEach(e => {
      if (e.spriteKey && e.spriteUrl && !this.textures.exists(e.spriteKey))
        this.load.image(e.spriteKey, e.spriteUrl);
    });
  }

  async create() {
    this.hudGroup = [];
    this.cameras.main.fadeIn(500);
    this.state = 'intro';
    this.resolvingFaint = false;
    this.bagPage = 0;
    this.battleTurn = 1;
    this.lastEnemyMove = '';
    this.bossPotionAI = new BossPotionAI('gym');
    // Dark gym-leader battle theme; restore the ambient track when the fight ends.
    pushBgm(this, 'gymleader');
    deckSetBattleMode(true);   // battle is touch-only: hide the walking stick + A/B
    this.events.once('shutdown', () => { deckSetBattleMode(false); popBgm(this); deckHideBattleActions(); deckHideMoves(); });
    Inventory.ensureInit(this.registry);
    await this.buildTeams();
    this.drawBackground();
    this.createHUDs();
    this.hisuiBattle = new HisuiBattleController({
      scene: this,
      getPlayer: () => this.player,
      getEnemy: () => this.enemy,
      isMoveSelectionActive: () => this.state === 'playerMove',
    });
    this.createSprites();
    this.createDialogBox();
    this.createActionPanel();
    this.createMovePanel();
    this.createBagPanel();
    this.spaceKey = this.input.keyboard!.addKey(Phaser.Input.Keyboard.KeyCodes.SPACE);
    // Open party/bag menu anytime
    this.input.keyboard!.addKey(Phaser.Input.Keyboard.KeyCodes.M).on('down', () => this.scene.launch('MenuScene'));
    this.input.keyboard!.addKey(Phaser.Input.Keyboard.KeyCodes.B).on('down', () => this.scene.launch('MenuScene'));
    this.hideAllPanels();
    this.startIntro();
  }

  // ── Build teams ───────────────────────────────────────────────────────────

  private async buildTeams() {
    // Player — build from party slot 0 (party entry is the source of truth)
    PartySystem.syncSlot0FromStarter(this.registry);
    const party = PartySystem.get(this.registry);
    // Lead with the first NON-fainted Pokémon so a fainted lead never enters battle.
    this.activeSlot = Math.max(0, party.findIndex(e => e && e.hp > 0));
    if (party.length > 0) {
      this.player = buildFromEntry(party[this.activeSlot]);
      this.participants = new Set<number>([this.activeSlot]);
      tagBattleSpecies(this.player, party[this.activeSlot]?.spriteKey ?? this.player.data.id);
    } else {
      const key   = (this.registry.get('starterKey')   as string) ?? 'vipour';
      const level = (this.registry.get('starterLevel') as number) ?? 5;
      const def   = findForm(key) ?? STARTERS[1];
      this.player = new Pokemon(def.data, level,
        mergeLearnset(def.startingMoves, def.spriteKey, def.data.type1, def.data.type2, level));
      this.player.exp = (this.registry.get('starterExp') as number) ?? 0;
      tagBattleSpecies(this.player, def.spriteKey);
    }

    // Leader's team
    const [umbreonData, tackle, bite] = await Promise.all([
      fetchPokemon(197),  // Umbreon (dark, level 10)
      fetchMove('tackle'),
      fetchMove('bite'),
    ]);
    const [murkrowData, wingAtk, peck] = await Promise.all([
      fetchPokemon(198),  // Murkrow (dark/flying, level 12)
      fetchMove('wing-attack'),
      fetchMove('peck'),
    ]);

    for (const [id, d] of [[197, umbreonData], [198, murkrowData]] as [number, typeof umbreonData][]) {
      const tex = `gym-${id}`;
      if (!this.textures.exists(tex)) {
        this.load.image(tex, d.spriteUrl);
        await new Promise<void>(r => { this.load.once('complete', r); this.load.start(); });
      }
    }
    void bite; void peck;

    // Umbreon's real base def=110, spDef=130 are too tanky for early-game balance.
    // Cap them at 70/90 so players at level 12 have a fair fight.
    const umbreonBalanced = {
      ...umbreonData,
      baseHp:    75,   // real: 95
      baseDef:   70,   // real: 110
      baseSpDef: 90,   // real: 130
    };
    const murkrowBalanced = {
      ...murkrowData,
      baseHp: 60,      // real: 60 (unchanged)
      baseAtk: 75,     // real: 85 — slight reduction
    };

    this.leaderTeam = [
      new Pokemon(umbreonBalanced, 10, [tackle, bite]),
      new Pokemon(murkrowBalanced, 12, [wingAtk]),
      new Pokemon(CORRPANDA_DATA,  13, CORRPANDA_MOVES),
    ];
    // Pokédex: Jin's team is now seen
    DexTracker.markSeen(this.registry, 197);
    DexTracker.markSeen(this.registry, 198);
    DexTracker.markSeen(this.registry, 'corrpanda');
    tagBattleSpecies(this.leaderTeam[0], 197);
    tagBattleSpecies(this.leaderTeam[1], 198);
    tagBattleSpecies(this.leaderTeam[2], 'corrpanda');
    this.leaderSlot = 0;
    this.enemy = this.leaderTeam[0];
  }

  // ── Background ────────────────────────────────────────────────────────────

  private drawBackground() {
    // Explicitly identify this full-screen 2D artwork so BattleMirror always
    // removes it from the transparent Phaser layer in 3D mode.
    const g = this.add.graphics().setData('pk3dBackdrop', true);
    // Night city skyline
    g.fillGradientStyle(0x000022, 0x000022, 0x110033, 0x110033, 1);
    g.fillRect(0, 0, this.W, this.H * 0.65);
    // City silhouette
    g.fillStyle(0x0a0a22, 1);
    const buildings = [[0,400,120,200],[100,430,200,160],[200,350,280,240],[280,420,360,180],
                       [360,360,440,230],[440,410,520,190],[520,340,600,250],[600,400,680,200],
                       [680,370,760,220],[760,420,840,180],[840,350,920,240],[920,390,1000,210],
                       [1000,360,1100,230],[1100,400,1200,200],[1200,340,1280,260]];
    for (const [x1,y1,x2,y2] of buildings) {
      g.fillRect(x1, y1, x2-x1, this.H - y1);
      // Windows
      g.fillStyle(0xffee44, 0.4);
      for (let wy = y1 + 10; wy < Math.min(y1 + y2 - 10, this.H - 30); wy += 18)
        for (let wx = x1 + 5; wx < x2 - 5; wx += 14)
          if (Math.random() > 0.3) g.fillRect(wx, wy, 8, 10);
      g.fillStyle(0x0a0a22, 1);
    }
    // Ground
    g.fillStyle(0x1a0033, 1); g.fillRect(0, this.H * 0.60, this.W, this.H * 0.10);
    g.fillStyle(0x6600aa, 0.15);
    for (let x = 0; x < this.W; x += 40) g.fillRect(x, this.H * 0.60, 20, this.H * 0.10);
    // Purple energy effect
    g.fillStyle(0x9933cc, 0.08); g.fillRect(0, this.H * 0.60, this.W, 4);
  }

  // ── HUDs ──────────────────────────────────────────────────────────────────

  private playerHudName(): string {
    const entry = PartySystem.get(this.registry)[this.activeSlot];
    return genderedName(pokeNameEn(this.player.name).toUpperCase(), {
      name: this.player.name,
      key: entry?.spriteKey,
      id: this.player.data.id,
      gender: entry?.gender,
    }, entry?.breedingId ?? `party-${this.activeSlot}`);
  }

  private enemyHudName(): string {
    const key = this.leaderSlot === 0 ? 'wild-197' : this.leaderSlot === 1 ? 'wild-198' : 'corrpanda';
    return genderedName(pokeNameEn(this.enemy.name).toUpperCase(), {
      name: this.enemy.name,
      key,
      id: this.enemy.data.id,
    }, `jin-${this.leaderSlot}`);
  }

  private createHUDs() {
    const enemy = createBattleHud(this, {
      side: 'enemy', name: this.enemyHudName(), level: this.enemy.level,
      hp: this.enemy.hp, maxHp: this.enemy.maxHp,
      types: [this.enemy.data.type1, this.enemy.data.type2], accent: 0xb268db, hidden: true,
    });
    this.enemyBattleHud = enemy;
    this.hudGroup.push(...enemy.objects);
    this.enemyNameText = enemy.nameText;
    this.enemyLvText = enemy.levelText;
    this.enemyHpBar = enemy.hpBar;
    this.enemyHpText = enemy.hpText;
    this.enemyStatusBadge = new BattleStatusBadge(this.enemyNameText, () => this.enemyLvText.x - 36);
    this.enemyStatusBadge.text.setAlpha(0);
    this.hudGroup.push(this.enemyStatusBadge.text);

    const player = createBattleHud(this, {
      side: 'player', name: this.playerHudName(), level: this.player.level,
      hp: this.player.hp, maxHp: this.player.maxHp,
      types: [this.player.data.type1, this.player.data.type2], accent: 0x59d8ff, hidden: true,
    });
    this.playerBattleHud = player;
    this.hudGroup.push(...player.objects);
    this.playerNameText = player.nameText;
    this.playerLvText = player.levelText;
    this.playerHpBar = player.hpBar;
    this.playerHpText = player.hpText;
    this.playerStatusBadge = new BattleStatusBadge(this.playerNameText, () => this.playerLvText.x - 36);
    this.playerStatusBadge.text.setAlpha(0);
    this.hudGroup.push(this.playerStatusBadge.text);
    this.hpW = player.hpWidth;
  }

  private createSprites() {
    const pKey = PartySystem.get(this.registry)[this.activeSlot]?.spriteKey
               ?? (this.registry.get('starterKey') as string) ?? 'vipour';
    const enemyKey = this.currentEnemyTextureKey();
    this.enemySprite  = this.add.image(900, 100, battlePokemonTextureKey(this, enemyKey))
      .setDepth(5).setAlpha(0).setData('battlePokemonSide', 'enemy');
    this.playerSprite = this.add.image(-80, 340, battlePokemonTextureKey(this, pKey))
      .setDepth(5).setFlipX(true).setAlpha(0).setData('battlePokemonSide', 'player');
    setBattlePokemonSprite(this, this.enemySprite, enemyKey);
    setBattlePokemonSprite(this, this.playerSprite, pKey);
    this.fitSprite(this.enemySprite, 150);
    this.fitSprite(this.playerSprite, 160);
    this.updateEnemySprite();

    // Keep Leader Jin's authored 2D portrait on Phaser's foreground above the 3D arena.
    const jin = portraitFor('capitol-jin');
    if (jin && this.textures.exists(jin.key)) {
      this.leaderPortrait = this.add.image(ENEMY_STAGE_X, ENEMY_STAGE_Y, jin.key)
        .setDepth(6)
        .setData('battleUi2D', true)
        .setData('no3d', true)
        .setData('battleTrainer2DAnchor', 'enemy');
      fitPortrait(this.leaderPortrait);
    }
  }

  private fitSprite(img: Phaser.GameObjects.Image, size: number) {
    fitBattlePokemonSprite(this, img, size, img === this.enemySprite ? 250 : 230);
  }

  private updateEnemySprite() {
    const key = this.currentEnemyTextureKey();
    setBattlePokemonSprite(this, this.enemySprite, key);
    this.fitSprite(this.enemySprite, 150);
  }

  private currentEnemyTextureKey(): string {
    return this.leaderSlot === 2 ? 'corrpanda' : `gym-${this.leaderSlot === 0 ? 197 : 198}`;
  }

  // ── Dialog ────────────────────────────────────────────────────────────────

  private createDialogBox() {
    this.add.rectangle(0, this.H - 120, this.W, 120, 0x060d1c, 0.16)
      .setOrigin(0).setDepth(8).setScrollFactor(0);
    styleBattleDialogBar(this, this.W, this.H, 0xb268db);
    this.dialogText = this.add.text(28, this.H - 102, '', {
      fontSize: '15.5px', color: '#f8fbff',
      stroke: '#040a16', strokeThickness: 2,
      wordWrap: { width: this.W * 0.54, useAdvancedWrap: true }, lineSpacing: 4,
    }).setDepth(10).setScrollFactor(0);
    configureBattleDialogText(this, this.dialogText, this.W, this.H);
  }

  private typeDialog(text: string, onDone?: () => void) {
    typeBattleDialog(this, this.dialogText, text, BATTLE_PACING.dialogCharacterMs, BATTLE_PACING.dialogHoldMs, onDone);
  }

  // ── Panels ────────────────────────────────────────────────────────────────

  private createActionPanel() {
    this.actionPanel = this.add.container(0, this.H - 120).setDepth(10);
    const actions = [
      { label: '⚔ FIGHT', accent: 0xb268db, cb: () => this.onFight(), disabled: false },
      { label: "× CAN'T RUN", accent: 0x596573, cb: () => {}, disabled: true },
      { label: '◉ BAG', accent: 0xe0b64d, cb: () => this.onBag(), disabled: false },
      { label: '◇ POKÉMON', accent: 0x62bde7, cb: () => this.onSwitchPokemon(), disabled: false },
    ];
    const left = this.W * 0.61;
    const gap = 8;
    const buttonW = (this.W - left - 16 - gap) / 2;
    actions.forEach((action, index) => modernButton(this, this.actionPanel, {
      label: tr(action.label), x: left + buttonW / 2 + (index % 2) * (buttonW + gap),
      y: 29 + Math.floor(index / 2) * 58, width: buttonW, height: 50,
      accent: action.accent, disabled: action.disabled, onPick: action.cb,
    }));
  }

  private createMovePanel() {
    this.movePanel = this.add.container(0, this.H - 120).setDepth(10).setVisible(false);
    const backW = 110;
    const gap = 8;
    const cardW = (this.W - 24 - backW - gap * 4) / 4;
    this.player.moves.forEach((move, i) => {
      modernMoveButton(this, this.movePanel, {
        move, x: 12 + cardW / 2 + i * (cardW + gap), y: 60,
        width: cardW, height: 102,
        onHover: (hovering) => this.hisuiBattle?.setHoveredMove(hovering ? move : undefined),
        onPick: () => this.onMoveSelected(move),
      });
    });
    modernButton(this, this.movePanel, {
      label: tr('← BACK'), x: this.W - 12 - backW / 2, y: 60,
      width: backW, height: 102, accent: 0x60758a, onPick: () => this.playerAction(),
    });
  }

  private refreshMovePanel() { this.movePanel.destroy(true); this.createMovePanel(); this.movePanel.setVisible(false); }
  private showActionPanel() {
    deckHideMoves();
    const onDeck = deckShowBattleActions([
      { label: 'FIGHT', onPick: () => this.onFight(), accent: '#f08a78' },
      { label: 'BAG', onPick: () => this.onBag(), accent: '#d7b85c' },
      { label: 'POKÉMON', onPick: () => this.onSwitchPokemon(), accent: '#72b9df' },
      { label: "CAN'T RUN", onPick: () => {}, disabled: true },
    ]);
    this.actionPanel.setVisible(!onDeck);
    this.movePanel.setVisible(false);
    if (this.bagPanel) this.bagPanel.setVisible(false);
    this.hisuiBattle?.refresh();
  }
  private showMovePanel() {
    const onDeck = deckShowMoves(
      this.player.moves,
      i => this.onMoveSelected(this.player.moves[i]),
      () => this.playerAction(),
    );
    this.movePanel.setVisible(!onDeck);
    this.actionPanel.setVisible(false);
    if (this.bagPanel) this.bagPanel.setVisible(false);
    this.hisuiBattle?.refresh();
  }
  private hideAllPanels()   { deckHideBattleActions(); this.actionPanel.setVisible(false); this.movePanel.setVisible(false); if (this.bagPanel) this.bagPanel.setVisible(false); this.hisuiBattle?.refresh(); }

  // ── Bag (healing / status / PP / revive items — no catching in a gym) ─────
  private createBagPanel() {
    this.bagPanel = this.add.container(0, this.H - 120).setDepth(10).setVisible(false);
    this.rebuildBagPanel();
  }

  private onBag() {
    if (this.state !== 'playerAction' && this.state !== 'bag') return;
    this.state = 'bag';
    this.rebuildBagPanel();
    this.hideAllPanels();
    this.bagPanel.setVisible(true);
    this.typeDialog('Choose an item!');
  }

  private rebuildBagPanel() {
    this.bagPanel.removeAll(true);
    const bg = this.add.rectangle(this.W / 2, 58, this.W - 20, 114, 0x091328, 0.94)
      .setStrokeStyle(1.8, 0xb268db, 0.92);
    this.bagPanel.add(bg);
    this.bagPanel.add(this.add.text(this.W - 26, 10, tr('← BACK'), { fontSize: '13px', color: '#ffe57a', fontStyle: 'bold' })
      .setOrigin(1, 0)
      .setInteractive({ useHandCursor: true })
      .on('pointerdown', () => this.playerAction()));

    const inv = Inventory.all(this.registry);
    const heals = sortBattleBagItems(ITEMS.filter(it => (inv[it.key] ?? 0) > 0 &&
      (it.category === 'heal' || it.category === 'status' || it.category === 'ppheal' || it.category === 'revive')));
    if (heals.length === 0) {
      this.bagPanel.add(this.add.text(32, 44, tr('No usable items. Buy some at a Poké Mart!'),
        { fontSize: '15px', color: '#d4e4f7' }));
      return;
    }

    const pageSize = 8;
    const pageCount = Math.max(1, Math.ceil(heals.length / pageSize));
    this.bagPage = Phaser.Math.Clamp(this.bagPage, 0, pageCount - 1);
    const slice = heals.slice(this.bagPage * pageSize, (this.bagPage + 1) * pageSize);

    const cols = [22, 248, 474, 700];
    slice.forEach((def, i) => {
      const x = cols[i % 4], y = 16 + Math.floor(i / 4) * 49;
      const r = this.add.rectangle(x + 104, y + 17, 212, 41, 0x13342a, 0.95)
        .setStrokeStyle(1.4, 0x4ad688, 0.88).setInteractive({ useHandCursor: true });
      this.bagPanel.add(r);
      this.bagPanel.add(this.add.text(x + 10, y + 4, `${def.icon} ${itemName(def)}`, { fontSize: '13px', color: '#fff', fontStyle: 'bold' }));
      this.bagPanel.add(this.add.text(x + 10, y + 22, `×${inv[def.key]}`, { fontSize: '11px', color: '#ffe44e', fontStyle: 'bold' }));
      r.on('pointerover', () => r.setFillStyle(0x1f5443, 0.98));
      r.on('pointerout',  () => r.setFillStyle(0x13342a, 0.95));
      r.on('pointerdown', () => this.useHealItem(def.key));
    });

    if (pageCount > 1) {
      const navX = 995;
      const prevBtn = this.add.rectangle(navX - 42, 74, 44, 34, 0x15284a, 0.96)
        .setStrokeStyle(1.4, 0xb268db, 0.9).setInteractive({ useHandCursor: true });
      const prevTxt = this.add.text(navX - 42, 74, '◀', { fontSize: '14px', color: '#ffffff', fontStyle: 'bold' }).setOrigin(0.5);
      const pageTxt = this.add.text(navX + 12, 74, `${this.bagPage + 1}/${pageCount}`, {
        fontSize: '13px', color: '#ffe57a', fontStyle: 'bold',
      }).setOrigin(0.5);
      const nextBtn = this.add.rectangle(navX + 66, 74, 44, 34, 0x15284a, 0.96)
        .setStrokeStyle(1.4, 0xb268db, 0.9).setInteractive({ useHandCursor: true });
      const nextTxt = this.add.text(navX + 66, 74, '▶', { fontSize: '14px', color: '#ffffff', fontStyle: 'bold' }).setOrigin(0.5);
      prevBtn.on('pointerdown', () => { this.bagPage = (this.bagPage - 1 + pageCount) % pageCount; this.rebuildBagPanel(); });
      nextBtn.on('pointerdown', () => { this.bagPage = (this.bagPage + 1) % pageCount; this.rebuildBagPanel(); });
      this.bagPanel.add([prevBtn, prevTxt, pageTxt, nextBtn, nextTxt]);
    }
  }

  private useHealItem(itemKey: string) {
    if (this.state !== 'bag') return;
    const wantFainted = itemDef(itemKey)?.category === 'revive';
    this.hideAllPanels();
    openSwitchPanel(
      this, this.activeSlot,
      () => this.onBag(),
      (slot) => this.useItemOnTarget(itemKey, slot),
      true,
      (entry) => wantFainted ? entry.hp <= 0 : entry.hp > 0,
      wantFainted ? 'Revive which Pokémon?' : 'Use on which Pokémon?',
    );
  }

  private useItemOnTarget(itemKey: string, slot: number) {
    const res = useItemOnSlot(this.registry, itemKey, slot);
    if (!res.ok) { this.typeDialog(res.message, () => this.onBag()); return; }
    if (slot === this.activeSlot) {
      const e = PartySystem.get(this.registry)[this.activeSlot];
      if (e) {
        this.player.hp = e.hp;
        this.player.status = (e.status ?? 'none') as Pokemon['status'];
        if (e.movePP) {
          this.player.moves.forEach(m => {
            const restored = e.movePP?.[m.data.name.toLowerCase()];
            if (typeof restored === 'number') m.pp = Math.max(0, Math.min(m.data.pp, restored));
          });
          this.refreshMovePanel();
        }
      }
    }
    this.hideAllPanels();
    this.state = 'busy';
    const finish = () => this.typeDialog(res.message, () => this.enemyTurn());
    if (slot === this.activeSlot) this.animateHp('player', finish); else finish();
  }

  // ── Intro ─────────────────────────────────────────────────────────────────

  private startIntro() {
    const rName = pokeNameEn(this.leaderTeam[this.leaderSlot].name);
    this.typeDialog('Leader Jin: Welcome to my domain of shadows.', () => {
      this.typeDialog('Leader Jin: Darkness is not weakness — it is depth.', () => {
        this.typeDialog(`Leader Jin: ${rName}, step forward!`, () => {
          this.revealBattle();
        });
      });
    });
  }

  private revealBattle() {
    // Jin steps aside; his Pokémon takes the field.
    if (this.leaderPortrait) {
      this.tweens.add({ targets: this.leaderPortrait, alpha: 0, duration: 300,
        onComplete: () => { this.leaderPortrait?.destroy(); this.leaderPortrait = undefined; } });
    }
    this.updateEnemySprite();
    this.enemySprite.setAlpha(1);
    this.tweens.add({
      targets: this.enemySprite, x: ENEMY_STAGE_X, y: ENEMY_STAGE_Y, duration: 500, ease: 'Power2',
      onComplete: () => {
        playPokemonCry(this, this.currentEnemyTextureKey(), 'sendout');
        this.typeDialog(`Leader Jin sent out ${pokeNameEn(this.enemy.name).toUpperCase()}!`, () => {
          this.playerSprite.setAlpha(1);
          this.tweens.add({
            targets: this.playerSprite, x: 220, y: 248, duration: 400, ease: 'Power2',
            onComplete: () => {
              playPokemonCry(this, battlePokemonModelKey(this.playerSprite) || this.playerSprite.texture.key, 'sendout');
              this.tweens.add({
                targets: this.hudGroup, alpha: 1, duration: 350,
                onComplete: () => {
                  this.typeDialog(`Go, ${pokeNameEn(this.player.name).toUpperCase()}!`, () => this.playerAction());
                },
              });
            },
          });
        });
      },
    });
  }

  // ── Battle flow ───────────────────────────────────────────────────────────

  private playerAction() {
    // Mirror the field weather into the 3D battle (Snow Warning → 3D snowfall).
    this.events.emit('pk3d-weather', battleWeather(this.player, this.enemy));
    const pending = pendingMoveFor(this.player);
    if (pending) {
      this.hideAllPanels();
      this.runTurn(pending);
      return;
    }
    this.state = 'playerAction';
    this.hisuiBattle?.resetStyle();
    this.typeDialog(`What will ${pokeNameEn(this.player.name).toUpperCase()} do?`);
    this.showActionPanel();
  }

  private onFight() {
    if (this.state !== 'playerAction') return;
    if (this.player.moves.every(m => m.pp <= 0)) {
      this.state = 'busy';
      deckHideMoves();
      this.hideAllPanels();
      this.typeDialog('No PP left!', () => this.runTurn(createStruggleMove()));
      return;
    }
    this.state = 'playerMove';
    this.refreshMovePanel();
    this.showMovePanel();
    this.hisuiBattle?.refresh();
    this.typeDialog('Choose a move!');
  }

  private onMoveSelected(move: Move) {
    if (this.state !== 'playerMove') return;
    if (move.pp <= 0) { this.typeDialog('No PP left!', () => this.onFight()); return; }
    // Lock the turn IMMEDIATELY so a double-fired touch tap can't run two turns
    // (both calls would otherwise pass the 'playerMove' guard and act twice).
    this.state = 'busy';
    deckHideMoves();
    this.hideAllPanels();
    this.runTurn(move);
  }

  private runTurn(move: Move) {
    this.state = 'busy';
    if (this.maybeUseBossPotion(() =>
      this.doPlayerMove(move, () => this.finishTurn(() => this.playerAction())))) return;
    const avail = this.enemy.moves.filter(m => m.pp > 0);
    const enemyMove = pendingMoveFor(this.enemy)
      ?? (avail.length ? this.pickEnemyMove(avail) : createStruggleMove());
    const playerFirst = actsBefore(this.player, move, this.enemy, enemyMove);
    if (playerFirst) {
      this.doPlayerMove(move, () => this.doEnemyMove(() => this.finishTurn(() => this.playerAction()), enemyMove));
    } else {
      this.doEnemyMove(() => this.doPlayerMove(move, () => this.finishTurn(() => this.playerAction())), enemyMove);
    }
  }

  private doPlayerMove(move: Move, onDone: () => void) {
    executeBattleMove({
      scene: this,
      user: this.player,
      target: this.enemy,
      move,
      userSprite: this.playerSprite,
      targetSprite: this.enemySprite,
      userLabel: pokeNameEn(this.player.name).toUpperCase(),
      showDialog: (text, done) => this.typeDialog(text, done),
      animateUserHp: done => this.animateHp('player', done),
      animateTargetHp: done => this.animateHp('enemy', done),
      onPpUsed: () => persistMovePP(this.registry, this.activeSlot, this.player),
      onComplete: () => {
        PartySystem.updateSlotHP(this.registry, this.activeSlot, this.player.hp, this.player.status, this.player.heldItem ?? null);
        if (this.enemy.isKO) {
          this.typeDialog(`${pokeNameEn(this.enemy.name).toUpperCase()} fainted!`,
            () => this.awardExp(this.enemy.level * 28, () => this.leaderSendNext()));
          return;
        }
        if (this.player.isKO) {
          this.typeDialog(`${pokeNameEn(this.player.name).toUpperCase()} fainted!`, () => this.playerFainted());
          return;
        }
        onDone();
      },
    });
  }

  private maybeUseBossPotion(onDone: () => void): boolean {
    if (pendingMoveFor(this.enemy)) return false;
    const use = this.bossPotionAI.tryUse(this.enemy, this.leaderSlot);
    if (!use) return false;
    this.playBossPotion(use, onDone);
    return true;
  }

  private playBossPotion(use: BossPotionUse, onDone: () => void): void {
    const name = pokeNameEn(this.enemy.name).toUpperCase();
    this.typeDialog(`Leader Jin used ${use.itemName} on ${name}!`, () =>
      this.animateHp('enemy', () =>
        this.typeDialog(`${name} restored ${use.healed} HP!`, onDone)));
  }

  private enemyTurn() {
    if (this.maybeUseBossPotion(() => this.finishTurn(() => this.playerAction()))) return;
    this.doEnemyMove(() => this.finishTurn(() => this.playerAction()));
  }

  private doEnemyMove(onDone: () => void, selectedMove?: Move) {
    const avail = this.enemy.moves.filter(m => m.pp > 0);
    const move = selectedMove ?? pendingMoveFor(this.enemy)
      ?? (avail.length ? this.pickEnemyMove(avail) : createStruggleMove());
    executeBattleMove({
      scene: this,
      user: this.enemy,
      target: this.player,
      move,
      userSprite: this.enemySprite,
      targetSprite: this.playerSprite,
      userLabel: pokeNameEn(this.enemy.name).toUpperCase(),
      showDialog: (text, done) => this.typeDialog(text, done),
      animateUserHp: done => this.animateHp('enemy', done),
      animateTargetHp: done => this.animateHp('player', done),
      onComplete: () => {
        PartySystem.updateSlotHP(this.registry, this.activeSlot, this.player.hp, this.player.status, this.player.heldItem ?? null);
        if (this.enemy.isKO) {
          this.typeDialog(`${pokeNameEn(this.enemy.name).toUpperCase()} fainted!`,
            () => this.awardExp(this.enemy.level * 28, () => this.leaderSendNext()));
          return;
        }
        if (this.player.isKO) {
          this.typeDialog(`${pokeNameEn(this.player.name).toUpperCase()} fainted!`, () => this.playerFainted());
        } else {
          onDone();
        }
      },
    });
  }

  private pickEnemyMove(pool: Move[]): Move {
    const move = chooseBattleMove(this.enemy, this.player, pool, 'boss', this.battleTurn, this.lastEnemyMove);
    this.lastEnemyMove = move.data.name;
    return move;
  }

  private finishTurn(onDone: () => void): void {
    playBattleEndTurn({
      scene: this,
      first: this.player,
      second: this.enemy,
      animateFirst: done => this.animateHp('player', done),
      animateSecond: done => this.animateHp('enemy', done),
      showDialog: (text, done) => this.typeDialog(text, done),
      onComplete: () => {
        this.battleTurn++;
        PartySystem.updateSlotHP(this.registry, this.activeSlot, this.player.hp, this.player.status, this.player.heldItem ?? null);
        if (this.enemy.isKO) {
          this.typeDialog(`${pokeNameEn(this.enemy.name).toUpperCase()} fainted!`,
            () => this.awardExp(this.enemy.level * 28, () => this.leaderSendNext()));
        } else if (this.player.isKO) {
          this.typeDialog(`${pokeNameEn(this.player.name).toUpperCase()} fainted!`, () => this.playerFainted());
        } else onDone();
      },
    });
  }

  private leaderSendNext() {
    const defeatedId = this.leaderSlot === 0 ? 197 : this.leaderSlot === 1 ? 198 : 'corrpanda';
    HisuiSurveySystem.recordTask(this.registry, defeatedId, 'defeated', 1, this);
    if (this.player.isKO && !PartySystem.firstHealthy(this.registry)) {
      this.typeDialog(`${pokeNameEn(this.player.name).toUpperCase()} fainted!`, () => this.playerFainted());
      return;
    }
    this.leaderSlot++;
    if (this.leaderSlot >= this.leaderTeam.length) { this.handleWin(); return; }
    this.enemy = transferReplacementState(this.enemy, this.leaderTeam[this.leaderSlot]);
    syncBattleHudTypes(this.enemyBattleHud, [this.enemy.data.type1, this.enemy.data.type2]);
    this.updateEnemySprite();
    this.enemyNameText.setText(this.enemyHudName());
    this.enemyLvText.setText(`Lv.${this.enemy.level}`);
    this.enemyHpBar.setSize(this.hpW, this.enemyHpBar.height);
    this.enemyHpBar.fillColor = hpColor(1);
    this.enemyHpText.setText(`${this.enemy.hp}/${this.enemy.maxHp}`);

    const names = ['', '', 'Corrpanda'];
    const intro = this.leaderSlot === 2
      ? 'Leader Jin: Now... my pride. Go, Corrpanda!'
      : `Leader Jin: You are strong. ${pokeNameEn(this.enemy.name)}, come!`;
    this.typeDialog(intro, () => {
      this.enemySprite.setAlpha(0);
      this.tweens.add({
        targets: this.enemySprite, alpha: 1, x: ENEMY_STAGE_X, y: ENEMY_STAGE_Y, duration: 400,
        onComplete: () => {
          playPokemonCry(this, this.currentEnemyTextureKey(), 'sendout');
          if (this.player.isKO) {
            this.typeDialog(`${pokeNameEn(this.player.name).toUpperCase()} fainted!`, () => this.playerFainted());
          } else {
            this.playerAction();
          }
        },
      });
    });
    void names;
  }

  private playerFainted() {
    if (this.resolvingFaint) return;   // a duplicate trigger for the same KO — ignore
    this.resolvingFaint = true;
    const party = PartySystem.get(this.registry);
    if (party[this.activeSlot]) { party[this.activeSlot].hp = 0; PartySystem.set(this.registry, party); }
    const anyHealthy = party.some((e, i) => i !== this.activeSlot && e && e.hp > 0);
    if (!anyHealthy) {
      this.typeDialog('All your Pokémon fainted!', () => {
        this.typeDialog('Leader Jin: Rest and recover. Your spirit is strong.', () => {
          // A Gym loss is a normal whiteout. Returning straight to a freshly
          // created gym scene replayed its entrance cutscene and looked like a
          // mid-Corrpanda warp; use the shared Pokémon Center recovery instead.
          this.typeDialog(blackoutMessage(this.registry), () => blackoutToCenter(this));
        });
      });
      return;
    }

    // A fainted battler must never silently choose the first healthy slot.
    // Use the same non-cancellable party picker as wild and trainer battles;
    // SwitchPanel also mirrors these choices into the mobile control deck.
    this.state = 'busy';
    this.hideAllPanels();
    this.typeDialog('Choose your next Pokémon!');
    openSwitchPanel(this, this.activeSlot, () => {}, (idx) => this.sendInChosen(idx), false);
  }

  private sendInChosen(nextIdx: number) {
    if (!this.resolvingFaint) return;
    const party = PartySystem.get(this.registry);
    const entry = party[nextIdx];
    if (!entry || nextIdx === this.activeSlot || entry.hp <= 0) return;
    this.activeSlot = nextIdx;
    this.participants.add(nextIdx);
    this.player = buildReplacement(this.player, entry);
    tagBattleSpecies(this.player, entry.spriteKey ?? this.player.data.id);
    syncBattleHudTypes(this.playerBattleHud, [this.player.data.type1, this.player.data.type2]);
    this.refreshMovePanel();
    this.refreshPlayerHud();
    setBattlePokemonSprite(this, this.playerSprite, entry.spriteKey);
    this.fitSprite(this.playerSprite, 160);
    this.playerSprite.setAlpha(0);
    this.tweens.add({
      targets: this.playerSprite, alpha: 1, x: 220, y: 248, duration: 400,
      onComplete: () => {
        playPokemonCry(this, entry.spriteKey, 'sendout');
        this.resolvingFaint = false;   // switch-in done — ready for the next KO
        this.typeDialog(`Go, ${pokeNameEn(this.player.name).toUpperCase()}!`, () => this.playerAction());
      },
    });
  }

  private onSwitchPokemon() {
    if (this.state !== 'playerAction') return;
    this.state = 'busy';
    this.hideAllPanels();
    openSwitchPanel(this, this.activeSlot,
      () => {
        this.state = 'playerAction';
        this.showActionPanel();
        this.typeDialog(`What will ${pokeNameEn(this.player.name).toUpperCase()} do?`);
      },
      (idx) => {
        persistSwitchOut(this.registry, this.activeSlot, this.player);
        this.activeSlot = idx;
        this.participants.add(idx);
        const entry = PartySystem.get(this.registry)[idx];
        this.player = buildReplacement(this.player, entry);
        syncBattleHudTypes(this.playerBattleHud, [this.player.data.type1, this.player.data.type2]);
        this.refreshMovePanel();
        this.refreshPlayerHud();
        if (setBattlePokemonSprite(this, this.playerSprite, entry.spriteKey)) {
          this.fitSprite(this.playerSprite, 160);
        }
        this.playerSprite.setAlpha(0);
        this.tweens.add({
          targets: this.playerSprite, alpha: 1, x: 220, y: 248, duration: 400,
          onComplete: () => {
            playPokemonCry(this, entry.spriteKey, 'sendout');
            this.typeDialog(`Go, ${pokeNameEn(this.player.name).toUpperCase()}!`, () => this.enemyTurn());
          },
        });
      },
    );
  }

  // ── Win ───────────────────────────────────────────────────────────────────

  private handleWin() {
    this.state = 'over';
    stopBgm(this);               // silence the gym-leader theme so only the badge jingle plays
    this.hideAllPanels();
    this.registry.set('gymLeaderDefeated', true);
    Inventory.addMoney(this.registry, 3000);  // Gym Leader prize money (EXP already earned per Pokémon)

    const lines = [
      "Leader Jin: ...You defeated Corrpanda.",
      "Leader Jin: Your light was stronger than my shadows.",
      `You got ${formatMoney(3000)} for winning!`,
    ];
    Inventory.add(this.registry, 'tm_darkpulse', 1);   // first-gym TM reward
    queuePostBattleReward(this.registry, {
      badgeFlag: 'gymLeaderDefeated', badgeName: 'Shadow Badge',
      tmName: 'Dark Pulse', returnScene: 'CapitolCityScene',
    });

    const finish = () => {
      const px = 24 * 32, py = 69 * 32;
      this.registry.set('capitalReturnX', px); this.registry.set('capitalReturnY', py);
      SaveManager.save(this.registry, px, py, 'CapitolCityScene');
      this.cameras.main.fadeOut(600, 0, 0, 0, () => this.scene.start('CapitolCityScene'));
    };
    const showVictoryLine = (text: string, onAdvance: () => void) => {
      this.typeDialog(text, () => {
        let handled = false;
        const cleanup = () => {
          this.spaceKey.off('down', advance);
          window.removeEventListener(MOBILE_ACTION_EVENT, advance);
          this.input.off('pointerdown', advance);
        };
        const advance = () => {
          if (handled) return;
          handled = true;
          cleanup();
          onAdvance();
        };

        // Arm a fresh one-shot confirm for every line. This avoids the old
        // mobile-only stall after defeating Jin while also preventing a tap
        // from advancing two lines at once.
        this.spaceKey.once('down', advance);
        window.addEventListener(MOBILE_ACTION_EVENT, advance, { once: true });
        this.input.once('pointerdown', advance);
      });
    };
    const playSeq = (index: number) => {
      if (index >= lines.length) { finish(); return; }
      showVictoryLine(lines[index], () => playSeq(index + 1));
    };
    playSeq(0);
  }

  // ── Helpers ───────────────────────────────────────────────────────────────

  update(_time?: number, delta?: number): void {
    this.enemyStatusBadge?.sync(this.enemy?.status);
    this.playerStatusBadge?.sync(this.player?.status);
    this.hisuiBattle?.update((delta ?? 16) / 1000);
  }

  private animateHp(who: 'player' | 'enemy', onDone: () => void) {
    const mon  = who === 'player' ? this.player : this.enemy;
    const bar  = who === 'player' ? this.playerHpBar : this.enemyHpBar;
    const lbl  = who === 'player' ? this.playerHpText : this.enemyHpText;
    animateBattleHp({
      scene: this, bar, label: lbl, maxWidth: this.hpW,
      targetHp: mon.hp, maxHp: mon.maxHp, onDone,
    });
  }

  /** Grant EXP to the active Pokémon mid-battle and show the message + level-up. */
  private awardExp(amount: number, onDone: () => void) {
    const oldLevel = this.player.level;
    const levelled = this.player.isKO ? false : this.player.gainExp(amount);
    PartySystem.updateSlotProgress(
      this.registry, this.activeSlot,
      this.player.level, this.player.exp, this.player.hp, this.player.maxHp,
    );
    const bench: BenchLevelUp[] = [];
    const benchLines = awardBenchExp(this.registry, this.participants, this.activeSlot, amount, bench);
    const after = () => this.playBenchLines(benchLines, () =>
      runBenchLevelUpLearning(this, bench, (t, cb) => this.typeDialog(t, cb), onDone));
    const msg = `${pokeNameEn(this.player.name).toUpperCase()} gained ${amount} EXP!`;
    if (levelled) {
      this.refreshPlayerHud();
      this.typeDialog(msg, () => {
        this.typeDialog(`✨ ${pokeNameEn(this.player.name).toUpperCase()} grew to Lv. ${this.player.level}!`, () => {
          runLevelUpLearning(this, this.activeSlot, this.player, oldLevel, this.player.level,
            (t, cb) => this.typeDialog(t, cb), after);
        });
      });
    } else {
      this.typeDialog(msg, after);
    }
  }

  private playBenchLines(lines: string[], onDone: () => void) {
    if (lines.length === 0) { onDone(); return; }
    this.typeDialog(lines[0], () => this.playBenchLines(lines.slice(1), onDone));
  }

  /** Snap the player HUD (name, level, HP bar/text) to the current this.player.
   *  Must be called after every switch so a fresh Pokémon's bar/name are correct. */
  private refreshPlayerHud() {
    this.playerNameText.setText(this.playerHudName());
    this.playerLvText.setText(`Lv.${this.player.level}`);
    const r = this.player.hp / this.player.maxHp;
    this.playerHpBar.setSize(Math.max(0, r * this.hpW), this.playerHpBar.height);
    this.playerHpBar.fillColor = hpColor(r);
    this.playerHpText.setText(`${this.player.hp}/${this.player.maxHp}`);
  }
}
