import Phaser from 'phaser';
import { TYPE_COLORS } from '../data/StarterData';
import type { ItemDef } from './Items';
import { tr, typeName } from './i18n';
import { fontScaleForScene } from './UiScale';
import { sfxConfirm, sfxMove } from './UiSfx';
import { mobileSafeInsets } from './TouchControls';

/** Pokémon Legends: Arceus inspired Hisui Survey Indigo + Brushed Gold + Washi Cream UI palette. */
export const PROD_UI = {
  ink: 0x0f1829,
  panel: 0x15233b,
  panelRaised: 0x1d3050,
  line: 0xc9a24b,
  gold: 0xe6bc56,
  text: '#fbf5e6',
  muted: '#cfc3a8',
  cyan: 0x62c2b2,     // Hisui celadon-jade Survey accent (replaces modern sci-fi neon cyan)
  yellow: 0xffe484,
  green: 0x4bc878,
  amber: 0xe8b448,
  red: 0xc83e2e,      // Hisui vermilion Survey seal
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
  const alpha = options.alpha ?? 0.94;
  const stroke = options.stroke ?? PROD_UI.line;
  const radius = options.radius ?? 14;
  const g = scene.add.graphics();
  if (options.shadow !== false) {
    g.fillStyle(0x040811, 0.46);
    g.fillRoundedRect(x + 4, y + 6, width, height, radius);
  }
  // Deep Hisui Survey Indigo lacquer body + subtle warm washi upper sheen
  g.fillStyle(fill, alpha);
  g.fillRoundedRect(x, y, width, height, radius);
  g.fillStyle(0xfff3d8, 0.04);
  g.fillRoundedRect(x + 2, y + 2, width - 4, Math.max(12, Math.round(height * 0.38)), Math.max(5, radius - 2));
  // Outer brushed gold/accent frame + inner fine washi double-border rule
  g.lineStyle(1.9, stroke, 0.90);
  g.strokeRoundedRect(x, y, width, height, radius);
  if (width >= 60 && height >= 36) {
    g.lineStyle(1, 0xf6ecd6, 0.24);
    g.strokeRoundedRect(x + 4.5, y + 4.5, width - 9, height - 9, Math.max(4, radius - 4));
  }
  return g;
}

