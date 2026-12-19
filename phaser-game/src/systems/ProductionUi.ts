import Phaser from 'phaser';
import { TYPE_COLORS } from '../data/StarterData';
import type { ItemDef } from './Items';
import { tr, typeName } from './i18n';
import { fontScaleForScene } from './UiScale';
import { sfxConfirm, sfxMove } from './UiSfx';
import { mobileSafeInsets } from './TouchControls';

/** Pokémon Scarlet & Violet inspired sleek dark-glass + gold/cyan UI palette. */
export const PROD_UI = {
  ink: 0x081022,
  panel: 0x0e1c36,
  panelRaised: 0x15284a,
  line: 0x5c82b0,
  gold: 0xf4c84b,
  text: '#f8fbff',
  muted: '#b2c7de',
  cyan: 0x53dcff,
  yellow: 0xffe066,
  green: 0x3be07b,
  amber: 0xf7c948,
  red: 0xf25565,
} as const;

export function hpColor(ratio: number): number {
  if (ratio > 0.5) return PROD_UI.green;
  if (ratio > 0.25) return PROD_UI.amber;
  return PROD_UI.red;
}

export function roundedPanel(
  scene: Phaser.Scene,
  x: number,
  y: number,
  width: number,
  height: number,
  options: { fill?: number; alpha?: number; stroke?: number; radius?: number; shadow?: boolean } = {},
): Phaser.GameObjects.Graphics {
  const fill = options.fill ?? PROD_UI.panel;
  const alpha = options.alpha ?? 0.92;
  const stroke = options.stroke ?? PROD_UI.line;
  const radius = options.radius ?? 16;
  const g = scene.add.graphics();
  if (options.shadow !== false) {
    g.fillStyle(0x020612, 0.42);
    g.fillRoundedRect(x + 4, y + 7, width, height, radius);
  }
  // Deep Violet dark-glass body + subtle upper glass sheen
  g.fillStyle(fill, alpha);
  g.fillRoundedRect(x, y, width, height, radius);
  g.fillStyle(0xffffff, 0.045);
  g.fillRoundedRect(x + 2, y + 2, width - 4, Math.max(12, Math.round(height * 0.42)), Math.max(6, radius - 2));
  g.lineStyle(1.75, stroke, 0.85);
  g.strokeRoundedRect(x, y, width, height, radius);
  // Crisp gold/white specular rim along the top edge
  g.lineStyle(1, 0xfff5d6, 0.24);
  g.beginPath();
  g.moveTo(x + radius, y + 1.5);
  g.lineTo(x + width - radius, y + 1.5);
  g.strokePath();
  return g;
}

/**
 * Draw a floating Pokémon Violet dark-glass dialogue capsule on the bottom-left
 * (`x: 12..W*0.598, y: H - 114..H - 8`) while leaving the right side open for
 * floating command buttons so the 3D battle arena shines around the UI.
 */
export function styleBattleDialogBar(
  scene: Phaser.Scene,
  W: number,
  H: number,
  accent: number = PROD_UI.gold,
): Phaser.GameObjects.Graphics {
  const x = 12;
  const y = H - 114;
  const w = Math.round(W * 0.588);
  const h = 104;
  const r = 18;
  const g = scene.add.graphics().setDepth(9).setScrollFactor(0).setData('battleUi2D', true);
  // Soft drop shadow
  g.fillStyle(0x02050e, 0.44);
  g.fillRoundedRect(x + 4, y + 6, w, h, r);
  // Translucent dark-indigo Violet glass
  g.fillStyle(0x091328, 0.84);
  g.fillRoundedRect(x, y, w, h, r);
  // Top glass highlight band
  g.fillStyle(0xffffff, 0.05);
  g.fillRoundedRect(x + 3, y + 3, w - 6, 36, r - 3);
  // Outer warm gold/accent border
  g.lineStyle(1.8, accent, 0.86);
  g.strokeRoundedRect(x, y, w, h, r);
  // Inner subtle cyan hairline & left vertical accent bar
  g.fillStyle(accent, 0.95);
  g.fillRoundedRect(x + 7, y + 14, 4, h - 28, 2);
  g.lineStyle(1.5, PROD_UI.cyan, 0.55);
  g.beginPath();
  g.moveTo(x + r + 8, y + h - 4);
  g.lineTo(x + w - r - 8, y + h - 4);
  g.strokePath();
  return g;
}

