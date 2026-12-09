/**
 * Emojiflix — film, seriál nebo kniha ve 3–5 emoji.
 *
 * Na každou hádanku je 5 pokusů. Po každém špatném tipu přibude nápověda
 * (rok, žánr, země a tvůrce, první písmeno). Trefa na první pokus = 5 bodů,
 * každý další pokus o bod míň.
 *
 * Denní výzva je jedna hádanka, stejná pro všechny. Volná hra je pět
 * náhodných za sebou.
 */

import { createRng } from '@vevit-games/engine/core';
import { dayNumber, foldText } from '@vevit-games/rules/kviz';
import { HADANKY, NAVNADY, type Hadanka } from '../data/emojiflix.js';
import type { QuizGame } from '../types.js';

export const MAX_ATTEMPTS = 5;
const FREE_ROUNDS = 5;
const MAX_GUESS_LENGTH = 120;

interface State {
  /** Indexy hádanek v pořadí kol. */
  puzzles: number[];
  pos: number;
  /** Špatné tipy aktuálního kola (jak je hráč napsal). */
  wrong: string[];
  /** Body jednotlivých kol. */
  points: number[];
  /** Pokusy jednotlivých kol (pro sdílení). */
  attempts: number[];
  over: boolean;
}

const DAILY_ORDER = createRng('emojiflix:poradi').shuffle(HADANKY.map((_, i) => i));

/** Nabídka názvů: všechny hádanky i návnady, abecedně. Pro všechny stejná. */
const TITLES: readonly string[] = [...new Set([...HADANKY.map((p) => p.nazev), ...NAVNADY])]
  .sort((a, b) => a.localeCompare(b, 'cs'));

const firstLetter = (title: string): string => {
  const ch = [...title.trim()].find((c) => /\p{L}|\p{N}/u.test(c)) ?? '?';
  return ch.toLocaleUpperCase('cs');
};

/** Nápovědy, které hráč smí vidět po `wrongCount` špatných tipech. */
function hintsFor(p: Hadanka, wrongCount: number) {
  const all = [
    { label: 'Rok', value: String(p.rok) },
    { label: 'Žánr', value: p.zanr },
    { label: p.druh === 'kniha' ? 'Autor' : 'Tvůrce', value: `${p.tvurce} (${p.zeme})` },
    { label: 'Začíná na', value: firstLetter(p.nazev) },
  ];
  return all.slice(0, wrongCount);
}

const isMatch = (p: Hadanka, guess: string): boolean => {
  const g = foldText(guess);
  return g.length > 0 && [p.nazev, ...p.jinak].some((name) => foldText(name) === g);
};

const answerOf = (p: Hadanka) => ({ title: p.nazev, year: p.rok, creator: p.tvurce, kind: p.druh });

function roundOf(state: State) {
  const p = HADANKY[state.puzzles[state.pos]!]!;
  return {
    index: state.pos,
    total: state.puzzles.length,
    emoji: p.emoji,
    kind: p.druh,
    attempt: state.wrong.length + 1,
    maxAttempts: MAX_ATTEMPTS,
    wrong: state.wrong,
    hints: hintsFor(p, state.wrong.length),
    titles: TITLES,
  };
}

const total = (state: State) => state.points.reduce((a, b) => a + b, 0);

export const emojiflix: QuizGame<State> = {
  slug: 'emojiflix',
  maxSteps: FREE_ROUNDS * MAX_ATTEMPTS,

  start({ mode, day, rng }) {
    const puzzles = mode === 'denni'
      ? [DAILY_ORDER[(((dayNumber(day) - 1) % HADANKY.length) + HADANKY.length) % HADANKY.length]!]
      : rng.shuffle(HADANKY.map((_, i) => i)).slice(0, FREE_ROUNDS);
    const state: State = { puzzles, pos: 0, wrong: [], points: [], attempts: [], over: false };
    return { state, round: roundOf(state) };
  },

  current: (state) => (state.over ? null : roundOf(state)),

  answer(state, guess) {
    if (state.over) return { error: 'Hra už skončila.' };
    if (typeof guess !== 'string' || !foldText(guess) || guess.length > MAX_GUESS_LENGTH) {
      return { error: 'Napiš název filmu, seriálu nebo knihy.' };
    }
    const tip = guess.trim();
    if (state.wrong.some((w) => foldText(w) === foldText(tip))) {
      return { error: 'Tohle už jsi zkoušel(a).' };
    }

    const p = HADANKY[state.puzzles[state.pos]!]!;
    const correct = isMatch(p, tip);
    const wrong = correct ? state.wrong : [...state.wrong, tip];
    const attempt = state.wrong.length + 1;
    const roundOver = correct || wrong.length >= MAX_ATTEMPTS;

    if (!roundOver) {
      const next: State = { ...state, wrong };
      return {
        state: next,
        score: total(next),
        done: false,
        reveal: { correct: false, roundOver: false, attempt },
        round: roundOf(next),
      };
    }

    const points = correct ? MAX_ATTEMPTS + 1 - attempt : 0;
    const next: State = {
      ...state,
      pos: state.pos + 1,
      wrong: [],
      points: [...state.points, points],
      attempts: [...state.attempts, correct ? attempt : 0],
    };
    next.over = next.pos >= state.puzzles.length;
    return {
      state: next,
      score: total(next),
      done: next.over,
      reveal: { correct, roundOver: true, attempt, points, answer: answerOf(p) },
      round: next.over ? undefined : roundOf(next),
    };
  },

  summary: (state) => ({
    /** 0 = neuhodnuto, jinak číslo pokusu, kterým hráč trefil. */
    attempts: state.attempts,
    max: state.puzzles.length * MAX_ATTEMPTS,
    results: state.puzzles.map((i, k) => ({ ...answerOf(HADANKY[i]!), emoji: HADANKY[i]!.emoji, points: state.points[k] ?? 0 })),
  }),
};
