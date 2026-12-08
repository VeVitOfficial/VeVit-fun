/**
 * Klient k API.
 *
 * Portál musí fungovat i offline: když API nedosáhneme, hra běží dál
 * a skóre zůstane jen v lokálních rekordech. Žádná hra se kvůli síti nezastaví.
 */

import type { ScoreApi, ScoreHandle, SubmitResult, SubmitResponse, GameStorage, XpAward } from '@vevit-games/engine';
import type { LeaderboardEntry, LeaderboardPeriod } from '@vevit-games/ui';

const BASE = '/api';
const TIMEOUT_MS = 6000;

async function request<T>(path: string, init?: RequestInit): Promise<T | null> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const response = await fetch(`${BASE}${path}`, {
      ...init,
      signal: controller.signal,
      credentials: 'same-origin',
      headers: {
        'content-type': 'application/json',
        ...init?.headers,
      },
    });
    if (!response.ok) return null;
    return (await response.json()) as T;
  } catch {
    // Offline, timeout nebo API mimo provoz — volající si poradí bez dat.
    return null;
  } finally {
    window.clearTimeout(timer);
  }
}

/** Náhodný seed pro nehodnocený nebo offline běh. */
function localSeed(slug: string, mode: string): string {
  const random = crypto.getRandomValues(new Uint32Array(2));
  return `local:${slug}:${mode}:${random[0]!.toString(36)}${random[1]!.toString(36)}`;
}

const PENDING_KEY = 'vv:pendingRun';

/**
 * Rozehraný hodnocený běh. Když hráč hru restartuje, zavře kartu nebo
 * odejde, běh by blokoval další start; při příštím startu ho proto
 * pošleme serveru jako opuštěný.
 */
async function abandonPending(): Promise<void> {
  let id: string | null = null;
  try { id = localStorage.getItem(PENDING_KEY); } catch { /* úložiště nemusí být k dispozici */ }
  if (!id) return;
  try { localStorage.removeItem(PENDING_KEY); } catch { /* nevadí */ }
  await request('/runs/abandon', { method: 'POST', body: JSON.stringify({ runId: id }) });
}

function rememberPending(runId: string | null): void {
  try {
    if (runId) localStorage.setItem(PENDING_KEY, runId);
    else localStorage.removeItem(PENDING_KEY);
  } catch { /* nevadí */ }
}

const PING_EVERY_MS = 60_000;
let lastInput = 0;
let pingTimer: ReturnType<typeof setInterval> | null = null;

/**
 * Znamení života pro server: co minutu, ale jen když hráč opravdu něco
 * udělal (klik, klávesa, dotek). Otevřená karta bez ovládání se nepočítá —
 * po 20 minutách bez pingu server partii uzavře jako prohranou.
 */
function startPinging(runId: string | null): void {
  stopPinging();
  if (!runId || typeof window === 'undefined') return;
  lastInput = Date.now();
  const mark = (): void => { lastInput = Date.now(); };
  const events = ['pointerdown', 'keydown', 'touchstart'] as const;
  for (const name of events) window.addEventListener(name, mark, { passive: true });
  let sentAt = Date.now();
  pingTimer = setInterval(() => {
    if (lastInput <= sentAt) return;
    sentAt = Date.now();
    void request('/runs/ping', { method: 'POST', body: JSON.stringify({ runId }) });
  }, PING_EVERY_MS);
  stopPingListeners = () => { for (const name of events) window.removeEventListener(name, mark); };
}

let stopPingListeners: (() => void) | null = null;

function stopPinging(): void {
  if (pingTimer) clearInterval(pingTimer);
  pingTimer = null;
  stopPingListeners?.();
  stopPingListeners = null;
}

export function createScoreApi(
  slug: string,
  storage: GameStorage,
  scoringByMode: Record<string, 'high' | 'low'>,
  /** Zavolá se s odpovědí serveru (např. s XP), i když hra `submit` sama nečeká. */
  onResponse?: (response: SubmitResponse) => void,
): ScoreApi {
  let handle: ScoreHandle | null = null;

  return {
    async start(mode) {
      await abandonPending();
      const result = await request<{ runId: string; seed: string }>(`/runs/start`, {
        method: 'POST',
        body: JSON.stringify({ gameSlug: slug, mode }),
      });
      handle = result
        ? { runId: result.runId, seed: result.seed }
        : { runId: null, seed: localSeed(slug, mode) };
      rememberPending(handle.runId);
      startPinging(handle.runId);
      return handle;
    },

    async submit(result: SubmitResult): Promise<SubmitResponse> {
      const scoring = scoringByMode[result.mode] ?? 'high';
      const personalBest = storage.recordBest(result.mode, result.score, scoring);

      // Bez run_id nemá server co ověřovat — běh zůstane jen lokální.
      if (!result.runId && !handle?.runId) {
        return { accepted: false, personalBest, reason: 'Běh není hodnocený.' };
      }

      const response = await request<SubmitResponse>(`/runs/submit`, {
        method: 'POST',
        body: JSON.stringify({
          runId: result.runId ?? handle?.runId,
          gameSlug: slug,
          mode: result.mode,
          score: result.score,
          durationMs: result.durationMs,
          stats: result.stats ?? {},
          // Replay jde v base64; JSON binární data neumí.
          replay: result.replay ? encodeBase64(result.replay) : undefined,
        }),
      });

      if (!response) {
        const offline = {
          accepted: false,
          personalBest,
          reason: 'Server je nedostupný. Rekord máme uložený u tebe.',
        };
        onResponse?.(offline);
        return offline;
      }
      rememberPending(null);
      stopPinging();
      const merged = { ...response, personalBest: response.personalBest || personalBest };
      onResponse?.(merged);
      return merged;
    },

    localBest: (mode) => storage.getBest(mode),
  };
}

function encodeBase64(bytes: Uint8Array): string {
  let binary = '';
  // Po částech, ať u dlouhého replaye nespadne `apply` na limit argumentů.
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

export type LeaderboardData = Record<LeaderboardPeriod, LeaderboardEntry[]>;

export const EMPTY_LEADERBOARD: LeaderboardData = { dnes: [], tyden: [], navzdy: [] };

export async function fetchLeaderboard(slug: string, mode: string): Promise<LeaderboardData> {
  const result = await request<LeaderboardData>(
    `/leaderboards/${encodeURIComponent(slug)}?mode=${encodeURIComponent(mode)}`,
  );
  return result ?? EMPTY_LEADERBOARD;
}

export interface OnlineCounts {
  [slug: string]: number;
}

export async function fetchOnlineCounts(): Promise<OnlineCounts> {
  return (await request<OnlineCounts>('/online')) ?? {};
}


/** Stav XP přihlášeného hráče; `null` pro hosta nebo když API neodpoví. */
export interface XpMe {
  total: number;
  level: number;
  fraction: number;
  xpIntoLevel: number;
  xpForNext: number;
  maxed?: boolean;
  today: { awarded: number };
}

export async function fetchXpMe(): Promise<XpMe | null> {
  const result = await request<XpMe | { guest: true }>('/xp/me');
  return result && !('guest' in result) ? result : null;
}

/** Vývojové přihlášení (API ho v produkci nenabízí). */
export async function devLogin(nickname: string): Promise<boolean> {
  return (await request<{ id: string }>('/auth/dev', {
    method: 'POST',
    body: JSON.stringify({ nickname }),
  })) != null;
}

export type { XpAward };
