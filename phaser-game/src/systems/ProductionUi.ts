import Phaser from 'phaser';
import { TYPE_COLORS } from '../data/StarterData';
import type { ItemDef } from './Items';
import { tr, typeName } from './i18n';
import { fontScaleForScene } from './UiScale';
import { sfxConfirm, sfxMove } from './UiSfx';
import { isTouchDevice, mobileSafeInsets } from './TouchControls';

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
  g.fillStyle(fill, alpha);
  g.fillRoundedRect(x, y, width, height, radius);
  g.lineStyle(1.5, stroke, 0.55);
  g.strokeRoundedRect(x, y, width, height, radius);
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
  g.fillStyle(0x04070f, 0.34);
  g.fillRoundedRect(x + 1, y + 6, w, h, r);
  g.fillStyle(0x0d1522, 0.90);
  g.fillRoundedRect(x, y, w, h, r);
  // Whose moment it is, as a slip of colour down the edge
  g.fillStyle(accent, 1);
  g.fillRoundedRect(x, y, 7, h, { tl: r, bl: r, tr: 0, br: 0 });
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
  const bottomClearance = isTouchDevice() ? 236 : 134;
  const cardXY = (safe: ReturnType<typeof mobileSafeInsets>) => ({
    x: config.side === 'enemy' ? safe.left + margin : safe.right - margin - width,
    y: config.side === 'enemy' ? safe.top + 16 : safe.bottom - bottomClearance - height,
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
      .setDepth(91).setScrollFactor(0).setData('battleUi2D', true).setVisible(!!type);
    const label = scene.add.text(chipX, y + 75, type ? typeName(type) : '', {
      fontSize: '13px', color: chipInk(col), fontStyle: 'bold',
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

/** Ink on pale type colours, paper on dark ones. */
function chipInk(color: number): string {
  const r = color >> 16 & 255, g = color >> 8 & 255, b = color & 255;
  return r * 0.3 + g * 0.59 + b * 0.11 > 132 ? '#131c2b' : '#ffffff';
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
    chip.label.setText(typeName(type)).setColor(chipInk((TYPE_COLORS as Record<string, number>)[type] ?? PROD_UI.line));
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

const PAPER = 0xf5ead2, INK = 0x0d1522;

/** A battle slab: dark glass with a coloured foot, turning to paper under the cursor. */
function slab(scene: Phaser.Scene, container: Phaser.GameObjects.Container, x: number, y: number, w: number, h: number, accent: number, disabled: boolean): { hit: Phaser.GameObjects.Rectangle; paint(on: boolean): void } {
  const g = scene.add.graphics(), l = x - w / 2, top = y - h / 2, r = Math.min(12, h * 0.24);
  const paint = (on: boolean) => {
    const rise = on ? 3 : 0;
    g.clear();
    g.fillStyle(0x04070f, on ? 0.46 : 0.30); g.fillRoundedRect(l + 1, top + 5, w, h, r);
    g.fillStyle(accent, disabled ? 0.35 : 1); g.fillRoundedRect(l, top - rise, w, h, r);
    g.fillStyle(on ? PAPER : INK, disabled ? 0.62 : on ? 1 : 0.94); g.fillRoundedRect(l, top - rise, w, h - 5, { tl: r, tr: r, bl: r * 0.75, br: r * 0.75 });
    // The colour washes in from the left and is gone by the middle
    if (!disabled) { const a = on ? 0.20 : 0.26; g.fillGradientStyle(accent, accent, accent, accent, a, 0, a, 0); g.fillRect(l + r, top - rise + 1, w * 0.66, h - 7); g.fillStyle(accent, a); g.fillRoundedRect(l, top - rise + 1, r, h - 7, { tl: r * 0.9, tr: 0, bl: r * 0.7, br: 0 }); }
  };
  paint(false);
  const hit = scene.add.rectangle(x, y, w, h, 0xffffff, 0.001);
  container.add([g, hit]);
  return { hit, paint };
}

/** Command button for battles. */
export function modernButton(
  scene: Phaser.Scene,
  container: Phaser.GameObjects.Container,
  config: ModernButtonConfig,
): Phaser.GameObjects.Rectangle {
  const { hit, paint } = slab(scene, container, config.x, config.y, config.width, config.height, config.accent ?? PROD_UI.gold, !!config.disabled);
  const label = scene.add.text(config.x, config.y - 2, config.label.replace(/^[^\p{L}\p{N}←]+/u, ''), {
    fontSize: '17px', color: config.disabled ? '#7d8796' : '#fbf5e6', fontStyle: 'bold', align: 'center',
    fixedWidth: config.width - 16,
  }).setOrigin(0.5);
  container.add(label);
  if (!config.disabled) {
    hit.setInteractive({ useHandCursor: true })
      .on('pointerover', () => { paint(true); label.setColor('#131c2b').setY(config.y - 5); sfxMove(scene); })
      .on('pointerout', () => { paint(false); label.setColor('#fbf5e6').setY(config.y - 2); })
      .on('pointerdown', () => { sfxConfirm(scene); config.onPick(); });
  }
  return hit;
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

/** A move: its name, its type in colour, and what is left of it. */
export function modernMoveButton(
  scene: Phaser.Scene,
  container: Phaser.GameObjects.Container,
  config: ModernMoveConfig,
): Phaser.GameObjects.Rectangle {
  const { move, x, y, width: w, height: h } = config, disabled = move.pp <= 0;
  const accent = (TYPE_COLORS as Record<string, number>)[move.data.type] ?? PROD_UI.line, left = x - w / 2 + 16;
  const { hit, paint } = slab(scene, container, x, y, w, h, accent, disabled);
  const low = move.pp <= move.data.pp * 0.25;
  const name = scene.add.text(left, y - h * 0.32, tr(move.data.name), { fontSize: '18px', color: disabled ? '#7d8796' : '#fbf5e6', fontStyle: 'bold', fixedWidth: w - 26 });
  const type = scene.add.text(left, y + h * 0.10, typeName(move.data.type), { fontSize: '13px', color: disabled ? '#7d8796' : '#d9dee6', fontStyle: 'bold' });
  const pp = scene.add.text(x + w / 2 - 14, y + h * 0.10, `PP ${move.pp}/${move.data.pp}`, { fontSize: '13px', color: disabled ? '#7d8796' : low ? '#ffb09c' : '#d9dee6', fontStyle: 'bold' }).setOrigin(1, 0);
  container.add([name, type, pp]);
  if (!disabled) {
    hit.setInteractive({ useHandCursor: true })
      .on('pointerover', () => { paint(true); name.setColor('#131c2b'); type.setColor('#4d4a40'); pp.setColor(low ? '#b8331f' : '#4d4a40'); sfxMove(scene); config.onHover?.(true); })
      .on('pointerout', () => { paint(false); name.setColor('#fbf5e6'); type.setColor('#d9dee6'); pp.setColor(low ? '#ffb09c' : '#d9dee6'); config.onHover?.(false); })
      .on('pointerdown', () => { sfxConfirm(scene); config.onPick(); });
  }
  return hit;
}