/** Configure a battle scene's `dialogText` with safe wrap bounds and an inner
 *  geometry mask matching `styleBattleDialogBar` so long localized strings can
 *  never spill horizontally or vertically outside the dialogue capsule. */
export function configureBattleDialogText(
  scene: Phaser.Scene,
  dialogText: Phaser.GameObjects.Text,
  W: number,
  H: number,
): void {
  const barX = 12;
  const barY = H - 114;
  const barW = Math.round(W * 0.588);
  const barH = 104;
  const maxW = Math.max(220, barW - 38);
  const maxH = barH - 20;
  dialogText.setPosition(barX + 18, barY + 10);
  dialogText.setWordWrapWidth(maxW, true);
  dialogText.setData('battleDialogMaxW', maxW);
  dialogText.setData('battleDialogMaxH', maxH);
  dialogText.setData('battleDialogBaseFontPx', parseFloat(String(dialogText.style.fontSize)) || 16);

  const maskGfx = scene.make.graphics({ x: 0, y: 0 });
  maskGfx.setScrollFactor(0);
  maskGfx.fillStyle(0xffffff, 1);
  maskGfx.fillRoundedRect(barX + 6, barY + 4, barW - 12, barH - 8, 12);
  const geomMask = maskGfx.createGeometryMask();
  dialogText.setMask(geomMask);
  scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
    dialogText.clearMask(true);
    maskGfx.destroy();
  });
}

/** Break a translated battle message into pixel-measured visual lines & pages
 *  guaranteed to fit inside the `104px`-tall battle dialogue capsule. */
function paginateBattleDialogPages(
  dialogText: Phaser.GameObjects.Text,
  translatedText: string,
): string[] {
  const maxW = (dialogText.getData('battleDialogMaxW') as number | undefined) ?? 690;
  const maxH = (dialogText.getData('battleDialogMaxH') as number | undefined) ?? 84;
  const basePx = (dialogText.getData('battleDialogBaseFontPx') as number | undefined) ?? 16;
  const prev = dialogText.text;
  dialogText.setFontSize(`${basePx}px`);

  const visualLines: string[] = [];
  const rawWrapped = dialogText.getWrappedText(translatedText);
  for (const seg of rawWrapped) {
    dialogText.setWordWrapWidth(0);
    dialogText.setText(seg);
    if (dialogText.width <= maxW) {
      visualLines.push(seg);
    } else {
      let buf = '';
      for (const ch of [...seg]) {
        const cand = buf + ch;
        dialogText.setText(cand);
        if (buf.length > 0 && dialogText.width > maxW) {
          visualLines.push(buf.trimEnd());
          buf = ch.trimStart();
        } else {
          buf = cand;
        }
      }
      if (buf) visualLines.push(buf);
    }
  }
  dialogText.setWordWrapWidth(maxW, true);

  const pages: string[] = [];
  let cur: string[] = [];
  for (const vl of visualLines) {
    const cand = [...cur, vl];
    dialogText.setText(cand.join('\n'));
    if (cur.length > 0 && (cand.length > 3 || dialogText.height > maxH)) {
      pages.push(cur.join('\n'));
      cur = [vl];
    } else {
      cur = cand;
    }
  }
  if (cur.length > 0) pages.push(cur.join('\n'));
  dialogText.setText(prev);
  return pages.length ? pages : [translatedText];
}

/** Typewrite a battle message inside `dialogText`, automatically cancelling any
 *  overlapping timer and paginating long lines (such as Rival/Boss speeches +
 *  prize money) so nothing ever overflows the battle dialogue box. */
const isHighSurrogate = (c: number) => c >= 0xd800 && c <= 0xdbff;

