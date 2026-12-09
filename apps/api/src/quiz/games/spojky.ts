/**
 * Spojky — 16 slov, najdi 4 skupiny po 4.
 *
 * Server drží rozdělení do skupin. Klient dostane jen zamíchaná slova a po
 * tipu, jestli skupina sedí (a „o jedno vedle"). Barvy jednotlivých tipů
 * (pro sdílení) prozradí až shrnutí na konci, jinak by šly skupiny vyčíst
 * ze špatných tipů.
 *
 * Body: 20 za každou nalezenou skupinu, při výhře navíc 5 za každý
 * nevyužitý pokus. Nejvýš 100.
 */

import { createRng } from '@vevit-games/engine/core';
import { dayNumber } from '@vevit-games/rules/kviz';
import { SADY } from '../data/spojky.js';
import type { QuizGame } from '../types.js';

export const MAX_MISTAKES = 4;
const GROUPS = 4;

interface State {
  set: number;
  /** Všech 16 slov v pořadí, jak je hráč vidí. */
  order: string[];
  /** Indexy nalezených skupin v pořadí nalezení. */
  solved: number[];
  mistakes: number;
  /** Úrovně slov každého tipu — pro sdílení, ven až na konci. */
  rows: number[][];
  /** Už zkoušené špatné čtveřice (seřazené, spojené), ať se nepočítají dvakrát. */
  tried: string[];
  over: boolean;
}

/**
 * Pořadí sad pro denní výzvu: pevně zamíchané, ať po sobě nejdou sady
 * v pořadí, jak jsou v souboru. Po vyčerpání se kolečko opakuje.
 */
const DAILY_ORDER = createRng('spojky:poradi-sad').shuffle(SADY.map((_, i) => i));

const groupOf = (state: State, word: string): number =>
  SADY[state.set]!.groups.findIndex(([, words]) => words.includes(word));

const group = (state: State, index: number) => {
  const [name, words] = SADY[state.set]!.groups[index]!;
  return { name, words: [...words], level: index + 1 };
};

function roundOf(state: State) {
  const done = new Set(state.solved.flatMap((g) => SADY[state.set]!.groups[g]![1]));
  return {
    words: state.order.filter((w) => !done.has(w)),
    solved: state.solved.map((g) => group(state, g)),
    mistakes: state.mistakes,
    maxMistakes: MAX_MISTAKES,
  };
}

const scoreOf = (state: State): number =>
  state.solved.length * 20 + (state.solved.length === GROUPS ? (MAX_MISTAKES - state.mistakes) * 5 : 0);

export const spojky: QuizGame<State> = {
  slug: 'spojky',
  maxSteps: GROUPS + MAX_MISTAKES,

  start({ mode, day, rng }) {
    const set = mode === 'denni'
      ? DAILY_ORDER[(((dayNumber(day) - 1) % SADY.length) + SADY.length) % SADY.length]!
      : rng.int(0, SADY.length);
    const order = rng.shuffle(SADY[set]!.groups.flatMap(([, words]) => [...words]));
    const state: State = { set, order, solved: [], mistakes: 0, rows: [], tried: [], over: false };
    return { state, round: roundOf(state) };
  },

  current: (state) => (state.over ? null : roundOf(state)),

  answer(state, guess) {
    if (state.over) return { error: 'Hra už skončila.' };
    const words = (guess as { words?: unknown } | null)?.words;
    if (!Array.isArray(words) || words.length !== 4 || !words.every((w) => typeof w === 'string')) {
      return { error: 'Vyber čtyři slova.' };
    }
    const picked = words as string[];
    const open = new Set(roundOf(state).words);
    if (new Set(picked).size !== 4 || !picked.every((w) => open.has(w))) {
      return { error: 'Vyber čtyři různá slova z mřížky.' };
    }
    const key = [...picked].sort().join('|');
    if (state.tried.includes(key)) return { error: 'Tuhle čtveřici už jsi zkoušel(a).' };

    const groups = picked.map((w) => groupOf(state, w));
    const counts = new Map<number, number>();
    for (const g of groups) counts.set(g, (counts.get(g) ?? 0) + 1);
    const best = Math.max(...counts.values());
    const correct = best === 4;

    const next: State = {
      ...state,
      rows: [...state.rows, groups.map((g) => g + 1)],
      solved: correct ? [...state.solved, groups[0]!] : state.solved,
      mistakes: correct ? state.mistakes : state.mistakes + 1,
      tried: correct ? state.tried : [...state.tried, key],
    };
    next.over = next.solved.length === GROUPS || next.mistakes >= MAX_MISTAKES;
    const score = scoreOf(next);

    return {
      state: next,
      score,
      done: next.over,
      reveal: {
        correct,
        oneAway: !correct && best === 3,
        group: correct ? group(next, groups[0]!) : undefined,
        mistakes: next.mistakes,
      },
      round: next.over ? undefined : roundOf(next),
    };
  },

  summary: (state) => ({
    won: state.solved.length === GROUPS,
    mistakes: state.mistakes,
    rows: state.rows,
    solved: state.solved.map((g) => g + 1),
    // Nenalezené skupiny se na konci ukážou taky, v pořadí od nejlehčí.
    groups: SADY[state.set]!.groups.map((_, i) => ({ ...group(state, i), found: state.solved.includes(i) })),
  }),
};
