/** Odhadovací hry, které vyhodnocuje server (D-024). */

import type { QuizGame } from './types.js';
import { vicMin } from './games/vic-min.js';
import { pocet } from './games/pocet.js';
import { spojky } from './games/spojky.js';
import { emojiflix } from './games/emojiflix.js';

export const QUIZ_GAMES: ReadonlyMap<string, QuizGame> = new Map<string, QuizGame>([
  [vicMin.slug, vicMin as QuizGame],
  [pocet.slug, pocet as QuizGame],
  [spojky.slug, spojky as QuizGame],
  [emojiflix.slug, emojiflix as QuizGame],
]);
