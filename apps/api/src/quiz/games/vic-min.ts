/**
 * Víc nebo míň — dvě karty, hráč vybere tu s víc obyvateli.
 *
 * Pravá karta po odhalení přejde doleva a přijde nová. Plán her chtěl,
 * aby zůstávala vítězná karta, jenže vítěz jen roste: po Praze by už
 * každá další dvojice byla zadarmo (D-024).
 *
 * Denní výzva je pevná řada 31 karet (30 dvojic), stejná pro všechny;
 * střídá se den obcí a den států. Série končí první chybou.
 */

import type { Rng } from '@vevit-games/engine/core';
import { OBCE, STATY, OBCE_ZDROJ, STATY_ZDROJ, type PopulationItem } from '../data/vic-min.js';
import type { QuizGame } from '../types.js';

export const DAILY_PAIRS = 30;
/** Volný režim má strop, ať relace nemůže růst donekonečna. */
const FREE_PAIRS = 150;

/** Dvě hodnoty blíž než 3 % by byly loterie, ne odhad. */
const MIN_RATIO = 1.03;
/** Ve dvojici se drží řádově podobná čísla; Praha proti Nýrsku nic nezkouší. */
const MAX_RATIO = 8;

type Category = 'obce' | 'staty';

interface State {
  category: Category;
  /** Indexy karet v pořadí, jak přijdou. */
  chain: number[];
  /** Kolik dvojic už hráč vyřešil (= aktuální dvojice je `chain[pos], chain[pos+1]`). */
  pos: number;
  score: number;
  over: boolean;
}

const pool = (category: Category): readonly PopulationItem[] => (category === 'obce' ? OBCE : STATY);

function ratio(a: number, b: number): number {
  return a >= b ? a / b : b / a;
}

/**
 * Šance na „víc" drží mezi 35 a 65 %. Čistých 50 % táhlo hru k velkým
 * městům (nad 40tisícovým městem je v rozsahu 8× jen pár větších, takže
 * vycházela pořád stejná); úplně podle počtu kandidátů by zase šlo tipovat
 * „velké město → další bude menší".
 */
const UP_MIN = 0.35;
const UP_MAX = 0.65;

/**
 * Řada karet, kde sousedé nejsou skoro stejní ani řádově odlišní a směr
 * (víc/míň) není předvídatelný. Další karta je náhodná ze všech, které se
 * hodí, takže se karty mezi hrami rovnoměrně střídají.
 */
export function buildChain(items: readonly PopulationItem[], length: number, rng: Rng): number[] {
  const used = new Set<number>();
  const first = rng.int(0, items.length);
  const chain = [first];
  used.add(first);

  while (chain.length < length && used.size < items.length) {
    const current = items[chain[chain.length - 1]!]!.value;
    const bigger: number[] = [];
    const smaller: number[] = [];
    items.forEach((item, i) => {
      if (used.has(i)) return;
      const r = ratio(item.value, current);
      if (r < MIN_RATIO || r > MAX_RATIO) return;
      (item.value > current ? bigger : smaller).push(i);
    });

    let next: number | undefined;
    if (bigger.length + smaller.length > 0) {
      const share = bigger.length / (bigger.length + smaller.length);
      const pUp = bigger.length === 0 ? 0 : smaller.length === 0 ? 1 : Math.min(UP_MAX, Math.max(UP_MIN, share));
      next = rng.pick(rng.next() < pUp ? bigger : smaller);
    } else {
      // Krajní případ: nic v rozsahu 8×, vezmi aspoň něco ne úplně stejného.
      const rest = items.map((_, i) => i).filter((i) => !used.has(i) && ratio(items[i]!.value, current) >= MIN_RATIO);
      next = rest.length > 0 ? rng.pick(rest) : undefined;
    }
    if (next === undefined) break;
    chain.push(next);
    used.add(next);
  }
  return chain;
}

const card = (item: PopulationItem, withValue: boolean) => ({
  name: item.name,
  sub: item.sub,
  ...(withValue ? { value: item.value } : {}),
});

function roundOf(state: State) {
  const items = pool(state.category);
  return {
    category: state.category,
    question: state.category === 'obce' ? 'Která obec má víc obyvatel?' : 'Který stát má víc obyvatel?',
    index: state.pos,
    total: state.chain.length - 1,
    // Levá karta už byla odhalená v minulém kole, takže její číslo nic neprozradí.
    a: card(items[state.chain[state.pos]!]!, true),
    b: card(items[state.chain[state.pos + 1]!]!, false),
  };
}

export const vicMin: QuizGame<State> = {
  slug: 'vic-min',
  maxSteps: FREE_PAIRS,

  start({ mode, day, rng }) {
    const dayIndex = Math.floor(Date.parse(`${day}T00:00:00Z`) / 86_400_000);
    const category: Category = mode === 'denni'
      ? (dayIndex % 2 === 0 ? 'obce' : 'staty')
      : (rng.next() < 0.5 ? 'obce' : 'staty');
    const length = (mode === 'denni' ? DAILY_PAIRS : FREE_PAIRS) + 1;
    const state: State = { category, chain: buildChain(pool(category), length, rng), pos: 0, score: 0, over: false };
    return { state, round: roundOf(state) };
  },

  current: (state) => (state.over ? null : roundOf(state)),

  answer(state, guess) {
    if (state.over) return { error: 'Hra už skončila.' };
    if (guess !== 'a' && guess !== 'b') return { error: 'Vyber jednu z karet.' };

    const items = pool(state.category);
    const a = items[state.chain[state.pos]!]!;
    const b = items[state.chain[state.pos + 1]!]!;
    const correct = (a.value > b.value ? 'a' : 'b') === guess;

    const next: State = { ...state, pos: state.pos + 1, score: state.score + (correct ? 1 : 0) };
    next.over = !correct || next.pos >= state.chain.length - 1;

    return {
      state: next,
      score: next.score,
      done: next.over,
      reveal: {
        correct,
        a: a.value,
        b: b.value,
        source: state.category === 'obce' ? OBCE_ZDROJ : STATY_ZDROJ,
      },
      round: next.over ? undefined : roundOf(next),
    };
  },
};
