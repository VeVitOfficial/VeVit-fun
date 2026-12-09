/**
 * Kolik jich je — obrázek s 10 až 500 tvary se ukáže na 5 sekund, hráč
 * odhadne počet. Pět kol, každé až 100 bodů podle poměru tipu a správného
 * počtu.
 *
 * Obrázek kreslí server jako PNG ze seedu kola. Kdyby se kreslil v
 * prohlížeči, počet by šel vyčíst z kódu. Obrázek jde stáhnout jen krátce
 * po prvním zobrazení a tip musí přijít do minuty, jinak kolo nemá body.
 */

import { createRng, type Rng } from '@vevit-games/engine/core';
import { ratioScore, ratioSquare, type Square } from '@vevit-games/rules/kviz';
import { createRaster, encodePng, fillCircle, fillPolygon, type Raster, type Rgb } from '../png.js';
import type { QuizGame } from '../types.js';

export const ROUNDS = 5;
export const IMAGE_SIZE = 480;
/** Jak dlouho po prvním stažení jde obrázek stáhnout znovu (výpadek sítě). */
const REFETCH_MS = 5_000;
/**
 * Do kdy musí přijít tip; pozdější tip kolo nezíská. 5 s obrázek + čas na
 * napsání čísla. Krátký limit brání ručnímu počítání ze screenshotu;
 * skript, který spočítá pixely, nezastaví nic (obrázek klient vidět musí).
 */
export const ANSWER_DEADLINE_MS = 20_000;

/** Rozsahy počtu po kolech: od snadného ke spoustě. */
const RANGES: readonly (readonly [number, number])[] = [[10, 40], [30, 90], [60, 180], [120, 320], [200, 500]];

const SHAPES = ['kolecko', 'ctverec', 'trojuhelnik', 'hvezda'] as const;
type Shape = (typeof SHAPES)[number];

const NOUN: Record<Shape, string> = {
  kolecko: 'koleček',
  ctverec: 'čtverečků',
  trojuhelnik: 'trojúhelníčků',
  hvezda: 'hvězdiček',
};

const PALETTES: readonly { bg: Rgb; colors: readonly Rgb[] }[] = [
  { bg: [17, 19, 24], colors: [[16, 185, 129], [52, 211, 153]] },
  { bg: [24, 20, 37], colors: [[251, 191, 36], [249, 115, 22], [244, 63, 94]] },
  { bg: [12, 26, 38], colors: [[96, 165, 250], [34, 211, 238]] },
  { bg: [32, 24, 20], colors: [[244, 114, 182], [167, 139, 250], [129, 140, 248]] },
  { bg: [238, 236, 228], colors: [[39, 42, 48], [194, 65, 12]] },
  { bg: [20, 33, 24], colors: [[163, 230, 53], [251, 191, 36]] },
];

export interface PocetRound {
  seed: string;
  count: number;
  shape: Shape;
  palette: number;
  clustered: boolean;
  overlap: boolean;
}

interface Result { guess: number; answer: number; points: number; square: Square }

interface State {
  rounds: PocetRound[];
  pos: number;
  score: number;
  /** Kdy server poprvé vydal obrázek aktuálního kola. */
  shownAt: number | null;
  results: Result[];
}

/** Počet rozložený logaritmicky: malá i velká čísla mají stejnou šanci. */
function logInt(rng: Rng, min: number, max: number): number {
  return Math.round(Math.exp(rng.range(Math.log(min), Math.log(max + 1)))) || min;
}

export function makeRounds(rng: Rng): PocetRound[] {
  return RANGES.map(([min, max], i) => ({
    seed: `${rng.u32()}:${i}`,
    count: Math.min(max, logInt(rng, min, max)),
    shape: rng.pick(SHAPES),
    palette: rng.int(0, PALETTES.length),
    clustered: rng.chance(0.4),
    // Překrývání až od třetího kola, ať začátek není schovávaná.
    overlap: i >= 2 && rng.chance(0.35),
  }));
}

function shapePolygon(shape: Shape, cx: number, cy: number, r: number, angle: number): [number, number][] {
  const points: [number, number][] = [];
  const add = (a: number, radius: number) => points.push([cx + Math.cos(a) * radius, cy + Math.sin(a) * radius]);
  if (shape === 'ctverec') for (let k = 0; k < 4; k++) add(angle + (k * Math.PI) / 2, r * 1.15);
  if (shape === 'trojuhelnik') for (let k = 0; k < 3; k++) add(angle + (k * 2 * Math.PI) / 3, r * 1.3);
  if (shape === 'hvezda') for (let k = 0; k < 10; k++) add(angle + (k * Math.PI) / 5, k % 2 ? r * 0.55 : r * 1.35);
  return points;
}

