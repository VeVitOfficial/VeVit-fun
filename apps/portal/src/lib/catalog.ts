/**
 * Katalog her.
 *
 * Manifesty se načítají staticky (portál je potřebuje pro výpis a hledání),
 * samotná hra se stahuje až při spuštění — každá je vlastní chunk.
 */

import type { GameManifest, GameModule, GameCategory } from '@vevit-games/engine';

import { manifest as kostkopad } from '@titles/kostkopad/src/manifest.js';
import { manifest as zdvojka } from '@titles/zdvojka/src/manifest.js';
import { manifest as had } from '@titles/had/src/manifest.js';
import { manifest as hledacMin } from '@titles/hledac-min/src/manifest.js';
import { manifest as petipismenka } from '@titles/petipismenka/src/manifest.js';
import { manifest as pasiansy } from '@titles/pasiansy/src/manifest.js';
import { manifest as mavnik } from '@titles/mavnik/src/manifest.js';
import { manifest as pexeso } from '@titles/pexeso/src/manifest.js';
import { manifest as ctyriVRade } from '@titles/ctyri-v-rade/src/manifest.js';
import { manifest as cihlobijec } from '@titles/cihlobijec/src/manifest.js';
import { manifest as invaze } from '@titles/invaze/src/manifest.js';
import { manifest as hladovec } from '@titles/hladovec/src/manifest.js';
import { manifest as bezec } from '@titles/bezec/src/manifest.js';
import { manifest as piskvorky } from '@titles/piskvorky/src/manifest.js';
import { manifest as odpal } from '@titles/odpal/src/manifest.js';
import { manifest as sudoku } from '@titles/sudoku/src/manifest.js';
import { manifest as kostka } from '@titles/kostka/src/manifest.js';
import { manifest as lovecUzemi } from '@titles/lovec-uzemi/src/manifest.js';
import { manifest as superSkokan } from '@titles/super-skokan/src/manifest.js';
import { manifest as utek } from '@titles/utek/src/manifest.js';
import { manifest as posledniObrana } from '@titles/posledni-obrana/src/manifest.js';
import { manifest as ohenAVoda } from '@titles/ohen-a-voda/src/manifest.js';
import { manifest as najezdnik } from '@titles/najezdnik/src/manifest.js';
import { manifest as stastnaOpice } from '@titles/stastna-opice/src/manifest.js';
import { manifest as pruchody } from '@titles/pruchody/src/manifest.js';
import { manifest as poulicniBitka } from '@titles/poulicni-bitka/src/manifest.js';
import { manifest as panacci } from '@titles/panacci/src/manifest.js';
import { manifest as kulickodraha } from '@titles/kulickodraha/src/manifest.js';
import { manifest as naklon } from '@titles/naklon/src/manifest.js';
import { manifest as tocenka } from '@titles/tocenka/src/manifest.js';
import { manifest as vodovod } from '@titles/vodovod/src/manifest.js';
import { manifest as osmismerka } from '@titles/osmismerka/src/manifest.js';
import { manifest as spojovacka } from '@titles/spojovacka/src/manifest.js';
import { manifest as mosty } from '@titles/mosty/src/manifest.js';
import { manifest as malovaneKrizovky } from '@titles/malovane-krizovky/src/manifest.js';
import { manifest as skladnik } from '@titles/skladnik/src/manifest.js';
import { manifest as paprsek } from '@titles/paprsek/src/manifest.js';
import { manifest as mahjongPaskovani } from '@titles/mahjong-paskovani/src/manifest.js';
import { manifest as prsi } from '@titles/prsi/src/manifest.js';
import { manifest as okoBere } from '@titles/oko-bere/src/manifest.js';
import { manifest as reversi } from '@titles/reversi/src/manifest.js';
import { manifest as dama } from '@titles/dama/src/manifest.js';
import { manifest as mlyn } from '@titles/mlyn/src/manifest.js';
import { manifest as lode } from '@titles/lode/src/manifest.js';
import { manifest as clovece } from '@titles/clovece/src/manifest.js';
import { manifest as zoliky } from '@titles/zoliky/src/manifest.js';
import { manifest as planetky } from '@titles/planetky/src/manifest.js';
import { manifest as obranaMesta } from '@titles/obrana-mesta/src/manifest.js';
import { manifest as bublinar } from '@titles/bublinar/src/manifest.js';
import { manifest as presSilnici } from '@titles/pres-silnici/src/manifest.js';
import { manifest as minigolf } from '@titles/minigolf/src/manifest.js';
import { manifest as vlastovka } from '@titles/vlastovka/src/manifest.js';
import { manifest as triPohledy } from '@titles/tri-pohledy/src/manifest.js';
import { manifest as podzemi } from '@titles/podzemi/src/manifest.js';
import { manifest as okruh } from '@titles/okruh/src/manifest.js';
import { manifest as semafor } from '@titles/semafor/src/manifest.js';
import { manifest as ovcak } from '@titles/ovcak/src/manifest.js';
import { manifest as sopka } from '@titles/sopka/src/manifest.js';
import { manifest as buchtarna } from '@titles/buchtarna/src/manifest.js';
import { manifest as ozvena } from '@titles/ozvena/src/manifest.js';
import { manifest as cara } from '@titles/cara/src/manifest.js';
import { manifest as obranaVeze } from '@titles/obrana-veze/src/manifest.js';
import { manifest as jezciDelostrelci } from '@titles/jezci-delostrelci/src/manifest.js';
import { manifest as rytmoskok } from '@titles/rytmoskok/src/manifest.js';
import { manifest as vicMin } from '@titles/vic-min/src/manifest.js';
import { manifest as pocet } from '@titles/pocet/src/manifest.js';
import { manifest as spojky } from '@titles/spojky/src/manifest.js';
import { manifest as emojiflix } from '@titles/emojiflix/src/manifest.js';

