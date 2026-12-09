/**
 * Co která hra dává.
 *
 * XP se platí za **skutečný čas aktivní hry**, ne za skóre: skóre se mezi
 * hrami nedá srovnat a u většiny z nich ho server neumí ověřit. Čas ale
 * server změří sám (od `runs/start` do `runs/submit`), takže se nedá
 * zfalšovat. Váha hry říká, kolik minuta v ní stojí oproti základu.
 *
 * Váhy volí:
 *  - **intenzita** — reflexová hra, ve které se pořád něco děje, je
 *    „dražší" než hra, kde se čeká na tah soupeře;
 *  - **obtížnost** — těžší hry (manifest `difficulty` 4) mají víc;
 *  - **odolnost proti nečinnosti** — hry, které jdou nechat běžet
 *    (Buchtárna), mají váhu nízkou a krátký strop běhu.
 */

export interface GameXpProfile {
  /** Násobek základní sazby (1 = základ). */
  weight: number;
  /** Kratší běh se nepočítá — odfiltruje okamžité „sebevraždy". */
  minSeconds: number;
  /**
   * Nejmenší skóre, aby běh platil. Má smysl jen u her, kde vyšší skóre
   * znamená víc (běh bez bodů = nečinnost). U her s časem/tahy je 0.
   */
  minScore: number;
  /** Strop započitatelné délky jednoho běhu — otevřená hra nevydělává věčně. */
  maxRunMinutes: number;
}

const p = (
  weight: number, minSeconds: number, minScore: number, maxRunMinutes = 25,
): GameXpProfile => ({ weight, minSeconds, minScore, maxRunMinutes });

export const GAME_XP: Record<string, GameXpProfile> = {
  // --- Arkády: rychlé, pořád se něco děje ---
  bezec: p(1.0, 8, 10),
  mavnik: p(1.0, 8, 1),
  utek: p(1.0, 10, 1),
  had: p(1.0, 10, 1),
  planetky: p(1.0, 20, 1),
  'pres-silnici': p(1.0, 10, 1),
  odpal: p(1.0, 20, 1),
  'obrana-mesta': p(1.0, 30, 1),
  bublinar: p(1.0, 30, 1),
  kulickodraha: p(1.0, 15, 1),
  cihlobijec: p(1.1, 30, 1),
  hladovec: p(1.1, 30, 1),
  invaze: p(1.1, 30, 1),
  'lovec-uzemi': p(1.1, 30, 1),
  'super-skokan': p(1.2, 30, 1),
  // Hra na klikání: dá se nechat běžet, proto půlka sazby a půlka stropu.
  buchtarna: p(0.5, 60, 1, 10),

  // --- Akce: těžší a delší ---
  najezdnik: p(1.3, 30, 1),
  panacci: p(1.3, 45, 1),
  'poulicni-bitka': p(1.2, 30, 1),
  'posledni-obrana': p(1.2, 45, 1),
  'obrana-veze': p(1.2, 60, 1),
  podzemi: p(1.2, 45, 1),
  okruh: p(1.0, 30, 0),
  vlastovka: p(1.0, 15, 1),
  rytmoskok: p(1.0, 20, 1),

  // --- Logika: tichá, ale celou dobu se přemýšlí ---
  kostka: p(1.1, 20, 0),
  kostkopad: p(1.0, 20, 0),
  sudoku: p(1.2, 60, 0, 40),
  'hledac-min': p(1.0, 15, 0),
  mosty: p(1.2, 45, 0, 40),
  paprsek: p(1.2, 30, 0),
  pruchody: p(1.2, 20, 1),
  skladnik: p(1.2, 30, 0),
  tocenka: p(1.3, 30, 0),
  'tri-pohledy': p(1.2, 30, 1),
  naklon: p(1.0, 20, 1),
  ozvena: p(1.3, 30, 0),
  cara: p(1.2, 20, 0),
  sopka: p(1.1, 45, 1),
  semafor: p(1.0, 45, 1),
  ovcak: p(1.0, 30, 0),
  vodovod: p(1.0, 30, 1),
  osmismerka: p(0.9, 45, 0),
  spojovacka: p(0.9, 30, 0),
  'malovane-krizovky': p(1.1, 60, 0, 40),
  'mahjong-paskovani': p(1.0, 60, 0, 40),
  petipismenka: p(1.0, 20, 0),
  zdvojka: p(1.0, 20, 1),
  'stastna-opice': p(1.0, 30, 1),
  'ohen-a-voda': p(1.1, 30, 1),

  // --- Odhadovací hry (D-024): krátké kvízy, body počítá server ---
  'vic-min': p(0.9, 20, 1, 15),
  pocet: p(0.9, 20, 1, 15),
  spojky: p(1.0, 30, 1, 20),
  emojiflix: p(0.9, 20, 1, 15),

  // --- Karty a deskovky: čeká se na tahy, takže o něco míň ---
  prsi: p(0.8, 60, 1),
  'oko-bere': p(0.7, 45, 1),
  zoliky: p(1.0, 90, 1, 40),
  pasiansy: p(1.0, 60, 0, 40),
  dama: p(1.1, 90, 1, 40),
  reversi: p(1.1, 60, 1, 40),
  mlyn: p(1.0, 90, 1, 40),
  piskvorky: p(1.0, 45, 1),
  'ctyri-v-rade': p(1.0, 45, 1),
  lode: p(0.9, 60, 0, 40),
  pexeso: p(0.8, 30, 0),
  clovece: p(0.8, 90, 1, 40),
  minigolf: p(1.0, 60, 0),
  'jezci-delostrelci': p(1.1, 60, 1, 40),
};

export const KNOWN_GAMES: ReadonlySet<string> = new Set(Object.keys(GAME_XP));

/** Režimy, které XP nedávají (zkoušení vlastních úrovní, cvičení). */
export const NO_XP_MODES: ReadonlySet<string> = new Set(['editor', 'trenink']);
