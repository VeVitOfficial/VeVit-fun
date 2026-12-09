/**
 * Úložiště nad Postgresem (D-009).
 *
 * Stejné rozhraní jako `MemoryStore`, takže API se mezi nimi přepíná jedinou
 * proměnnou prostředí (`DATABASE_URL`). Všechny dotazy jsou parametrizované;
 * jméno schématu jde z konfigurace a před použitím se ověří, protože
 * identifikátor se parametrem předat nedá.
 */

import pg from 'pg';
import { GAME_XP } from '@vevit-games/rules/xp';
import {
  QUIZ_TTL_MS, RUN_IDLE_MS,
  type LeaderboardRow, type Period, type QuizSession, type RunRecord, type Store, type UserRecord,
  type WebXp, type XpGrant, type XpOutcome, type XpScope, type XpState, type XpSummary,
} from './store.js';

const SCHEMA_PATTERN = /^[a-z_][a-z0-9_]*$/;

/** Klíč období pro tabulku `leaderboards` (den v Praze, ISO týden, `all`). */
function periodKey(period: Period, now = new Date()): { period: 'day' | 'week' | 'all'; key: string } {
  const day = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Prague' }).format(now);
  if (period === 'dnes') return { period: 'day', key: day };
  if (period === 'navzdy') return { period: 'all', key: 'all' };
  // ISO týden z pražského data.
  const [y, m, d] = day.split('-').map(Number) as [number, number, number];
  const date = new Date(Date.UTC(y, m - 1, d));
  const weekday = date.getUTCDay() || 7;
  date.setUTCDate(date.getUTCDate() + 4 - weekday);
  const yearStart = Date.UTC(date.getUTCFullYear(), 0, 1);
  const week = Math.ceil(((date.getTime() - yearStart) / 86_400_000 + 1) / 7);
  return { period: 'week', key: `${date.getUTCFullYear()}-W${String(week).padStart(2, '0')}` };
}