/**
 * Draw a Legends: Arceus Hisui Survey Indigo & Brushed Gold dialogue scroll capsule
 * on the bottom-left (`x: 12..W*0.598, y: H - 114..H - 8`), leaving the right side
 * open for floating Hisui command plates so the 3D battle arena shines around the UI.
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
  const r = 15;
  const g = scene.add.graphics().setDepth(9).setScrollFactor(0).setData('battleUi2D', true);
  // Sumi drop shadow
  g.fillStyle(0x04070f, 0.48);
  g.fillRoundedRect(x + 4, y + 6, w, h, r);
  // Deep Hisui Survey Indigo scroll body
  g.fillStyle(0x101a2d, 0.90);
  g.fillRoundedRect(x, y, w, h, r);
  // Warm parchment inner double hairline
  g.lineStyle(2.0, accent, 0.92);
  g.strokeRoundedRect(x, y, w, h, r);
  g.lineStyle(1, 0xf6ecd6, 0.25);
  g.strokeRoundedRect(x + 5, y + 5, w - 10, h - 10, r - 4);
  // Vermilion Survey seal bar on left + brushed gold underline flourish
  g.fillStyle(PROD_UI.red, 0.96);
  g.fillRoundedRect(x + 9, y + 15, 4, h - 30, 2);
  g.lineStyle(1.4, PROD_UI.gold, 0.48);
  g.beginPath();
  g.moveTo(x + r + 8, y + h - 5);
  g.lineTo(x + w - r - 8, y + h - 5);
  g.strokePath();
  return g;
}

/** Configure a battle scene's `dialogText` with safe wrap bounds and an inner
 *  geometry mask matching `styleBattleDialogBar`. */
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
  dialogText.setPosition(barX + 19, barY + 10);
  dialogText.setColor(PROD_UI.text);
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
 * Builds a safe-area aware Legends: Arceus Hisui Survey Indigo & Gold battle HUD card.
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
  const accent = config.accent ?? (config.side === 'player' ? PROD_UI.gold : PROD_UI.red);
  const panel = roundedPanel(scene, x, y, width, height, {
    fill: PROD_UI.ink, alpha: 0.90, stroke: PROD_UI.gold, radius: 14,
  });
  // Hisui Survey side seal ribbon + brushed gold header rule
  panel.fillStyle(accent, 0.96);
  panel.fillRoundedRect(x + 6, y + 11, 4, height - 22, 2);
  panel.lineStyle(1.1, PROD_UI.gold, 0.42);
  panel.beginPath();
  panel.moveTo(x + 16, y + 32);
  panel.lineTo(x + width - 14, y + 32);
  panel.strokePath();
  panel.setDepth(90).setScrollFactor(0).setData('battleUi2D', true);

  const nameText = scene.add.text(x + 17, y + 9, config.name, {
    fontSize: '15px', color: PROD_UI.text, fontStyle: 'bold',
    stroke: '#070d18', strokeThickness: 2,
    fixedWidth: width - 92,
  }).setDepth(91).setScrollFactor(0).setData('battleUi2D', true);
  const levelText = scene.add.text(x + width - 13, y + 10, `Lv.${config.level}`, {
    fontSize: '13px', color: '#ffe89c', fontStyle: 'bold',
    stroke: '#070d18', strokeThickness: 2,
  }).setOrigin(1, 0).setDepth(91).setScrollFactor(0).setData('battleUi2D', true);

  const hpX = x + 16;
  const hpWidth = width - 32;
  const hpY = y + 43;
  const track = scene.add.rectangle(hpX + hpWidth / 2, hpY, hpWidth + 6, 13, 0x070d18, 0.95)
    .setStrokeStyle(1.2, 0xf6ecd6, 0.28).setDepth(91).setScrollFactor(0).setData('battleUi2D', true);
  const ratio = Phaser.Math.Clamp(config.maxHp > 0 ? config.hp / config.maxHp : 0, 0, 1);
  const hpBar = scene.add.rectangle(hpX, hpY, hpWidth * ratio, 9, hpColor(ratio))
    .setOrigin(0, 0.5).setDepth(92).setScrollFactor(0).setData('battleUi2D', true);
  const hpText = scene.add.text(x + width - 14, y + 53, `${config.hp}/${config.maxHp}`, {
    fontSize: '10px', color: '#efe5cf', fontStyle: 'bold',
  }).setOrigin(1, 0).setDepth(91).setScrollFactor(0).setData('battleUi2D', true);

  const objects: Phaser.GameObjects.GameObject[] = [panel, nameText, levelText, track, hpBar, hpText];
  const types = config.types.filter(Boolean) as string[];
  const typeChips: BattleHud['typeChips'] = [];
  for (let index = 0; index < 2; index++) {
    const type = types[index];
    const chipW = 86;
    const chipX = x + 16 + chipW / 2 + index * (chipW + 7);
    const col = type ? (TYPE_COLORS as Record<string, number>)[type] ?? PROD_UI.line : PROD_UI.line;
    const chip = scene.add.rectangle(chipX, y + 75, chipW, 20, col, 0.95)
      .setStrokeStyle(1.2, 0xfff3d6, 0.42).setDepth(91).setScrollFactor(0).setData('battleUi2D', true).setVisible(!!type);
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

export function syncBattleHudTypes(hud: BattleHud | undefined, types: Array<string | undefined>): void {
  if (!hud) return;
  const visible = types.filter(Boolean) as string[];
  hud.typeChips.forEach((chip, index) => {
    const type = visible[index];
    chip.background.setVisible(!!type);
    chip.label.setVisible(!!type);
    if (!type) return;
    chip.background.setFillStyle((TYPE_COLORS as Record<string, number>)[type] ?? PROD_UI.line, 0.95);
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

/** Legends: Arceus Hisui Survey command plate with brushed gold frame & seal stripe. */
export function modernButton(
  scene: Phaser.Scene,
  container: Phaser.GameObjects.Container,
  config: ModernButtonConfig,
): Phaser.GameObjects.Rectangle {
  const accent = config.accent ?? PROD_UI.gold;
  const shadow = scene.add.rectangle(config.x + 2, config.y + 3, config.width, config.height, 0x04070f, 0.42);
  const bg = scene.add.rectangle(config.x, config.y, config.width, config.height,
    config.disabled ? 0x1b2230 : 0x132138, config.disabled ? 0.64 : 0.93)
    .setStrokeStyle(1.7, config.disabled ? 0x455060 : accent, config.disabled ? 0.42 : 0.94);
  const sheen = scene.add.rectangle(config.x, config.y - config.height * 0.24, config.width - 6, Math.max(8, config.height * 0.34),
    0xfff3d6, config.disabled ? 0.015 : 0.04);
  const stripe = scene.add.rectangle(config.x - config.width / 2 + 5, config.y, 5, config.height - 10,
    config.disabled ? 0x555e6a : accent, 0.98);
  const label = scene.add.text(config.x + 2, config.y, config.label, {
    fontSize: '15px', color: config.disabled ? '#768292' : '#fbf5e6', fontStyle: 'bold', align: 'center',
    stroke: '#070d18', strokeThickness: 2,
    fixedWidth: config.width - 20,
  }).setOrigin(0.5);
  container.add([shadow, bg, sheen, stripe, label]);
  if (!config.disabled) {
    bg.setInteractive({ useHandCursor: true })
      .on('pointerover', () => {
        bg.setFillStyle(0x21375c, 0.97).setStrokeStyle(2.1, PROD_UI.gold, 1);
        label.setColor('#fff0ad');
        sfxMove(scene);
      })
      .on('pointerout', () => {
        bg.setFillStyle(0x132138, 0.93).setStrokeStyle(1.7, accent, 0.94);
        label.setColor('#fbf5e6');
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
  onHover?: (hovering: boolean) => void;
}

/** Legends: Arceus Hisui Survey move scroll plate with elemental seal emblem and PP readout. */
export function modernMoveButton(
  scene: Phaser.Scene,
  container: Phaser.GameObjects.Container,
  config: ModernMoveConfig,
): Phaser.GameObjects.Rectangle {
  const move = config.move;
  const disabled = move.pp <= 0;
  const accent = (TYPE_COLORS as Record<string, number>)[move.data.type] ?? PROD_UI.line;
  const shadow = scene.add.rectangle(config.x + 2, config.y + 3, config.width, config.height, 0x04070f, 0.42);
  const bg = scene.add.rectangle(config.x, config.y, config.width, config.height,
    disabled ? 0x1c2330 : 0x122036, disabled ? 0.72 : 0.94)
    .setStrokeStyle(1.8, disabled ? 0x485462 : accent, disabled ? 0.5 : 0.95);
  const sheen = scene.add.rectangle(config.x, config.y - config.height * 0.26, config.width - 6, Math.max(10, config.height * 0.34),
    0xfff3d6, disabled ? 0.015 : 0.045);
  const stripe = scene.add.rectangle(config.x - config.width / 2 + 5, config.y, 7, config.height - 10,
    disabled ? 0x5b646e : accent, 0.98);
  const typeRing = scene.add.circle(config.x + config.width / 2 - 23, config.y - 13, 13,
    disabled ? 0x39424c : accent, 0.26);
  const typeDot = scene.add.circle(config.x + config.width / 2 - 23, config.y - 13, 9.5,
    disabled ? 0x5f6871 : accent, 0.98).setStrokeStyle(1.3, 0xfff3d6, 0.52);
  const name = scene.add.text(config.x - config.width / 2 + 18, config.y - 21, tr(move.data.name), {
    fontSize: '14px', color: disabled ? '#737d87' : '#fbf5e6', fontStyle: 'bold',
    stroke: '#070d18', strokeThickness: 2,
    fixedWidth: config.width - 58,
  });
  const meta = scene.add.text(config.x - config.width / 2 + 18, config.y + 8,
    `${typeName(move.data.type)}  ·  PP ${move.pp}/${move.data.pp}`, {
      fontSize: '10px', color: disabled ? '#68717a' : '#e2d6bc', fontStyle: 'bold',
      fixedWidth: config.width - 32,
    });
  container.add([shadow, bg, sheen, stripe, typeRing, typeDot, name, meta]);
  if (!disabled) {
    bg.setInteractive({ useHandCursor: true })
      .on('pointerover', () => {
        bg.setFillStyle(0x1f3559, 0.98).setStrokeStyle(2.1, PROD_UI.gold, 1);
        name.setColor('#fff0ad');
        sfxMove(scene);
        config.onHover?.(true);
      })
      .on('pointerout', () => {
        bg.setFillStyle(0x122036, 0.94).setStrokeStyle(1.8, accent, 0.95);
        name.setColor('#fbf5e6');
        config.onHover?.(false);
      })
      .on('pointerdown', () => { sfxConfirm(scene); config.onPick(); });
  }
  return bg;
}
