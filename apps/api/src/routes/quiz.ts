/**
 * Odhadovací hry vyhodnocované serverem kolo po kole (D-024).
 *
 * Klient dostane zadání kola bez odpovědi, pošle tip a server vrátí
 * vyhodnocení. Správná odpověď tak ke klientovi dorazí až po tipu a body
 * počítá jen server. Žebříček bere jen první denní pokus přihlášeného
 * hráče; XP se platí za čas hraní stejně jako u ostatních her.
 */

import { createHmac, randomUUID } from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import { createRng } from '@vevit-games/engine/core';
import { dayNumber } from '@vevit-games/rules/kviz';
import type { QuizSession, Store, UserRecord } from '../db/store.js';
import { userFromRequest } from '../auth/session.js';
import { config } from '../config.js';
import { grantRunXp, pragueDay, type XpAward } from './xp.js';
import type { QuizGame, QuizMode } from '../quiz/types.js';
import { QUIZ_GAMES } from '../quiz/registry.js';

const MODES: ReadonlySet<string> = new Set(['denni', 'volny']);

/**
 * Seed denní výzvy. Je tajný (HMAC tajemstvím serveru): kdo by ho znal,
 * mohl by si dopředu spočítat pořadí položek. Pro všechny hráče je ale
 * stejný, takže mají všichni stejné zadání.
 */
export function dailyQuizSeed(slug: string, day: string): string {
  return createHmac('sha256', `kviz:${config.sessionSecret}`).update(`${slug}:${day}`).digest('base64url');
}