export function typeBattleDialog(
  scene: Phaser.Scene,
  dialogText: Phaser.GameObjects.Text,
  rawText: string,
  charDelayMs: number,
  holdDelayMs: number,
  onDone?: () => void,
): void {
  const prevTimer = dialogText.getData('battleTypeTimer') as Phaser.Time.TimerEvent | undefined;
  const prevHold = dialogText.getData('battleHoldTimer') as Phaser.Time.TimerEvent | undefined;
  prevTimer?.remove(false);
  prevHold?.remove(false);

  const fullTranslated = tr(rawText);
  const translated = (fullTranslated === rawText && rawText.includes('\n'))
    ? rawText.split('\n').map(part => tr(part)).join('\n')
    : fullTranslated;

  const pages = paginateBattleDialogPages(dialogText, translated);
  let pageIdx = 0;

  const playPage = () => {
    const page = pages[pageIdx] ?? '';
    dialogText.setText('');
    if (!page.length) {
      if (onDone) {
        const hold = scene.time.delayedCall(holdDelayMs, onDone);
        dialogText.setData('battleHoldTimer', hold);
      }
      return;
    }
    let i = 0;
    const ev = scene.time.addEvent({
      delay: charDelayMs,
      repeat: page.length - 1,
      callback: () => {
        // Never reveal half of a surrogate pair (emoji such as 🔴 flashed as "�").
        if (++i < page.length && isHighSurrogate(page.charCodeAt(i - 1))) i++;
        dialogText.setText(page.slice(0, i));
        if (i >= page.length) {
          ev.destroy();
          pageIdx++;
          if (pageIdx < pages.length) {
            const nextHold = scene.time.delayedCall(Math.max(520, holdDelayMs), playPage);
            dialogText.setData('battleHoldTimer', nextHold);
          } else if (onDone) {
            const doneHold = scene.time.delayedCall(holdDelayMs, onDone);
            dialogText.setData('battleHoldTimer', doneHold);
          }
        }
      },
    });
    dialogText.setData('battleTypeTimer', ev);
  };

  playPage();
}

/** Fit an immediate multi-line battle summary into `dialogText` without overflow. */
export function fitImmediateBattleDialog(dialogText: Phaser.GameObjects.Text, text: string): void {
  const prevTimer = dialogText.getData('battleTypeTimer') as Phaser.Time.TimerEvent | undefined;
  const prevHold = dialogText.getData('battleHoldTimer') as Phaser.Time.TimerEvent | undefined;
  prevTimer?.remove(false);
  prevHold?.remove(false);
  const maxW = (dialogText.getData('battleDialogMaxW') as number | undefined) ?? 690;
  const maxH = (dialogText.getData('battleDialogMaxH') as number | undefined) ?? 84;
  const basePx = (dialogText.getData('battleDialogBaseFontPx') as number | undefined) ?? 16;
  dialogText.setWordWrapWidth(maxW, true);
  for (const ratio of [1, 0.88, 0.78, 0.68]) {
    dialogText.setFontSize(`${Math.max(11, Math.round(basePx * ratio))}px`);
    dialogText.setText(text);
    if (dialogText.height <= maxH) return;
  }
}

/** Sort usable battle bag items so Poké Balls (Master Ball → Ultra → Great → Poké)
 *  always appear first on Page 1, followed by HP heals, status cures, PP heals, and revives. */
export function sortBattleBagItems(items: ItemDef[]): ItemDef[] {
  const catRank: Record<string, number> = {
    ball: 0,
    heal: 1,
    status: 2,
    ppheal: 3,
    revive: 4,
  };
  return [...items].sort((a, b) => {
    const ca = catRank[a.category] ?? 9;
    const cb = catRank[b.category] ?? 9;
    if (ca !== cb) return ca - cb;
    if (a.category === 'ball' && b.category === 'ball') {
      return (b.ballRate ?? 1) - (a.ballRate ?? 1);
    }
    return 0;
  });
}

export interface BattleHud {
  objects: Phaser.GameObjects.GameObject[];
  nameText: Phaser.GameObjects.Text;
  levelText: Phaser.GameObjects.Text;
  hpBar: Phaser.GameObjects.Rectangle;
  hpText: Phaser.GameObjects.Text;
  hpWidth: number;
  typeChips: Array<{ background: Phaser.GameObjects.Rectangle; label: Phaser.GameObjects.Text }>;
}

