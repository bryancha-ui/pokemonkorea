// ── Legendary / mythical / Ultra Beast / Paradox guard ──────────────────────
// Ordinary trainers must never field a box-legendary, and Legendary / Mythical
// species can never breed or hatch from Eggs. Any National-Dex legendary that
// slips into a trainer team is swapped for a strong NON-legendary of similar
// tier. (Custom creatures — nabihalmang, hwanwoong, etc. — are the game's own
// species, not National-Dex legendaries, and are handled via `custom` keys.)

export const LEGENDARY_IDS = new Set<number>([
  // Gen 1 (Articuno, Zapdos, Moltres, Mewtwo, Mew)
  144, 145, 146, 150, 151,
  // Gen 2 (Raikou, Entei, Suicune, Lugia, Ho-Oh, Celebi)
  243, 244, 245, 249, 250, 251,
  // Gen 3 (Regis, Eon Duo, Weather Trio, Jirachi, Deoxys)
  377, 378, 379, 380, 381, 382, 383, 384, 385, 386,
  // Gen 4 (Lake Trio, Creation Trio, Heatran, Regigigas, Cresselia, Phione, Manaphy, Darkrai, Shaymin, Arceus)
  480, 481, 482, 483, 484, 485, 486, 487, 488, 489, 490, 491, 492, 493,
  // Gen 5 (Victini, Swords of Justice, Forces of Nature, Tao Trio, Keldeo, Meloetta, Genesect)
  494, 638, 639, 640, 641, 642, 643, 644, 645, 646, 647, 648, 649,
  // Gen 6 (Xerneas, Yveltal, Zygarde, Diancie, Hoopa, Volcanion)
  716, 717, 718, 719, 720, 721,
  // Gen 7 (Type: Null, Silvally, Tapus, Cosmog line, Ultra Beasts, Necrozma, Magearna, Marshadow, Zeraora, Meltan, Melmetal)
  772, 773, 785, 786, 787, 788, 789, 790, 791, 792,
  793, 794, 795, 796, 797, 798, 799,
  800, 801, 802, 803, 804, 805, 806, 807, 808, 809,
  // Gen 8 (Zacian, Zamazenta, Eternatus, Kubfu, Urshifu, Zarude, Regieleki, Regidrago, Glastrier, Spectrier, Calyrex, Enamorus)
  888, 889, 890, 891, 892, 893, 894, 895, 896, 897, 898, 905,
  // Gen 9 (Paradox species, Treasures of Ruin, Koraidon, Miraidon, Loyal Three, Ogerpon, Terapagos, Pecharunt)
  984, 985, 986, 987, 988, 989, 990, 991, 992, 993, 994, 995,
  1001, 1002, 1003, 1004, 1005, 1006, 1007, 1008, 1009, 1010,
  1014, 1015, 1016, 1017, 1020, 1021, 1022, 1023, 1024, 1025,
]);

export const LEGENDARY_CUSTOM_KEYS = new Set<string>([
  // Custom Onnuri myth/shrine legendaries flagged `legendary: true` in Pokedex.ts
  'moktakgwi',
  'nabicocoon',
  'nabihalmang',
  'hwanwoong',
  'poongbaek',
  'woosa',
  'woonsa',
  'noeryong',
]);

export function isLegendary(id: number): boolean {
  return LEGENDARY_IDS.has(id);
}

export function isLegendaryCustom(key?: string): boolean {
  return !!key && LEGENDARY_CUSTOM_KEYS.has(key);
}

// Strong but NON-legendary substitutes (pseudo-legendaries / heavy hitters).
const SUBS = [248, 149, 376, 445, 373, 635, 306, 464, 530, 612];

// Strong NON-legendary custom substitutes paired with custom legendary keys.
const CUSTOM_SUBS: Record<string, string> = {
  poongbaek: 'falcrush',
  woosa: 'turtleship',
  woonsa: 'thunderon',
  noeryong: 'seuphaisin',
  moktakgwi: 'daejangseung',
  nabicocoon: 'hallowknight',
  nabihalmang: 'hallowknight',
  hwanwoong: 'seuphaisin',
};

/** Return a safe, non-legendary id for a trainer's Pokémon (id `0` = custom is untouched). */
export function deLegendify(id: number): number {
  return isLegendary(id) ? SUBS[id % SUBS.length] : id;
}

/** Return a safe, non-legendary trainer roster entry (guards both numeric IDs and custom legendaries). */
export function deLegendifyEntry<T extends { id: number; level: number; custom?: string }>(entry: T): T {
  if (entry.custom) {
    if (isLegendaryCustom(entry.custom)) {
      return { ...entry, custom: CUSTOM_SUBS[entry.custom] ?? 'seuphaisin' };
    }
    return entry;
  }
  const safeId = deLegendify(entry.id);
  return safeId === entry.id ? entry : { ...entry, id: safeId };
}