interface StartBody { mode?: string }
interface AnswerBody { sessionId?: string; guess?: unknown }

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export function registerQuizRoutes(
  app: FastifyInstance,
  store: Store,
  now: () => number = Date.now,
  games: ReadonlyMap<string, QuizGame> = QUIZ_GAMES,
): void {
  const gameOf = (slug: string): QuizGame | undefined => games.get(slug);

  /** Relace patří tomu, kdo ji založil. Hostova relace jde jen přes své tajné id. */
  const loadSession = async (
    slug: string, id: unknown, cookie: string | undefined,
  ): Promise<{ session: QuizSession; user: UserRecord | null } | null> => {
    if (typeof id !== 'string' || !UUID.test(id)) return null;
    const session = await store.getQuizSession(id);
    if (!session || session.gameSlug !== slug) return null;
    if (!session.userId) return { session, user: null };
    const user = await userFromRequest(store, cookie);
    return user?.id === session.userId ? { session, user } : null;
  };

  app.post<{ Params: { slug: string }; Body: StartBody }>('/api/kviz/:slug/start', async (request, reply) => {
    const game = gameOf(request.params.slug);
    if (!game) return reply.code(404).send({ error: 'Takovou hru neznáme.' });
    const mode = request.body?.mode ?? 'denni';
    if (!MODES.has(mode)) return reply.code(400).send({ error: 'Neznámý režim.' });

    const at = now();
    const day = pragueDay(at);
    const user = await userFromRequest(store, request.headers.cookie);
    const seed = mode === 'denni' ? dailyQuizSeed(game.slug, day) : randomUUID();
    const { state, round } = game.start({ mode: mode as QuizMode, day, rng: createRng(seed), now: at });

    // Běh pro XP. Když ho založit nejde (rozehraný starý), hraje se bez XP.
    let runId: string | null = null;
    if (user) {
      const id = randomUUID();
      try {
        await store.createRun({
          id, userId: user.id, gameSlug: game.slug, mode, seed: `kviz:${game.slug}:${mode}:${id}`,
          score: 0, durationMs: 0, status: 'pending',
        });
        runId = id;
      } catch (error) {
        request.log.warn({ err: error, game: game.slug }, 'kvíz bez běhu pro XP');
      }
    }

    const session: QuizSession = {
      id: randomUUID(), userId: user?.id ?? null, gameSlug: game.slug, mode, day,
      ranked: Boolean(user) && mode === 'denni',
      step: 0, score: 0, done: false, state, runId, createdAt: at,
    };
    if (!(await store.createQuizSession(session))) {
      session.ranked = false;
      await store.createQuizSession(session);
    }

    return reply.send({
      sessionId: session.id,
      mode,
      day: mode === 'denni' ? dayNumber(day) : null,
      ranked: session.ranked,
      loggedIn: Boolean(user),
      score: 0,
      round,
    });
  });

  app.post<{ Params: { slug: string }; Body: AnswerBody }>('/api/kviz/:slug/answer', async (request, reply) => {
    const game = gameOf(request.params.slug);
    if (!game) return reply.code(404).send({ error: 'Takovou hru neznáme.' });
    const loaded = await loadSession(game.slug, request.body?.sessionId, request.headers.cookie);
    if (!loaded) return reply.code(404).send({ error: 'Hra vypršela. Začni znovu.' });
    const { session, user } = loaded;
    if (session.done) return reply.code(409).send({ error: 'Hra už skončila.' });
    if (session.step >= game.maxSteps) return reply.code(409).send({ error: 'Hra už skončila.' });

    const at = now();
    const result = game.answer(session.state, request.body?.guess, at);
    if ('error' in result) return reply.code(400).send({ error: result.error });

    const expectedStep = session.step;
    const next: QuizSession = {
      ...session, state: result.state, score: result.score, done: result.done, step: session.step + 1,
    };
    // Dva tipy na stejné kolo naráz: projde jen jeden.
    if (!(await store.saveQuizSession(next, expectedStep))) {
      return reply.code(409).send({ error: 'Tohle kolo už je vyhodnocené.' });
    }

    let rank: number | undefined;
    let xp: XpAward | undefined;
    if (next.done && user) ({ rank, xp } = await finish(next, user, at));

    return reply.send({
      reveal: result.reveal,
      score: next.score,
      done: next.done,
      round: result.round ?? null,
      ...(next.done && game.summary ? { summary: game.summary(next.state) } : {}),
      ...(rank !== undefined ? { rank } : {}),
      ...(xp ? { xp } : {}),
    });
  });

  /**
   * Obrázek aktuálního kola (Kolik jich je). Server si zapíše, kdy ho
   * vydal, a tip po limitu už body nedostane.
   */
  app.get<{ Params: { slug: string; id: string } }>('/api/kviz/:slug/media/:id', async (request, reply) => {
    const game = gameOf(request.params.slug);
    if (!game?.media) return reply.code(404).send({ error: 'Takovou hru neznáme.' });
    const session = (await loadSession(game.slug, request.params.id, request.headers.cookie))?.session;
    if (!session || session.done) return reply.code(404).send({ error: 'Hra vypršela.' });
    const media = game.media(session.state, now());
    if ('error' in media) return reply.code(media.status).send({ error: media.error });
    // Stejný krok: zápis neprojde, jen když mezitím přišel tip.
    if (!(await store.saveQuizSession({ ...session, state: media.state }, session.step))) {
      return reply.code(409).send({ error: 'Kolo se mezitím změnilo.' });
    }
    return reply
      .header('content-type', media.type)
      .header('cache-control', 'no-store')
      .send(media.body);
  });

  /** Rozehraná hra po znovunačtení stránky. */
  app.get<{ Params: { slug: string; id: string } }>('/api/kviz/:slug/session/:id', async (request, reply) => {
    const game = gameOf(request.params.slug);
    if (!game) return reply.code(404).send({ error: 'Takovou hru neznáme.' });
    const session = (await loadSession(game.slug, request.params.id, request.headers.cookie))?.session;
    if (!session || session.day !== pragueDay(now())) return reply.code(404).send({ error: 'Hra vypršela.' });
    return reply.send({
      sessionId: session.id,
      mode: session.mode,
      day: session.mode === 'denni' ? dayNumber(session.day) : null,
      ranked: session.ranked,
      score: session.score,
      done: session.done,
      round: session.done ? null : game.current(session.state),
      ...(session.done && game.summary ? { summary: game.summary(session.state) } : {}),
    });
  });

  /** Konec hry: žebříček (jen hodnocený pokus) a XP za čas hraní. */
  async function finish(
    session: QuizSession, user: UserRecord, at: number,
  ): Promise<{ rank?: number; xp?: XpAward }> {
    const out: { rank?: number; xp?: XpAward } = {};
    // Hodnocený pokus dohraný až po půlnoci by se zapsal do žebříčku dalšího
    // dne se včerejším zadáním; počítá se jen v den, pro který byl.
    if (session.ranked && session.day === pragueDay(at)) {
      await store.recordLeaderboardEntry(session.gameSlug, session.mode, user.id, user.nickname, session.score, 'high');
      const board = await store.leaderboard(session.gameSlug, session.mode, 'dnes', 100);
      out.rank = board.find((row) => row.userId === user.id)?.rank;
    }
    try {
      const run = session.runId ? await store.getRun(session.runId) : null;
      if (run && run.userId === user.id && run.status === 'pending') {
        const durationMs = Math.max(0, at - run.createdAt);
        await store.finishRun(run.id, { score: session.score, durationMs, status: 'validated' });
        out.xp = await grantRunXp(store, user, run, { score: session.score, durationMs }, at);
      }
    } catch (error) {
      // XP je vedlejší: chyba v něm nesmí hráči vzít výsledek.
      app.log.error({ err: error, session: session.id }, 'kvíz: XP se nepodařilo připsat');
    }
    return out;
  }
}
