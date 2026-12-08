/**
 * XP: připsání za běh a čtení stavu (D-021).
 *
 * Klient XP nikdy neposílá. Server si čas změří sám (`createdAt` běhu),
 * výpočet běží pod zámkem hráče v úložišti a výsledek se vrací v odpovědi
 * na odeslání běhu.
 */

import type { FastifyInstance } from 'fastify';
import {
  DAILY_MODE_ID, computeRunXp, levelProgress,
  type RunXpResult,
} from '@vevit-games/rules/xp';
import type { RunRecord, Store, UserRecord, WebXp } from '../db/store.js';
import { userFromRequest } from '../auth/session.js';

/** Den v Praze jako `YYYY-MM-DD` — podle něj se počítají denní stropy. */
export function pragueDay(ms: number): string {
  return new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Prague' }).format(ms);
}

/** Co dostane klient po odeslání běhu. */
export interface XpAward {
  awarded: number;
  total: number;
  level: number;
  levelBefore: number;
  leveledUp: boolean;
  /** 0–1 v rámci aktuálního levelu. */
  fraction: number;
  xpIntoLevel: number;
  xpForNext: number;
  /** Nejvyšší level: není kam postupovat. */
  maxed?: boolean;
  bonuses: { firstPlay: number; dailyMode: number };
  /** Proč běh XP nedal (jen když `awarded` je 0 z důvodu pravidel). */
  reason?: string;
}

const levelFields = (total: number) => {
  const p = levelProgress(total);
  return { total: p.xp, level: p.level, fraction: p.fraction, xpIntoLevel: p.xpIntoLevel, xpForNext: p.xpForNext };
};

/** Level a postup podle účtu na vevit.cz (jeden sdílený účet). */
const webFields = (web: WebXp) => {
  const maxed = web.nextXp === null;
  const span = web.nextXp === null ? 0 : web.nextXp - web.floorXp;
  const into = Math.max(0, web.xp - web.floorXp);
  return {
    total: web.xp,
    level: web.level,
    fraction: maxed || span <= 0 ? 1 : Math.min(1, into / span),
    xpIntoLevel: into,
    xpForNext: span,
    ...(maxed ? { maxed: true } : {}),
  };
};

/**
 * Připíše XP za uzavřený a uznaný běh. Nevolat u zamítnutých nebo
 * označených běhů — ty XP nedostávají.
 */
export async function grantRunXp(
  store: Store,
  user: UserRecord,
  run: RunRecord,
  claimed: { score: number; durationMs: number },
  now: number,
): Promise<XpAward> {
  const day = pragueDay(now);
  const firstRef = `first-play:${run.gameSlug}`;
  const dailyRef = `daily-mode:${run.gameSlug}:${day}`;

  let result: RunXpResult | null = null;
  const outcome = await store.awardXp(
    user.id,
    { runId: run.id, gameSlug: run.gameSlug, day, claimRefs: [firstRef, dailyRef] },
    (state) => {
      const overlapMs = state.creditedUntil == null ? 0 : Math.max(0, state.creditedUntil - run.createdAt);
      result = computeRunXp(
        {
          gameSlug: run.gameSlug,
          mode: run.mode,
          score: claimed.score,
          claimedMs: claimed.durationMs,
          elapsedMs: now - run.createdAt,
          overlapMs,
        },
        {
          firstPlayDone: state.claimed.has(firstRef),
          dailyModeDone: state.claimed.has(dailyRef),
        },
      );
      if (!result.qualifies) return null;
      const claims: string[] = [];
      if (result.consumed.firstPlay) claims.push(firstRef);
      if (result.consumed.dailyMode) claims.push(dailyRef);
      return {
        raw: result.raw,
        awarded: result.awarded,
        details: { parts: result.parts, creditedMs: result.creditedMs, mode: run.mode },
        creditedUntil: now,
        claims,
      };
    },
  );

  // Hráč z vevit.cz: level z webového účtu, ostatní podle herní křivky.
  const before = outcome.web ? outcome.web.before.level : levelProgress(outcome.totalBefore).level;
  const after = outcome.web ? webFields(outcome.web.after) : levelFields(outcome.totalAfter);
  const r = result as RunXpResult | null;
  return {
    awarded: outcome.duplicate ? 0 : r?.awarded ?? 0,
    ...after,
    levelBefore: before,
    leveledUp: after.level > before,
    bonuses: { firstPlay: Math.floor(r?.parts.firstPlay ?? 0), dailyMode: Math.floor(r?.parts.dailyMode ?? 0) },
    ...(r && !r.qualifies && r.reason ? { reason: r.reason } : {}),
  };
}

export function registerXpRoutes(app: FastifyInstance, store: Store, now: () => number): void {
  /** Stav hráče pro profil: level, postup a dnešní zisk. */
  app.get('/api/xp/me', async (request, reply) => {
    const user = await userFromRequest(store, request.headers.cookie);
    // Host není chyba: 200, ať se v konzoli prohlížeče neobjevuje červená 401
    // při každém otevření profilu.
    if (!user) return reply.send({ guest: true });

    const summary = await store.xpSummary(user.id, pragueDay(now()));
    return reply.send({
      ...(summary.web ? webFields(summary.web) : levelFields(summary.totalXp)),
      today: { awarded: summary.todayAwarded },
      dailyModeId: DAILY_MODE_ID,
    });
  });
}