export interface BattleHudConfig {
  side: 'enemy' | 'player';
  name: string;
  level: number;
  hp: number;
  maxHp: number;
  types: Array<string | undefined>;
  accent?: number;
  hidden?: boolean;
}

/**
 * Builds a safe-area aware Scarlet/Violet floating glass battle HUD card.
 */
export function createBattleHud(scene: Phaser.Scene, config: BattleHudConfig): BattleHud {
  const scale = Math.max(1, fontScaleForScene(scene));
  const desiredWidth = 308 + Math.round((scale - 1) * 116);
  const width = Math.min(scene.scale.width - 28, Math.max(296, desiredWidth));
  const height = 96;
  const margin = 14;
  const cardXY = (safe: ReturnType<typeof mobileSafeInsets>) => ({
    x: config.side === 'enemy' ? safe.left + margin : safe.right - margin - width,
    y: config.side === 'enemy' ? safe.top + 16 : safe.bottom - 120 - height - 14,
  });
  const first = cardXY(mobileSafeInsets(scene.scale.width, scene.scale.height));
  const x = first.x;
  const y = first.y;
  const accent = config.accent ?? (config.side === 'player' ? PROD_UI.cyan : PROD_UI.gold);
  const panel = roundedPanel(scene, x, y, width, height, {
    fill: PROD_UI.ink, alpha: 0.86, stroke: accent, radius: 16,
  });
  // Violet angled side ribbon + golden header underline inside the same Graphics object
  panel.fillStyle(accent, 0.95);
  panel.fillRoundedRect(x + 5, y + 10, 4, height - 20, 2);
  panel.lineStyle(1, PROD_UI.gold, 0.32);
  panel.beginPath();
  panel.moveTo(x + 15, y + 32);
  panel.lineTo(x + width - 14, y + 32);
  panel.strokePath();
  panel.setDepth(90).setScrollFactor(0).setData('battleUi2D', true);

  const nameText = scene.add.text(x + 16, y + 9, config.name, {
    fontSize: '15px', color: PROD_UI.text, fontStyle: 'bold',
    stroke: '#040a16', strokeThickness: 2,
    fixedWidth: width - 92,
  }).setDepth(91).setScrollFactor(0).setData('battleUi2D', true);
  const levelText = scene.add.text(x + width - 13, y + 10, `Lv.${config.level}`, {
    fontSize: '13px', color: '#ffe57a', fontStyle: 'bold',
    stroke: '#040a16', strokeThickness: 2,
  }).setOrigin(1, 0).setDepth(91).setScrollFactor(0).setData('battleUi2D', true);

  const hpX = x + 16;
  const hpWidth = width - 32;
  const hpY = y + 43;
  const track = scene.add.rectangle(hpX + hpWidth / 2, hpY, hpWidth + 6, 13, 0x040b16, 0.94)
    .setStrokeStyle(1.2, 0xdbeeff, 0.24).setDepth(91).setScrollFactor(0).setData('battleUi2D', true);
  const ratio = Phaser.Math.Clamp(config.maxHp > 0 ? config.hp / config.maxHp : 0, 0, 1);
  const hpBar = scene.add.rectangle(hpX, hpY, hpWidth * ratio, 9, hpColor(ratio))
    .setOrigin(0, 0.5).setDepth(92).setScrollFactor(0).setData('battleUi2D', true);
  const hpText = scene.add.text(x + width - 14, y + 53, `${config.hp}/${config.maxHp}`, {
    fontSize: '10px', color: '#e3effb', fontStyle: 'bold',
  }).setOrigin(1, 0).setDepth(91).setScrollFactor(0).setData('battleUi2D', true);

  const objects: Phaser.GameObjects.GameObject[] = [panel, nameText, levelText, track, hpBar, hpText];
  const types = config.types.filter(Boolean) as string[];
  const typeChips: BattleHud['typeChips'] = [];
  for (let index = 0; index < 2; index++) {
    const type = types[index];
    const chipW = 86;
    const chipX = x + 16 + chipW / 2 + index * (chipW + 7);
    const col = type ? (TYPE_COLORS as Record<string, number>)[type] ?? PROD_UI.line : PROD_UI.line;
    const chip = scene.add.rectangle(chipX, y + 75, chipW, 20, col, 0.94)
      .setStrokeStyle(1.2, 0xfff8dc, 0.34).setDepth(91).setScrollFactor(0).setData('battleUi2D', true).setVisible(!!type);
    const label = scene.add.text(chipX, y + 75, type ? typeName(type) : '', {
      fontSize: '10px', color: '#ffffff', fontStyle: 'bold',
      stroke: '#091220', strokeThickness: 1.5,
    }).setOrigin(0.5).setDepth(92).setScrollFactor(0).setData('battleUi2D', true).setVisible(!!type);
    objects.push(chip, label);
    typeChips.push({ background: chip, label });
  }

  if (config.hidden) {
    for (const object of objects) (object as unknown as { setAlpha(value: number): void }).setAlpha(0);
  }

  let baseX = x, baseY = y;
  const reposition = () => {
    const next = cardXY(mobileSafeInsets(scene.scale.width, scene.scale.height));
    const dx = next.x - baseX, dy = next.y - baseY;
    if (dx === 0 && dy === 0) return;
    for (const object of objects) {
      const g = object as unknown as { x: number; y: number };
      g.x += dx; g.y += dy;
    }
    baseX = next.x; baseY = next.y;
  };
  scene.scale.on('resize', reposition);
  window.addEventListener('pokemonkorea:mobile-layout', reposition);
  scene.events.once('shutdown', () => {
    scene.scale.off('resize', reposition);
    window.removeEventListener('pokemonkorea:mobile-layout', reposition);
  });

  return { objects, nameText, levelText, hpBar, hpText, hpWidth, typeChips };
}