export function createPostgresStore(options: { connectionString: string; schema?: string; max?: number }): Store & {
  close(): Promise<void>;
  pool: pg.Pool;
} {
  const schema = options.schema ?? 'games';
  if (!SCHEMA_PATTERN.test(schema)) throw new Error(`Neplatné jméno schématu: ${schema}`);
  const S = `"${schema}"`;
  /** Hráči přihlášení přes vevit.cz mají id `vevit:<id na webu>`. */
  const WEB_USER_PREFIX = 'vevit:';
  /** Zdroj v `public.xp_rules` na vevit.cz (viz migrace 0004). */
  const WEB_XP_SOURCE = 'games.xp';

  /** XP a level účtu na vevit.cz; `null`, když hráč není z webu nebo tam už není. */
  async function readWeb(db: { query: pg.Pool['query'] }, userId: string): Promise<WebXp | null> {
    if (!userId.startsWith(WEB_USER_PREFIX)) return null;
    const row = (await db.query(
      `select u.xp, u.level,
              (select required_xp from public.level_thresholds where level = u.level) as floor_xp,
              (select required_xp from public.level_thresholds where level = u.level + 1) as next_xp
         from public.users u where u.id = $1`,
      [userId.slice(WEB_USER_PREFIX.length)],
    )).rows[0];
    if (!row) return null;
    return {
      xp: Number(row.xp ?? 0),
      level: Number(row.level ?? 1),
      floorXp: Number(row.floor_xp ?? 0),
      nextXp: row.next_xp == null ? null : Number(row.next_xp),
    };
  }

  const pool = new pg.Pool({ connectionString: options.connectionString, max: options.max ?? 10 });

  /** Transakce s automatickým vrácením při chybě. */
  async function tx<T>(fn: (client: pg.PoolClient) => Promise<T>): Promise<T> {
    const client = await pool.connect();
    try {
      await client.query('begin');
      const result = await fn(client);
      await client.query('commit');
      return result;
    } catch (error) {
      await client.query('rollback').catch(() => {});
      throw error;
    } finally {
      client.release();
    }
  }

  const toRun = (row: Record<string, unknown>): RunRecord => ({
    id: row.id as string,
    userId: (row.user_id as string | null) ?? null,
    gameSlug: row.game_slug as string,
    mode: row.mode as string,
    seed: row.seed as string,
    score: Number(row.score),
    durationMs: Number(row.duration_ms),
    status: row.status as RunRecord['status'],
    rejectReason: (row.reject_reason as string | null) ?? undefined,
    createdAt: new Date(row.created_at as string | Date).getTime(),
    lastSeenAt: row.last_seen_at ? new Date(row.last_seen_at as string | Date).getTime() : undefined,
  });

  return {
    pool,
    close: () => pool.end(),

    async getUserBySession(tokenHash) {
      const { rows } = await pool.query(
        `select u.id, u.nickname, u.role
           from ${S}.sessions s join ${S}.users u on u.id = s.user_id
          where s.token_hash = $1 and s.expires_at > now()`,
        [tokenHash],
      );
      const row = rows[0];
      if (!row) return null;
      // Zápis jen občas — jinak by každý požadavek znamenal update.
      void pool.query(
        `update ${S}.sessions set last_seen = now()
          where token_hash = $1 and last_seen < now() - interval '10 minutes'`,
        [tokenHash],
      ).catch(() => {});
      return { id: row.id, nickname: row.nickname, role: row.role } satisfies UserRecord;
    },

    async upsertUser(user) {
      await pool.query(
        `insert into ${S}.users (id, nickname, role) values ($1, $2, $3)
         on conflict (id) do update set nickname = excluded.nickname`,
        [user.id, user.nickname, user.role],
      );
    },

    async createSession(tokenHash, userId, expiresAt) {
      await pool.query(
        `insert into ${S}.sessions (token_hash, user_id, expires_at) values ($1, $2, to_timestamp($3 / 1000.0))`,
        [tokenHash, userId, expiresAt],
      );
    },

    async createRun(run) {
      await tx(async (client) => {
        // Opuštěné běhy po vypršení uzavřít, jinak by unikátní index držel
        // hráče venku z hodnocených běhů navždy.
        await client.query(
          `update ${S}.score_runs set status = 'rejected', reject_reason = 'Prohra: nečinnost.'
            where user_id = $1 and game_slug = $2 and mode = $3 and status = 'pending'
              and coalesce(last_seen_at, created_at) < now() - ($4 || ' milliseconds')::interval`,
          [run.userId, run.gameSlug, run.mode, String(RUN_IDLE_MS)],
        );
        const category = (GAME_XP[run.gameSlug] ? 'hra' : 'neznama');
        await client.query(
          `insert into ${S}.games (slug, category) values ($1, $2) on conflict (slug) do nothing`,
          [run.gameSlug, category],
        );
        await client.query(
          `insert into ${S}.score_runs (id, user_id, game_slug, mode, score, duration_ms, seed, status)
           values ($1, $2, $3, $4, $5, $6, $7, $8)`,
          [run.id, run.userId, run.gameSlug, run.mode, run.score, run.durationMs, run.seed, run.status],
        );
      });
    },

    async getRun(id) {
      const { rows } = await pool.query(`select * from ${S}.score_runs where id::text = $1`, [id]);
      return rows[0] ? toRun(rows[0]) : null;
    },

    async finishRun(id, patch) {
      await pool.query(
        `update ${S}.score_runs
            set score = $2, duration_ms = $3, status = $4, reject_reason = $5
          where id::text = $1`,
        [id, Math.round(patch.score), Math.round(patch.durationMs), patch.status, patch.rejectReason ?? null],
      );
    },

    async countPendingRuns(userId, gameSlug, mode) {
      const { rows } = await pool.query(
        `select count(*)::int as n from ${S}.score_runs
          where user_id = $1 and game_slug = $2 and mode = $3 and status = 'pending'
            and coalesce(last_seen_at, created_at) >= now() - ($4 || ' milliseconds')::interval`,
        [userId, gameSlug, mode, String(RUN_IDLE_MS)],
      );
      return rows[0]?.n ?? 0;
    },

    async touchRun(id, userId, at) {
      const { rowCount } = await pool.query(
        `update ${S}.score_runs set last_seen_at = greatest(coalesce(last_seen_at, to_timestamp(0)), to_timestamp($3 / 1000.0))
          where id::text = $1 and user_id = $2 and status = 'pending'`,
        [id, userId, at],
      );
      return (rowCount ?? 0) > 0;
    },

    async abandonRun(id, userId) {
      const { rowCount } = await pool.query(
        `update ${S}.score_runs set status = 'rejected', reject_reason = 'Opuštěný běh.'
          where id::text = $1 and user_id = $2 and status = 'pending'`,
        [id, userId],
      );
      return (rowCount ?? 0) > 0;
    },

    async leaderboard(gameSlug, mode, period, limit) {
      const p = periodKey(period);
      // Řadí se sestupně, stejně jako v MemoryStore. Hry, kde je lepší menší
      // číslo (čas, tahy), tím mají žebříček obrácený — rozhraní `Store`
      // zatím směr řazení nezná, to je samostatná oprava mimo XP.
      const { rows } = await pool.query(
        `select user_id, nickname, score from ${S}.leaderboards
          where game_slug = $1 and mode = $2 and period = $3 and period_key = $4
          order by score desc limit $5`,
        [gameSlug, mode, p.period, p.key, limit],
      );
      return rows.map((row, index): LeaderboardRow => ({
        rank: index + 1, nickname: row.nickname, score: Number(row.score), userId: row.user_id,
      }));
    },

    async recordLeaderboardEntry(gameSlug, mode, userId, nickname, score, scoring) {
      const better = scoring === 'low' ? 'least' : 'greatest';
      for (const period of ['dnes', 'tyden', 'navzdy'] as const) {
        const p = periodKey(period);
        await pool.query(
          `insert into ${S}.leaderboards (game_slug, mode, period, period_key, user_id, nickname, score)
           values ($1, $2, $3, $4, $5, $6, $7)
           on conflict (game_slug, mode, period, period_key, user_id)
           do update set score = ${better}(${S}.leaderboards.score, excluded.score),
                         nickname = excluded.nickname, updated_at = now()`,
          [gameSlug, mode, p.period, p.key, userId, nickname, Math.round(score)],
        );
      }
    },

    async dailyAnswer(gameSlug, date) {
      const { rows } = await pool.query(
        `select answer from ${S}.daily_answers where game_slug = $1 and challenge_date = $2`,
        [gameSlug, date],
      );
      return rows[0]?.answer ?? null;
    },

    async setDailyAnswer(gameSlug, date, answer) {
      await pool.query(
        `insert into ${S}.daily_answers (challenge_date, game_slug, answer) values ($1, $2, $3)
         on conflict (challenge_date, game_slug) do update set answer = excluded.answer`,
        [date, gameSlug, answer],
      );
    },

    async awardXp(userId, scope: XpScope, decide: (state: XpState) => XpGrant | null): Promise<XpOutcome> {
      return tx(async (client) => {
        // Řádek zůstatku existuje vždy a drží zámek celého výpočtu.
        await client.query(
          `insert into ${S}.user_xp (user_id) values ($1) on conflict (user_id) do nothing`, [userId],
        );
        const account = (await client.query(
          `select total_xp, (extract(epoch from credited_until) * 1000) as credited_ms
             from ${S}.user_xp where user_id = $1 for update`,
          [userId],
        )).rows[0]!;
        const totalBefore = Number(account.total_xp);
        const webBefore = await readWeb(client, userId);
        /** Web stav hráče z vevit.cz (před = po, když se nic nepřipsalo). */
        const unchanged = (): Pick<XpOutcome, 'web'> => (webBefore ? { web: { before: webBefore, after: webBefore } } : {});

        const done = await client.query(`select 1 from ${S}.xp_events where run_id::text = $1`, [scope.runId]);
        if ((done.rowCount ?? 0) > 0) return { duplicate: true, totalBefore, totalAfter: totalBefore, ...unchanged() };

        const claimed = (await client.query(
          `select ref from ${S}.xp_claims where user_id = $1 and ref = any($2::text[])`,
          [userId, scope.claimRefs],
        )).rows.map((row) => row.ref as string);

        const grant = decide({
          totalXp: totalBefore,
          creditedUntil: account.credited_ms == null ? null : Number(account.credited_ms),
          claimed: new Set(claimed),
        });
        if (!grant) return { duplicate: false, totalBefore, totalAfter: totalBefore, ...unchanged() };

        await client.query(
          `insert into ${S}.xp_events (user_id, run_id, game_slug, day, raw, amount, details)
           values ($1, $2, $3, $4, $5, $6, $7)`,
          [userId, scope.runId, scope.gameSlug, scope.day, grant.raw, grant.awarded, JSON.stringify(grant.details)],
        );
        await client.query(
          `insert into ${S}.xp_daily (user_id, day, game_slug, raw, awarded)
           values ($1, $2, $3, $4, $5)
           on conflict (user_id, day, game_slug) do update
             set raw = ${S}.xp_daily.raw + excluded.raw,
                 awarded = ${S}.xp_daily.awarded + excluded.awarded`,
          [userId, scope.day, scope.gameSlug, grant.raw, grant.awarded],
        );
        for (const ref of grant.claims) {
          await client.query(
            `insert into ${S}.xp_claims (user_id, ref) values ($1, $2) on conflict do nothing`, [userId, ref],
          );
        }
        // Hráči z vevit.cz dostanou stejné XP i na webu (users.xp, žebříček, rank).
        // Je to ve stejné transakci: buď se zapíše obojí, nebo nic. Funkce je
        // idempotentní podle (uživatel, zdroj, run_id), takže opakování nic nezdvojí.
        if (grant.awarded > 0 && userId.startsWith(WEB_USER_PREFIX)) {
          const web = (await client.query(
            `select public.award_xp($1, $2, $3, $4) as result`,
            [userId.slice(WEB_USER_PREFIX.length), WEB_XP_SOURCE, scope.runId, grant.awarded],
          )).rows[0]?.result as { awarded?: number; reason?: string } | undefined;
          // `unknown_user` = hráč už na webu neexistuje, `duplicate` = už zapsáno.
          // Cokoli jiného znamená chybu v pravidlech a má být vidět v logu.
          if (web && !web.awarded && web.reason && web.reason !== 'unknown_user' && web.reason !== 'duplicate') {
            console.warn(`[xp] web award_xp nic nepřipsal: ${web.reason}`);
          }
        }
        const totalAfter = totalBefore + grant.awarded;
        await client.query(
          `update ${S}.user_xp
              set total_xp = $2,
                  credited_until = to_timestamp(greatest($3::double precision, coalesce(extract(epoch from credited_until) * 1000, 0)) / 1000.0),
                  updated_at = now()
            where user_id = $1`,
          [userId, totalAfter, grant.creditedUntil],
        );
        const webAfter = webBefore ? await readWeb(client, userId) : null;
        return {
          duplicate: false, totalBefore, totalAfter,
          ...(webBefore && webAfter ? { web: { before: webBefore, after: webAfter } } : {}),
        };
      });
    },

    async xpSummary(userId, day): Promise<XpSummary> {
      const total = await pool.query(`select total_xp from ${S}.user_xp where user_id = $1`, [userId]);
      const today = await pool.query(
        `select coalesce(sum(awarded), 0)::int as awarded
           from ${S}.xp_daily where user_id = $1 and day = $2`,
        [userId, day],
      );
      const web = await readWeb(pool, userId);
      return {
        totalXp: Number(total.rows[0]?.total_xp ?? 0),
        todayAwarded: today.rows[0]?.awarded ?? 0,
        ...(web ? { web } : {}),
      };
    },

    async createQuizSession(session) {
      // Úklid starých kvízů; levný díky indexu na created_at.
      void pool.query(
        `delete from ${S}.quiz_sessions where created_at < now() - ($1 || ' milliseconds')::interval`,
        [String(QUIZ_TTL_MS)],
      ).catch(() => {});
      const { rowCount } = await pool.query(
        `insert into ${S}.quiz_sessions
           (id, user_id, game_slug, mode, day, ranked, step, score, done, state, run_id, created_at)
         values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, to_timestamp($12 / 1000.0))
         on conflict do nothing`,
        [
          session.id, session.userId, session.gameSlug, session.mode, session.day, session.ranked,
          session.step, session.score, session.done, JSON.stringify(session.state), session.runId,
          session.createdAt,
        ],
      );
      return (rowCount ?? 0) > 0;
    },

    async getQuizSession(id) {
      const { rows } = await pool.query(
        `select *, day::text as day_text from ${S}.quiz_sessions
          where id::text = $1 and created_at >= now() - ($2 || ' milliseconds')::interval`,
        [id, String(QUIZ_TTL_MS)],
      );
      const row = rows[0];
      if (!row) return null;
      return {
        id: row.id,
        userId: row.user_id ?? null,
        gameSlug: row.game_slug,
        mode: row.mode,
        day: row.day_text,
        ranked: row.ranked,
        step: row.step,
        score: row.score,
        done: row.done,
        state: row.state,
        runId: row.run_id ?? null,
        createdAt: new Date(row.created_at).getTime(),
      } satisfies QuizSession;
    },

    async saveQuizSession(session, expectedStep) {
      const { rowCount } = await pool.query(
        `update ${S}.quiz_sessions
            set step = $3, score = $4, done = $5, state = $6, updated_at = now()
          where id::text = $1 and step = $2`,
        [session.id, expectedStep, session.step, session.score, session.done, JSON.stringify(session.state)],
      );
      return (rowCount ?? 0) > 0;
    },
  };
}

