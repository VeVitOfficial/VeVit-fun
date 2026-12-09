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
 * Řada karet, kde sousedé nejsou skoro stejní ani řádově odlišní a směr
 * (víc/míň) je náhodný, takže se nedá tipovat podle vzoru.
 */
export function buildChain(items: readonly PopulationItem[], length: number, rng: Rng): number[] {
  const order = rng.shuffle(items.map((_, i) => i));
  const used = new Set<number>();
  const chain = [order[0]!];
  used.add(order[0]!);

  while (chain.length < length && used.size < items.length) {
    const current = items[chain[chain.length - 1]!]!.value;
    const wantBigger = rng.next() < 0.5;
    const fits = (i: number, strict: boolean) => {
      if (used.has(i)) return false;
      const r = ratio(items[i]!.value, current);
      if (r < MIN_RATIO) return false;
      if (!strict) return true;
      return r <= MAX_RATIO && (items[i]!.value > current) === wantBigger;
    };
    const next = order.find((i) => fits(i, true))
      ?? order.find((i) => fits(i, false) && ratio(items[i]!.value, current) <= MAX_RATIO)
      ?? order.find((i) => fits(i, false));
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
