// Line icons drawn for this game, on a 24-unit square.
export const LINE = (d: string): string => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;

const FIELD = (d: string): string => LINE(d).replace('<svg', '<svg class="gl"');
export const FIELD_GLYPH = {
  craft: FIELD('<path d="m14 6 4 4M4 20l9.5-9.5M12 4l8 8-3 1-6-6z"/>'),
  roll: FIELD('<path d="M6 15a6.5 6.5 0 1 1 6.5 5.500M6 15l-3-2.500M6 15l3-2.5"/><circle cx="12.5" cy="13.5" r="1.8"/>'),
  crouch: FIELD('<circle cx="15" cy="7.5" r="2.5"/><path d="M13 11.5 8.5 13l2.5 3.500L8 20M13 11.500l1.5 3.5 3.5 1M3 20h18"/>'),
  swap: FIELD('<path d="M4 9h13l-3.5-3.500M20 15H7l3.5 3.5"/>'),
  aim: FIELD('<circle cx="12" cy="12" r="7"/><path d="M12 2.500v5M12 16.500v5M2.5 12h5M16.5 12h5"/>'),
  bike: FIELD('<circle cx="6" cy="16" r="3.8"/><circle cx="18" cy="16" r="3.8"/><path d="m6 16 4-7h5l3 7M10 9l3.5 7H6M9 6.500h2.500M14.5 9 14 6.500h3"/>'),
  menu: FIELD('<path d="M4 7h16M4 12h16M4 17h16"/>'),
  close: FIELD('<path d="m6 6 12 12M18 6 6 18"/>'),
};
