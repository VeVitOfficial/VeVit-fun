/**
 * Klient odhadovacích her (D-024): mluví s `/api/kviz/<hra>` a nabízí pár
 * kreslicích pomůcek, které sdílí Víc nebo míň, Kolik jich je, Spojky
 * i Emojiflix.
 *
 * Odpovědi v klientu nejsou: server pošle zadání kola, hra pošle tip
 * a server vrátí vyhodnocení. Body ukazujeme ty, které spočítal server.
 */

import type { SubmitResponse, XpAward } from '@vevit-games/engine';

export type KvizMode = 'denni' | 'volny';

export interface KvizStart<R> {
  sessionId: string;
  mode: KvizMode;
  /** Číslo denní výzvy („#42"); ve volném režimu `null`. */
  day: number | null;
  /** Počítá se do žebříčku (první denní pokus přihlášeného hráče). */
  ranked: boolean;
  loggedIn: boolean;
  score: number;
  round: R;
}

export interface KvizAnswer<R, V> {
  reveal: V;
  score: number;
  done: boolean;
  round: R | null;
  summary?: unknown;
  rank?: number;
  xp?: XpAward;
}

export type Result<T> = { ok: true; data: T } | { ok: false; error: string };

async function call<T>(url: string, init?: RequestInit): Promise<Result<T>> {
  try {
    const response = await fetch(url, {
      credentials: 'same-origin',
      headers: { 'content-type': 'application/json' },
      ...init,
    });
    const body = (await response.json().catch(() => null)) as (T & { error?: string }) | null;
    if (!response.ok || !body) {
      return { ok: false, error: body?.error ?? 'Server neodpovídá. Zkus to za chvíli.' };
    }
    return { ok: true, data: body };
  } catch {
    return { ok: false, error: 'Jsi offline nebo server neodpovídá.' };
  }
}

export function createKvizClient<R, V>(slug: string) {
  return {
    start: (mode: KvizMode) =>
      call<KvizStart<R>>(`/api/kviz/${slug}/start`, { method: 'POST', body: JSON.stringify({ mode }) }),
    answer: (sessionId: string, guess: unknown) =>
      call<KvizAnswer<R, V>>(`/api/kviz/${slug}/answer`, {
        method: 'POST', body: JSON.stringify({ sessionId, guess }),
      }),
  };
}

/** Režim z portálu; neznámý se bere jako volný (bez žebříčku). */
export const kvizMode = (mode: string): KvizMode => (mode === 'denni' ? 'denni' : 'volny');

/** Proč se výsledek nepočítá do žebříčku — krátká věta pro hráče, nebo `null`. */
export function rankedNote(start: Pick<KvizStart<unknown>, 'mode' | 'ranked' | 'loggedIn'>): string | null {
  if (start.mode !== 'denni' || start.ranked) return null;
  return start.loggedIn
    ? 'Dnešní pokus už máš. Tahle hra se do žebříčku nepočítá.'
    : 'Hraješ bez přihlášení, do žebříčku se nezapíšeš.';
}

/** Odpověď posledního tipu převedená na tvar, který zná obrazovka výsledku. */
export function toSubmission(start: KvizStart<unknown>, last: KvizAnswer<unknown, unknown>): SubmitResponse {
  return {
    accepted: start.ranked,
    personalBest: false,
    ...(last.rank !== undefined ? { rank: last.rank } : {}),
    ...(last.xp ? { xp: last.xp } : {}),
    ...(start.ranked ? {} : { reason: rankedNote(start) ?? 'Volný režim se do žebříčku nepočítá.' }),
  };
}

// --- Kreslení ---------------------------------------------------------------

/** Rozdělí text do řádků, které se vejdou do šířky. */
export function wrapLines(c: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let line = '';
  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (line && c.measureText(test).width > maxWidth) {
      lines.push(line);
      line = word;
    } else {
      line = test;
    }
  }
  if (line) lines.push(line);
  return lines;
}

/** Největší velikost písma (px), při které se text vejde na `maxLines` řádků. */
export function fitFont(
  c: CanvasRenderingContext2D, text: string, maxWidth: number, maxLines: number,
  sizes: readonly number[], family = '700 {s}px system-ui, sans-serif',
): { font: string; lines: string[]; size: number } {
  for (const size of sizes) {
    const font = family.replace('{s}', String(size));
    c.font = font;
    const lines = wrapLines(c, text, maxWidth);
    if (lines.length <= maxLines && lines.every((l) => c.measureText(l).width <= maxWidth)) {
      return { font, lines, size };
    }
  }
  const size = sizes[sizes.length - 1]!;
  const font = family.replace('{s}', String(size));
  c.font = font;
  return { font, lines: wrapLines(c, text, maxWidth).slice(0, maxLines), size };
}

/** Číslo s mezerami po tisících (12 345). */
export const formatNumber = (n: number): string => Math.round(n).toLocaleString('cs-CZ');

export interface Rect { x: number; y: number; w: number; h: number }

export const hit = (r: Rect, x: number, y: number): boolean =>
  x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;

/** „1 bod", „3 body", „5 bodů". */
export function formatPoints(n: number): string {
  const word = n === 1 ? 'bod' : n >= 2 && n <= 4 ? 'body' : 'bodů';
  return `${n} ${word}`;
}