export interface CatalogEntry {
  manifest: GameManifest;
  load(): Promise<GameModule>;
}

export const catalog: CatalogEntry[] = [
  { manifest: kostkopad, load: () => import('@titles/kostkopad/src/index.js') as Promise<GameModule> },
  { manifest: petipismenka, load: () => import('@titles/petipismenka/src/index.js') as Promise<GameModule> },
  { manifest: zdvojka, load: () => import('@titles/zdvojka/src/index.js') as Promise<GameModule> },
  { manifest: had, load: () => import('@titles/had/src/index.js') as Promise<GameModule> },
  { manifest: hledacMin, load: () => import('@titles/hledac-min/src/index.js') as Promise<GameModule> },
  { manifest: pasiansy, load: () => import('@titles/pasiansy/src/index.js') as Promise<GameModule> },
  { manifest: mavnik, load: () => import('@titles/mavnik/src/index.js') as Promise<GameModule> },
  { manifest: pexeso, load: () => import('@titles/pexeso/src/index.js') as Promise<GameModule> },
  { manifest: ctyriVRade, load: () => import('@titles/ctyri-v-rade/src/index.js') as Promise<GameModule> },
  { manifest: cihlobijec, load: () => import('@titles/cihlobijec/src/index.js') as Promise<GameModule> },
  { manifest: invaze, load: () => import('@titles/invaze/src/index.js') as Promise<GameModule> },
  { manifest: hladovec, load: () => import('@titles/hladovec/src/index.js') as Promise<GameModule> },
  { manifest: bezec, load: () => import('@titles/bezec/src/index.js') as Promise<GameModule> },
  { manifest: piskvorky, load: () => import('@titles/piskvorky/src/index.js') as Promise<GameModule> },
  { manifest: odpal, load: () => import('@titles/odpal/src/index.js') as Promise<GameModule> },
  { manifest: sudoku, load: () => import('@titles/sudoku/src/index.js') as Promise<GameModule> },
  { manifest: kostka, load: () => import('@titles/kostka/src/index.js') as Promise<GameModule> },
  { manifest: lovecUzemi, load: () => import('@titles/lovec-uzemi/src/index.js') as Promise<GameModule> },
  { manifest: superSkokan, load: () => import('@titles/super-skokan/src/index.js') as Promise<GameModule> },
  { manifest: utek, load: () => import('@titles/utek/src/index.js') as Promise<GameModule> },
  { manifest: posledniObrana, load: () => import('@titles/posledni-obrana/src/index.js') as Promise<GameModule> },
  { manifest: ohenAVoda, load: () => import('@titles/ohen-a-voda/src/index.js') as Promise<GameModule> },
  { manifest: najezdnik, load: () => import('@titles/najezdnik/src/index.js') as Promise<GameModule> },
  { manifest: stastnaOpice, load: () => import('@titles/stastna-opice/src/index.js') as Promise<GameModule> },
  { manifest: pruchody, load: () => import('@titles/pruchody/src/index.js') as Promise<GameModule> },
  { manifest: poulicniBitka, load: () => import('@titles/poulicni-bitka/src/index.js') as Promise<GameModule> },
  { manifest: panacci, load: () => import('@titles/panacci/src/index.js') as Promise<GameModule> },
  { manifest: kulickodraha, load: () => import('@titles/kulickodraha/src/index.js') as Promise<GameModule> },
  { manifest: naklon, load: () => import('@titles/naklon/src/index.js') as Promise<GameModule> },
  { manifest: tocenka, load: () => import('@titles/tocenka/src/index.js') as Promise<GameModule> },
  { manifest: vodovod, load: () => import('@titles/vodovod/src/index.js') as Promise<GameModule> },
  { manifest: osmismerka, load: () => import('@titles/osmismerka/src/index.js') as Promise<GameModule> },
  { manifest: spojovacka, load: () => import('@titles/spojovacka/src/index.js') as Promise<GameModule> },
  { manifest: mosty, load: () => import('@titles/mosty/src/index.js') as Promise<GameModule> },
  { manifest: malovaneKrizovky, load: () => import('@titles/malovane-krizovky/src/index.js') as Promise<GameModule> },
  { manifest: skladnik, load: () => import('@titles/skladnik/src/index.js') as Promise<GameModule> },
  { manifest: paprsek, load: () => import('@titles/paprsek/src/index.js') as Promise<GameModule> },
  { manifest: mahjongPaskovani, load: () => import('@titles/mahjong-paskovani/src/index.js') as Promise<GameModule> },
  { manifest: prsi, load: () => import('@titles/prsi/src/index.js') as Promise<GameModule> },
  { manifest: okoBere, load: () => import('@titles/oko-bere/src/index.js') as Promise<GameModule> },
  { manifest: reversi, load: () => import('@titles/reversi/src/index.js') as Promise<GameModule> },
  { manifest: dama, load: () => import('@titles/dama/src/index.js') as Promise<GameModule> },
  { manifest: mlyn, load: () => import('@titles/mlyn/src/index.js') as Promise<GameModule> },
  { manifest: lode, load: () => import('@titles/lode/src/index.js') as Promise<GameModule> },
  { manifest: clovece, load: () => import('@titles/clovece/src/index.js') as Promise<GameModule> },
  { manifest: zoliky, load: () => import('@titles/zoliky/src/index.js') as Promise<GameModule> },
  { manifest: planetky, load: () => import('@titles/planetky/src/index.js') as Promise<GameModule> },
  { manifest: obranaMesta, load: () => import('@titles/obrana-mesta/src/index.js') as Promise<GameModule> },
  { manifest: bublinar, load: () => import('@titles/bublinar/src/index.js') as Promise<GameModule> },
  { manifest: presSilnici, load: () => import('@titles/pres-silnici/src/index.js') as Promise<GameModule> },
  { manifest: minigolf, load: () => import('@titles/minigolf/src/index.js') as Promise<GameModule> },
  { manifest: vlastovka, load: () => import('@titles/vlastovka/src/index.js') as Promise<GameModule> },
  { manifest: triPohledy, load: () => import('@titles/tri-pohledy/src/index.js') as Promise<GameModule> },
  { manifest: podzemi, load: () => import('@titles/podzemi/src/index.js') as Promise<GameModule> },
  { manifest: okruh, load: () => import('@titles/okruh/src/index.js') as Promise<GameModule> },
  { manifest: semafor, load: () => import('@titles/semafor/src/index.js') as Promise<GameModule> },
  { manifest: ovcak, load: () => import('@titles/ovcak/src/index.js') as Promise<GameModule> },
  { manifest: sopka, load: () => import('@titles/sopka/src/index.js') as Promise<GameModule> },
  { manifest: buchtarna, load: () => import('@titles/buchtarna/src/index.js') as Promise<GameModule> },
  { manifest: ozvena, load: () => import('@titles/ozvena/src/index.js') as Promise<GameModule> },
  { manifest: cara, load: () => import('@titles/cara/src/index.js') as Promise<GameModule> },
  { manifest: obranaVeze, load: () => import('@titles/obrana-veze/src/index.js') as Promise<GameModule> },
  { manifest: jezciDelostrelci, load: () => import('@titles/jezci-delostrelci/src/index.js') as Promise<GameModule> },
  { manifest: rytmoskok, load: () => import('@titles/rytmoskok/src/index.js') as Promise<GameModule> },
  { manifest: vicMin, load: () => import('@titles/vic-min/src/index.js') as Promise<GameModule> },
  { manifest: pocet, load: () => import('@titles/pocet/src/index.js') as Promise<GameModule> },
  { manifest: spojky, load: () => import('@titles/spojky/src/index.js') as Promise<GameModule> },
  { manifest: emojiflix, load: () => import('@titles/emojiflix/src/index.js') as Promise<GameModule> },
];

