// ── Words that stand in the world ────────────────────────────────────────────
// Names over people, names of places and boards that point the way. Every one is
// drawn afresh at print resolution instead of enlarging the 2D map's small text.

export type SignKind = 'person' | 'way' | 'place' | 'note' | 'mark';
export interface SignArt { canvas: HTMLCanvasElement; width: number; height: number; kind: SignKind }

const INK = '#0d1522', PAPER = '#f7ecd4', RED = '#cc4430', GOLD = '#e6bc56';
const SERIF = '"Nanum Myeongjo","Noto Serif KR","AppleMyungjo","Apple SD Gothic Neo",Batang,serif';
const SANS = '"Pretendard","Apple SD Gothic Neo","Noto Sans KR","Malgun Gothic",system-ui,sans-serif';
const ARROWS: Record<string, number> = { '→': 0, '➡': 0, '↓': 90, '⬇': 90, '←': 180, '⬅': 180, '↑': 270, '⬆': 270 };
const PX = 104;   // canvas pixels per world unit

interface Read { lines: string[]; sub: string[]; turn: number | null }

/** Separate what a label says from the ornaments typed around it. */
function read(raw: string): Read {
  let turn: number | null = null;
  const clean = raw.replace(/[→➡↓⬇←⬅↑⬆]/gu, c => { turn ??= ARROWS[c]; return ' '; })
    .replace(/[\p{Extended_Pictographic}\u{FE0F}\u{200D}\u{20E3}～〜✦★☆▶◀▲▼]/gu, ' ')
    .split('\n').map(l => l.replace(/\s+/g, ' ').replace(/^[\s·—–:-]+|[\s·—–:-]+$/g, '').trim()).filter(Boolean);
  if (!clean.length) return { lines: [], sub: [], turn };
  let [head, ...sub] = clean;
  if (clean.length === 1) {
    const paren = /^(.{2,}?)\s*\(([^()]+)\)$/.exec(head), dash = /^(.{2,}?)\s*[—–]\s*(.{2,})$/.exec(head) ?? /^(.{2,}?)\s·\s(.{2,})$/.exec(head);
    const cut = dash ?? paren;
    if (cut) { head = cut[1]; sub = [cut[2].replace(/^\(|\)$/g, '')]; }
  }
  return { lines: [head], sub: sub.slice(0, 7), turn };
}

export function signKind(raw: string, person: boolean): SignKind {
  if (person) return 'person';
  const bare = raw.trim();
  if (/^[!?！？…]{1,3}$/.test(bare)) return 'mark';
  if (/[→➡↓⬇←⬅↑⬆]/u.test(bare)) return 'way';
  const r = read(raw);
  return !r.lines.length ? 'mark' : r.lines[0].length > 24 || /[.!?。！？]$/.test(r.lines[0]) ? 'note' : 'place';
}

const round = (g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) => { g.beginPath(); g.roundRect(x, y, w, h, r); };