/** Keep the player card's type chips accurate after an in-battle switch. */
export function syncBattleHudTypes(hud: BattleHud | undefined, types: Array<string | undefined>): void {
  if (!hud) return;
  const visible = types.filter(Boolean) as string[];
  hud.typeChips.forEach((chip, index) => {
    const type = visible[index];
    chip.background.setVisible(!!type);
    chip.label.setVisible(!!type);
    if (!type) return;
    chip.background.setFillStyle((TYPE_COLORS as Record<string, number>)[type] ?? PROD_UI.line, 0.94);
    chip.label.setText(typeName(type));
  });
}

export interface ModernButtonConfig {
  label: string;
  x: number;
  y: number;
  width: number;
  height: number;
  accent?: number;
  disabled?: boolean;
  onPick: () => void;
}

/** Sleek Scarlet/Violet dark-glass pill command button with glowing left accent & hover highlight. */
export function modernButton(
  scene: Phaser.Scene,
  container: Phaser.GameObjects.Container,
  config: ModernButtonConfig,
): Phaser.GameObjects.Rectangle {
  const accent = config.accent ?? PROD_UI.cyan;
  const shadow = scene.add.rectangle(config.x + 2, config.y + 3, config.width, config.height, 0x020612, 0.36);
  const bg = scene.add.rectangle(config.x, config.y, config.width, config.height,
    config.disabled ? 0x1a2232 : 0x0f1e3a, config.disabled ? 0.62 : 0.90)
    .setStrokeStyle(1.6, config.disabled ? 0x434f60 : accent, config.disabled ? 0.42 : 0.92);
  const sheen = scene.add.rectangle(config.x, config.y - config.height * 0.24, config.width - 6, Math.max(8, config.height * 0.36),
    0xffffff, config.disabled ? 0.015 : 0.045);
  const stripe = scene.add.rectangle(config.x - config.width / 2 + 5, config.y, 5, config.height - 10,
    config.disabled ? 0x555e6a : accent, 0.98);
  const label = scene.add.text(config.x + 2, config.y, config.label, {
    fontSize: '15px', color: config.disabled ? '#768394' : '#ffffff', fontStyle: 'bold', align: 'center',
    stroke: '#050b16', strokeThickness: 2,
    fixedWidth: config.width - 20,
  }).setOrigin(0.5);
  container.add([shadow, bg, sheen, stripe, label]);
  if (!config.disabled) {
    bg.setInteractive({ useHandCursor: true })
      .on('pointerover', () => {
        bg.setFillStyle(0x1b3460, 0.96).setStrokeStyle(2, PROD_UI.gold, 1);
        label.setColor('#fff4b8');
        sfxMove(scene);
      })
      .on('pointerout', () => {
        bg.setFillStyle(0x0f1e3a, 0.90).setStrokeStyle(1.6, accent, 0.92);
        label.setColor('#ffffff');
      })
      .on('pointerdown', () => { sfxConfirm(scene); config.onPick(); });
  }
  return bg;
}