export const bySlug = (slug: string): CatalogEntry | undefined =>
  catalog.find((entry) => entry.manifest.slug === slug);

export const byCategory = (category: GameCategory): CatalogEntry[] =>
  catalog.filter((entry) => entry.manifest.category === category);

export const categoriesInOrder: GameCategory[] = [
  'logika', 'arkady', 'akce', 'spolu', 'karty', 'original',
];

/** Pořadí kategorií, ve kterém mají hry — prázdné police se nezobrazují. */
export const nonEmptyCategories = (): GameCategory[] =>
  categoriesInOrder.filter((category) => byCategory(category).length > 0);

/** Odstraní diakritiku a sjednotí velikost — hledání má být odpouštějící. */
function fold(text: string): string {
  return text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
}

export interface SearchFilters {
  category?: GameCategory | 'vse';
  /** Hry pro daný počet hráčů. */
  players?: number;
  /** Nejdelší přijatelná délka partie v minutách. */
  maxSessionMin?: number;
  touchOnly?: boolean;
}

/**
 * Fuzzy hledání necitlivé na diakritiku.
 * Skóre: shoda od začátku názvu > shoda kdekoliv v názvu > shoda ve štítcích.
 */
export function search(query: string, filters: SearchFilters = {}): CatalogEntry[] {
  const q = fold(query.trim());

  let results = catalog.filter((entry) => {
    const { manifest } = entry;
    if (filters.category && filters.category !== 'vse' && manifest.category !== filters.category) return false;
    if (filters.players != null) {
      if (filters.players < manifest.players.min || filters.players > manifest.players.max) return false;
    }
    if (filters.maxSessionMin != null && manifest.avgSessionMin > filters.maxSessionMin) return false;
    if (filters.touchOnly && !manifest.controls.touch) return false;
    return true;
  });

  if (q.length === 0) return results;

  const scored = results
    .map((entry) => {
      const title = fold(entry.manifest.title.cs);
      const titleEn = fold(entry.manifest.title.en);
      const tagline = fold(entry.manifest.tagline.cs);
      const tags = entry.manifest.tags.map(fold).join(' ');

      let score = 0;
      if (title.startsWith(q) || titleEn.startsWith(q)) score = 100;
      else if (title.includes(q) || titleEn.includes(q)) score = 70;
      else if (tags.includes(q)) score = 40;
      else if (tagline.includes(q)) score = 20;
      else if (subsequence(q, title)) score = 10;

      return { entry, score };
    })
    .filter((item) => item.score > 0)
    .sort((a, b) => b.score - a.score);

  return scored.map((item) => item.entry);
}

/** Písmena dotazu se v názvu vyskytují ve správném pořadí (překlepy, zkratky). */
function subsequence(needle: string, haystack: string): boolean {
  let i = 0;
  for (const char of haystack) {
    if (char === needle[i]) i++;
    if (i === needle.length) return true;
  }
  return needle.length === 0;
}