export function drawSign(raw: string, person: boolean, accent?: string): SignArt | null {
  const kind = signKind(raw, person), said = read(raw), k = PX;
  const c = document.createElement('canvas'), g = c.getContext('2d')!;
  const size = (w: number, h: number) => { c.width = Math.ceil(w); c.height = Math.ceil(h); g.textBaseline = 'middle'; g.lineJoin = 'round'; };
  const measure = (font: string, t: string) => { g.font = font; return g.measureText(t).width; };
  const done = (): SignArt => ({ canvas: c, width: c.width / k, height: c.height / k, kind });

  if (kind === 'mark') {
    // A thought held above someone: paper disc, one stroke of red
    const t = raw.trim(), s = 0.46 * k; if (!t) return null;
    size(s * 1.3, s * 1.3); g.translate(s * 0.65, s * 0.6);
    g.shadowColor = 'rgba(5,9,17,.5)'; g.shadowBlur = 8; g.shadowOffsetY = 3;
    g.fillStyle = PAPER; g.beginPath(); g.arc(0, 0, s * 0.44, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.moveTo(-s * 0.12, s * 0.38); g.lineTo(0, s * 0.62); g.lineTo(s * 0.12, s * 0.38); g.fill();
    g.shadowColor = 'transparent'; g.fillStyle = RED; g.textAlign = 'center'; g.font = `900 ${s * (t.length > 1 ? 0.42 : 0.6)}px ${SANS}`; g.fillText(t, 0, s * 0.03);
    return done();
  }
  if (!said.lines.length) return null;

  if (kind === 'person') {
    // Small and quiet: the face matters more than the caption
    const f = 0.185 * k, font = `700 ${f}px ${SANS}`, name = [said.lines[0], ...said.sub].join(' · '), w = measure(font, name), h = f * 1.62;
    size(w + f * 1.7 + 16, h + 16); g.translate(8, 6);
    g.shadowColor = 'rgba(4,8,16,.45)'; g.shadowBlur = 7; g.shadowOffsetY = 2;
    g.fillStyle = 'rgba(13,21,34,.74)'; round(g, 0, 0, w + f * 1.7, h, h / 2); g.fill();
    g.shadowColor = 'transparent'; g.fillStyle = accent ?? GOLD; g.beginPath(); g.arc(f * 0.62, h / 2, f * 0.15, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#fffaf0'; g.font = font; g.fillText(name, f * 1.02, h / 2 + f * 0.05);
    return done();
  }

  if (kind === 'way') {
    // A lacquered board; a red seal carries the arrow on the side it points to
    const f = 0.27 * k, s = 0.165 * k, font = `800 ${f}px ${SERIF}`, small = `600 ${s}px ${SANS}`;
    const text = Math.max(measure(font, said.lines[0]), ...said.sub.map(t => measure(small, t)));
    const disc = f * 1.5, h = Math.max(f * 1.95, f * 1.3 + said.sub.length * s * 1.45 + f * 0.6), w = text + disc + f * 1.35, right = said.turn === 0;
    size(w + 20, h + 22); g.translate(10, 7);
    g.shadowColor = 'rgba(3,6,13,.55)'; g.shadowBlur = 9; g.shadowOffsetY = 4;
    const board = g.createLinearGradient(0, 0, 0, h); board.addColorStop(0, '#1d2a40'); board.addColorStop(1, INK);
    g.fillStyle = board; round(g, 0, 0, w, h, h * 0.2); g.fill(); g.shadowColor = 'transparent';
    g.strokeStyle = 'rgba(230,188,86,.85)'; g.lineWidth = 2; round(g, 5, 5, w - 10, h - 10, h * 0.15); g.stroke();
    const cx = right ? w - f * 0.42 - disc / 2 : f * 0.42 + disc / 2;
    g.fillStyle = RED; g.beginPath(); g.arc(cx, h / 2, disc / 2, 0, Math.PI * 2); g.fill();
    g.save(); g.translate(cx, h / 2); g.rotate((said.turn ?? 0) * Math.PI / 180); g.strokeStyle = PAPER; g.lineWidth = f * 0.15; g.lineCap = 'round';
    g.beginPath(); g.moveTo(-f * 0.38, 0); g.lineTo(f * 0.36, 0); g.moveTo(f * 0.06, -f * 0.31); g.lineTo(f * 0.38, 0); g.lineTo(f * 0.06, f * 0.31); g.stroke(); g.restore();
    const x = right ? f * 0.55 : f * 0.75 + disc, top = said.sub.length ? f * 0.95 : h / 2 + f * 0.04;
    g.fillStyle = PAPER; g.font = font; g.fillText(said.lines[0], x, top);
    g.font = small; g.fillStyle = '#c3ccd8'; said.sub.forEach((t, i) => g.fillText(t, x, top + f * 0.95 + i * s * 1.45));
    return done();
  }

  // A place announces itself in serif over the scenery, with no box behind it;
  // a note is the same voice spoken quietly.
  const note = kind === 'note', f = (note ? 0.2 : 0.315) * k, s = 0.185 * k;
  const font = note ? `700 ${f}px ${SANS}` : `800 ${f}px ${SERIF}`, small = `600 ${s}px ${SANS}`;
  const w = Math.max(measure(font, said.lines[0]), ...said.sub.map(t => measure(small, t))) + f * 1.6;
  const rule = note ? 0 : f * 0.42, h = f * 1.5 + rule + said.sub.length * s * 1.5 + f * 0.35;
  size(w, h); g.textAlign = 'center';
  const put = (t: string, y: number, ft: string, fill: string, edge: number) => {
    g.font = ft; g.shadowColor = 'rgba(4,8,16,.75)'; g.shadowBlur = edge * 2.4; g.shadowOffsetY = 2;
    g.strokeStyle = 'rgba(9,15,27,.72)'; g.lineWidth = edge; g.strokeText(t, w / 2, y);
    g.shadowColor = 'transparent'; g.fillStyle = fill; g.fillText(t, w / 2, y);
  };
  put(said.lines[0], f * 0.85, font, '#fff8e8', f * 0.17);
  if (!note) {
    const y = f * 1.62, half = Math.min(w * 0.34, f * 2.2);
    g.shadowColor = 'rgba(4,8,16,.7)'; g.shadowBlur = 5;
    const line = g.createLinearGradient(w / 2 - half, 0, w / 2 + half, 0); line.addColorStop(0, 'rgba(230,188,86,0)'); line.addColorStop(0.5, GOLD); line.addColorStop(1, 'rgba(230,188,86,0)');
    g.fillStyle = line; g.fillRect(w / 2 - half, y - 1.5, half * 2, 3);
    g.fillStyle = RED; g.save(); g.translate(w / 2, y); g.rotate(Math.PI / 4); g.fillRect(-4.5, -4.5, 9, 9); g.restore(); g.shadowColor = 'transparent';
  }
  said.sub.forEach((t, i) => put(t, f * 1.5 + rule + s * (0.75 + i * 1.5), small, '#efe6d2', s * 0.2));
  return done();
}