export interface ModernMoveConfig {
  move: { data: { name: string; type: string; pp: number }; pp: number };
  x: number;
  y: number;
  width: number;
  height: number;
  onPick: () => void;
}

/** Sleek Scarlet/Violet elemental move card with glowing type emblem, localized type, and PP readout. */
export function modernMoveButton(
  scene: Phaser.Scene,
  container: Phaser.GameObjects.Container,
  config: ModernMoveConfig,
): Phaser.GameObjects.Rectangle {
  const move = config.move;
  const disabled = move.pp <= 0;
  const accent = (TYPE_COLORS as Record<string, number>)[move.data.type] ?? PROD_UI.line;
  const shadow = scene.add.rectangle(config.x + 2, config.y + 3, config.width, config.height, 0x020612, 0.38);
  const bg = scene.add.rectangle(config.x, config.y, config.width, config.height,
    disabled ? 0x1c2330 : 0x0d1b34, disabled ? 0.72 : 0.93)
    .setStrokeStyle(1.75, disabled ? 0x485462 : accent, disabled ? 0.5 : 0.95);
  const sheen = scene.add.rectangle(config.x, config.y - config.height * 0.26, config.width - 6, Math.max(10, config.height * 0.34),
    0xffffff, disabled ? 0.015 : 0.05);
  const stripe = scene.add.rectangle(config.x - config.width / 2 + 5, config.y, 7, config.height - 10,
    disabled ? 0x5b646e : accent, 0.98);
  const typeRing = scene.add.circle(config.x + config.width / 2 - 23, config.y - 13, 13,
    disabled ? 0x39424c : accent, 0.24);
  const typeDot = scene.add.circle(config.x + config.width / 2 - 23, config.y - 13, 9.5,
    disabled ? 0x5f6871 : accent, 0.98).setStrokeStyle(1.2, 0xffffff, 0.42);
  const name = scene.add.text(config.x - config.width / 2 + 18, config.y - 21, tr(move.data.name), {
    fontSize: '14px', color: disabled ? '#737d87' : '#ffffff', fontStyle: 'bold',
    stroke: '#040a16', strokeThickness: 2,
    fixedWidth: config.width - 58,
  });
  const meta = scene.add.text(config.x - config.width / 2 + 18, config.y + 8,
    `${typeName(move.data.type)}  ·  PP ${move.pp}/${move.data.pp}`, {
      fontSize: '10px', color: disabled ? '#68717a' : '#cde0f5', fontStyle: 'bold',
      fixedWidth: config.width - 32,
    });
  container.add([shadow, bg, sheen, stripe, typeRing, typeDot, name, meta]);
  if (!disabled) {
    bg.setInteractive({ useHandCursor: true })
      .on('pointerover', () => {
        bg.setFillStyle(0x182f57, 0.97).setStrokeStyle(2, PROD_UI.gold, 1);
        name.setColor('#fff4b8');
        sfxMove(scene);
      })
      .on('pointerout', () => {
        bg.setFillStyle(0x0d1b34, 0.93).setStrokeStyle(1.75, accent, 0.95);
        name.setColor('#ffffff');
      })
      .on('pointerdown', () => { sfxConfirm(scene); config.onPick(); });
  }
  return bg;
}
