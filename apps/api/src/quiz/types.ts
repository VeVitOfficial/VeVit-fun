/**
 * Rozhraní odhadovací hry na serveru (D-024).
 *
 * Hra drží celý stav včetně odpovědí ve `state`. Ven pouští jen `round`
 * (zadání kola bez odpovědi) a `reveal` (vyhodnocení po tipu). Body počítá
 * vždy server, klient je jen ukazuje.
 */

import type { Rng } from '@vevit-games/engine/core';

export type QuizMode = 'denni' | 'volny';

export interface QuizStartInput {
  mode: QuizMode;
  /** Den v Praze `YYYY-MM-DD`. */
  day: string;
  /** U denní výzvy stejný pro všechny, u volného režimu náhodný. */
  rng: Rng;
  now: number;
}

export interface QuizStep<S> {
  state: S;
  /** Body celkem po tomhle tipu. */
  score: number;
  done: boolean;
  /** Co se má hráči ukázat po tipu (správná odpověď, barvy, body kola). */
  reveal: unknown;
  /** Další kolo; chybí, když je hotovo. */
  round?: unknown;
}

export interface QuizGame<S = unknown> {
  slug: string;
  /** Kolik nejvýš tipů hra přijme — pojistka proti nekonečné relaci. */
  maxSteps: number;
  start(input: QuizStartInput): { state: S; round: unknown };
  /** Kolo, které hráč právě hraje (obnovení po znovunačtení stránky). */
  current(state: S): unknown;
  /** Vyhodnotí tip. Chybný vstup vrací `{ error }` a stav se nemění. */
  answer(state: S, guess: unknown, now: number): QuizStep<S> | { error: string };
  /** Shrnutí na konci (správné odpovědi všech kol pro obrazovku výsledku). */
  summary?(state: S): unknown;
  /**
   * Médium aktuálního kola (obrázek), které server vyrábí sám. Smí si
   * zapsat, kdy ho hráč dostal (časový limit kola); vrací nový stav.
   */
  media?(state: S, now: number): { state: S; body: Buffer; type: string } | { error: string; status: number };
}
