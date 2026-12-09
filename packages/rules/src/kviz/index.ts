/**
 * Společná pravidla odhadovacích her (Víc nebo míň, Kolik jich je, Spojky,
 * Emojiflix a další z plánu her pro games).
 *
 * Bodování podle **poměru**, ne rozdílu: tip 50 místo 100 je stejně
 * špatný jako 200 místo 100. Jinak by se u čísel napříč řády nedalo
 * rozumně bodovat.
 */

export type Square = '🟩' | '🟨' | '🟧' | '⬛';

/**
 * Hry, které vyhodnocuje server kolo po kole (`/api/kviz/*`). Klient jim
 * nesmí poslat skóre přes `runs/submit` — body zná jen server.
 */
export const KVIZ_GAMES: ReadonlySet<string> = new Set(['vic-min', 'pocet', 'spojky', 'emojiflix']);

/** Pořadové číslo dne pro „#42" — stejné jako v portálu (den 1 = 1. 1. 2026). */
export function dayNumber(date: string): number {
  return Math.floor((Date.parse(`${date}T00:00:00Z`) - Date.UTC(2026, 0, 1)) / 86_400_000) + 1;
}

/** Kolikrát je tip vedle: 1 = přesně, 2 = dvakrát víc nebo míň. */
export function missRatio(guess: number, answer: number): number {
  if (!(guess > 0) || !(answer > 0)) return Number.POSITIVE_INFINITY;
  return guess >= answer ? guess / answer : answer / guess;
}

/**
 * 100 bodů do 10 % od správného čísla, 0 bodů při chybě dvakrát a víc,
 * mezi tím lineárně na logaritmické škále.
 */
export function ratioScore(guess: number, answer: number): number {
  const ratio = missRatio(guess, answer);
  if (ratio <= 1.1) return 100;
  if (ratio >= 2) return 0;
  const t = (Math.log(ratio) - Math.log(1.1)) / (Math.log(2) - Math.log(1.1));
  return Math.round(100 * (1 - t));
}

/** Barva čtverečku: 🟩 do 10 %, 🟨 do 25 %, 🟧 do 50 %, ⬛ hůř. */
export function ratioSquare(guess: number, answer: number): Square {
  const ratio = missRatio(guess, answer);
  if (ratio <= 1.1) return '🟩';
  if (ratio <= 1.25) return '🟨';
  if (ratio <= 1.5) return '🟧';
  return '⬛';
}

/** Adresa hry ve sdíleném textu. */
export const SHARE_HOST = 'vevit.fun';

/**
 * Sdílený řádek: `Název #12 · výsledek` + čtverečky + odkaz. Nikdy
 * neobsahuje odpověď — jen to, jak se hráči dařilo.
 */
export function shareText(parts: {
  title: string;
  day: number | null;
  result: string;
  squares?: string;
  slug: string;
}): string {
  const head = parts.day === null ? parts.title : `${parts.title} #${parts.day}`;
  const lines = [`${head} · ${parts.result}`];
  if (parts.squares) lines.push(parts.squares);
  lines.push(`${SHARE_HOST}/cs/${parts.slug}`);
  return lines.join('\n');
}

/**
 * Porovnání textu bez ohledu na velikost písmen, diakritiku, interpunkci
 * a mezery navíc. Používá Emojiflix i další hry s psanou odpovědí.
 */
export function foldText(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/&/g, ' a ')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}