/** Nakreslí kolo. Stejný seed dá vždy stejný obrázek. */
export function drawRound(round: PocetRound): Raster {
  const rng = createRng(round.seed);
  const palette = PALETTES[round.palette]!;
  const raster = createRaster(IMAGE_SIZE, IMAGE_SIZE, palette.bg);
  const fill = round.overlap ? 0.5 : 0.3;
  const radius = Math.max(5, Math.min(30, Math.sqrt((IMAGE_SIZE * IMAGE_SIZE * fill) / round.count / Math.PI)));
  const margin = radius * 1.4 + 4;
  const span = IMAGE_SIZE - 2 * margin;

  const centers = round.clustered
    ? Array.from({ length: rng.int(3, 7) }, () => [margin + rng.next() * span, margin + rng.next() * span] as const)
    : [];
  const candidate = (): [number, number] => {
    if (!centers.length) return [margin + rng.next() * span, margin + rng.next() * span];
    const [cx, cy] = rng.pick(centers);
    // Box–Mullerovo rozdělení kolem středu shluku.
    const u = Math.max(1e-6, rng.next());
    const v = rng.next();
    const d = Math.sqrt(-2 * Math.log(u)) * IMAGE_SIZE * 0.11;
    const x = cx + d * Math.cos(2 * Math.PI * v);
    const y = cy + d * Math.sin(2 * Math.PI * v);
    return [Math.min(IMAGE_SIZE - margin, Math.max(margin, x)), Math.min(IMAGE_SIZE - margin, Math.max(margin, y))];
  };

  const placed: [number, number][] = [];
  const minDist = radius * 2.3;
  for (let n = 0; n < round.count; n++) {
    let spot = candidate();
    if (!round.overlap) {
      for (let attempt = 0; attempt < 80; attempt++) {
        if (placed.every(([px, py]) => Math.hypot(px - spot[0], py - spot[1]) >= minDist)) break;
        spot = candidate();
      }
    }
    placed.push(spot);
  }

  for (const [x, y] of placed) {
    const color = rng.pick(palette.colors);
    const r = radius * rng.range(0.85, 1.1);
    if (round.shape === 'kolecko') fillCircle(raster, x, y, r, color);
    else fillPolygon(raster, shapePolygon(round.shape, x, y, r, rng.range(0, Math.PI * 2)), color);
  }
  return raster;
}

const roundOf = (state: State) => {
  const round = state.rounds[state.pos]!;
  return {
    index: state.pos,
    total: state.rounds.length,
    question: `Kolik je na obrázku ${NOUN[round.shape]}?`,
    seconds: 5,
  };
};

export const pocet: QuizGame<State> = {
  slug: 'pocet',
  maxSteps: ROUNDS,

  start({ rng }) {
    const state: State = { rounds: makeRounds(rng), pos: 0, score: 0, shownAt: null, results: [] };
    return { state, round: roundOf(state) };
  },

  current: (state) => (state.pos >= state.rounds.length ? null : roundOf(state)),

  media(state, now) {
    if (state.pos >= state.rounds.length) return { error: 'Hra už skončila.', status: 409 };
    if (state.shownAt !== null && now - state.shownAt > REFETCH_MS) {
      return { error: 'Obrázek tohohle kola už jsi viděl.', status: 410 };
    }
    const body = encodePng(drawRound(state.rounds[state.pos]!));
    return { state: { ...state, shownAt: state.shownAt ?? now }, body, type: 'image/png' };
  },

  answer(state, guess, now) {
    if (state.pos >= state.rounds.length) return { error: 'Hra už skončila.' };
    if (state.shownAt === null) return { error: 'Nejdřív se podívej na obrázek.' };
    if (typeof guess !== 'number' || !Number.isInteger(guess) || guess < 1 || guess > 9999) {
      return { error: 'Napiš číslo od 1 do 9 999.' };
    }
    const answer = state.rounds[state.pos]!.count;
    const late = now - state.shownAt > ANSWER_DEADLINE_MS;
    const points = late ? 0 : ratioScore(guess, answer);
    const result: Result = { guess, answer, points, square: late ? '⬛' : ratioSquare(guess, answer) };
    const next: State = {
      ...state,
      pos: state.pos + 1,
      score: state.score + points,
      shownAt: null,
      results: [...state.results, result],
    };
    const done = next.pos >= next.rounds.length;
    return {
      state: next,
      score: next.score,
      done,
      reveal: { ...result, late },
      round: done ? undefined : roundOf(next),
    };
  },

  summary: (state) => ({ results: state.results, max: state.rounds.length * 100 }),
};
