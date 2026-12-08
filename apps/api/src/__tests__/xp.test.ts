/**
 * XP v API: připisování, denní stropy a pokusy o farmení.
 *
 * Stejná sada běží nad pamětí i nad skutečným Postgresem (když je nastavená
 * `TEST_DATABASE_URL`) — kontrola, že obě úložiště se chovají stejně.
 */

import { describe, it, expect, beforeEach, afterAll } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { buildServer } from '../server.js';
import { createMemoryStore, type Store } from '../db/store.js';
import { createPostgresStore } from '../db/postgres.js';
import { createSessionToken, hashToken } from '../auth/session.js';
import { config } from '../config.js';

const MIN = 60_000;

interface Harness {
  app: ReturnType<typeof buildServer>;
  store: Store;
  clock: { now: number };
  cookie: string;
  /** Odehraje běh: start, uplyne `minutes`, odeslání. */
  play(opts: { game: string; mode?: string; minutes: number; score?: number; claimMinutes?: number }): Promise<{ status: number; body: Record<string, any> }>;
}

type StoreFactory = () => Promise<{ store: Store; setCreatedAt(runId: string, ms: number): Promise<void>; cleanup?: () => Promise<void> }>;

async function harness(factory: StoreFactory, nickname = 'Farmář'): Promise<Harness & { cleanup?: () => Promise<void> }> {
  const { store, setCreatedAt, cleanup } = await factory();
  const clock = { now: Date.now() };
  const app = buildServer(store, { now: () => clock.now });

  const login = await app.inject({ method: 'POST', url: '/api/auth/dev', payload: { nickname } });
  expect(login.statusCode).toBe(200);
  const cookie = String(login.headers['set-cookie']).split(';')[0]!;

  return {
    app, store, clock, cookie, cleanup,
    async play({ game, mode = 'klasik', minutes, score = 500, claimMinutes = minutes }) {
      const start = await app.inject({ method: 'POST', url: '/api/runs/start', headers: { cookie }, payload: { gameSlug: game, mode } });
      expect(start.statusCode, start.body).toBe(200);
      const { runId } = start.json() as { runId: string };
      await setCreatedAt(runId, clock.now);
      // Hráč hraje, takže se průběžně ozývá — jinak by ho po 20 minutách server vzdal.
      let left = minutes * MIN;
      while (left > 0) {
        const step = Math.min(left, 19 * MIN);
        clock.now += step;
        left -= step;
        // Poslední úsek ping nepotřebuje, odeslání samo ukončí partii. Pingů je málo kvůli omezovači.
        if (left > 0) await app.inject({ method: 'POST', url: '/api/runs/ping', headers: { cookie }, payload: { runId } });
      }
      const response = await app.inject({
        method: 'POST', url: '/api/runs/submit', headers: { cookie },
        payload: { runId, score, durationMs: claimMinutes * MIN },
      });
      return { status: response.statusCode, body: response.json() as Record<string, any> };
    },
  };
}

function suite(name: string, factory: StoreFactory): void {
  describe(`XP přes API — ${name}`, { timeout: 30_000 }, () => {
    let h: Awaited<ReturnType<typeof harness>>;

    beforeEach(async () => { h = await harness(factory); });
    afterAll(async () => { await h?.cleanup?.(); });

    const total = async (): Promise<number> => {
      const r = await h.app.inject({ method: 'GET', url: '/api/xp/me', headers: { cookie: h.cookie } });
      return (r.json() as { total: number }).total;
    };

    it('běh připíše XP za čas a bonus za první hru', async () => {
      const { body } = await h.play({ game: 'sudoku', minutes: 5 });
      expect(body.accepted).toBe(true);
      // 5 min × 10 XP × váha 1.2 = 60, plus 100 za první hru.
      expect(body.xp.awarded).toBe(160);
      expect(body.xp.bonuses.firstPlay).toBe(100);
      expect(body.xp.total).toBe(160);
      expect(await total()).toBe(160);
    });

    it('bonus za první hru je jen jednou', async () => {
      await h.play({ game: 'sudoku', minutes: 5 });
      const second = await h.play({ game: 'sudoku', minutes: 5 });
      expect(second.body.xp.awarded).toBe(60);
      expect(second.body.xp.bonuses.firstPlay).toBe(0);
    });

    it('20 minut bez aktivity = prohra bez skóre a bez XP', async () => {
      const start = await h.app.inject({ method: 'POST', url: '/api/runs/start', headers: { cookie: h.cookie }, payload: { gameSlug: 'sudoku', mode: 'klasik' } });
      const { runId } = start.json() as { runId: string };
      h.clock.now += 21 * MIN;
      const r = await h.app.inject({
        method: 'POST', url: '/api/runs/submit', headers: { cookie: h.cookie },
        payload: { runId, score: 900, durationMs: 21 * MIN },
      });
      expect(r.json().accepted).toBe(false);
      expect(r.json().xp).toBeUndefined();
      expect((await h.store.getRun(runId))?.status).toBe('rejected');
      expect(await total()).toBe(0);
    });

    it('znamení života drží partii naživu a neoživí už prohranou', async () => {
      const start = await h.app.inject({ method: 'POST', url: '/api/runs/start', headers: { cookie: h.cookie }, payload: { gameSlug: 'sudoku', mode: 'klasik' } });
      const { runId } = start.json() as { runId: string };
      const ping = () => h.app.inject({ method: 'POST', url: '/api/runs/ping', headers: { cookie: h.cookie }, payload: { runId } });
      h.clock.now += 15 * MIN;
      expect((await ping()).json().alive).toBe(true);
      h.clock.now += 15 * MIN;
      expect((await ping()).json().alive).toBe(true);
      h.clock.now += 25 * MIN;
      expect((await ping()).json().alive).toBe(false);
      expect((await h.store.getRun(runId))?.status).toBe('rejected');
    });

    it('hostovi stav XP neprozradí', async () => {
      const r = await h.app.inject({ method: 'GET', url: '/api/xp/me' });
      expect(r.json()).toEqual({ guest: true });
    });

    it('neznámá hra se nezaloží', async () => {
      const r = await h.app.inject({
        method: 'POST', url: '/api/runs/start', headers: { cookie: h.cookie },
        payload: { gameSlug: 'vymyslena-hra', mode: 'klasik' },
      });
      expect(r.statusCode).toBe(400);
    });

    it('příliš krátký běh nedá nic a bonus za první hru nespotřebuje', async () => {
      const tiny = await h.play({ game: 'sudoku', minutes: 0.1 });
      expect(tiny.body.xp.awarded).toBe(0);
      expect(tiny.body.xp.reason).toBe('kratky-beh');
      const real = await h.play({ game: 'sudoku', minutes: 5 });
      expect(real.body.xp.bonuses.firstPlay).toBe(100);
    });

    it('klient nemůže tvrdit víc času, než uplynulo', async () => {
      // Hodina podle klienta, ve skutečnosti dvě minuty.
      const { body } = await h.play({ game: 'sudoku', minutes: 2, claimMinutes: 60 });
      // (2 min + 3 s tolerance) × 12 XP/min = 24, plus první hra.
      expect(body.xp.awarded).toBe(124);
    });

    it('režim bez XP (editor) nic nedá', async () => {
      const { body } = await h.play({ game: 'pruchody', mode: 'editor', minutes: 5 });
      expect(body.xp.awarded).toBe(0);
      expect(body.xp.reason).toBe('rezim-bez-xp');
    });

    it('běh bez bodů ve hře, kde skóre znamená aktivitu, nic nedá', async () => {
      const { body } = await h.play({ game: 'mavnik', minutes: 3, score: 0 });
      expect(body.xp.awarded).toBe(0);
      expect(body.xp.reason).toBe('bez-bodu');
    });

    it('víc her naráz nevydělá víc: překrývající se čas se nepočítá dvakrát', async () => {
      const start = async (game: string) => {
        const r = await h.app.inject({ method: 'POST', url: '/api/runs/start', headers: { cookie: h.cookie }, payload: { gameSlug: game, mode: 'klasik' } });
        return (r.json() as { runId: string }).runId;
      };
      const a = await start('sudoku');
      const b = await start('zdvojka');
      const origin = h.clock.now;
      const set = (h.store as any).__setCreatedAt as (id: string, ms: number) => Promise<void>;
      await set(a, origin);
      await set(b, origin);
      h.clock.now += 10 * MIN;

      const submit = (runId: string) => h.app.inject({
        method: 'POST', url: '/api/runs/submit', headers: { cookie: h.cookie },
        payload: { runId, score: 500, durationMs: 10 * MIN },
      });
      const first = (await submit(a)).json() as any;
      const second = (await submit(b)).json() as any;
      expect(first.xp.awarded).toBe(120 + 100); // 10 min × 12 + první hra
      // Druhá karta: čas už je započítaný, zbývá jen jednorázový bonus.
      expect(second.xp.awarded).toBe(100);
    });

    it('žádný denní strop: každý další běh se počítá naplno', async () => {
      const first = await h.play({ game: 'sudoku', minutes: 40 });
      // 40 min × 10 XP × váha 1.2 = 480, plus 100 za první hru.
      expect(first.body.xp.awarded).toBe(580);
      const second = await h.play({ game: 'sudoku', minutes: 40 });
      expect(second.body.xp.awarded).toBe(480);
      const third = await h.play({ game: 'sudoku', minutes: 40 });
      expect(third.body.xp.awarded).toBe(480);
      expect(third.body.xp.reason).toBeUndefined();
      expect(await total()).toBe(580 + 480 + 480);
    });

    it('víc her za den se sčítá bez stropu', async () => {
      const games = ['sudoku', 'kostka', 'tocenka', 'mosty', 'paprsek', 'skladnik', 'ozvena', 'cara'];
      let sum = 0;
      for (const game of games) {
        const { body } = await h.play({ game, minutes: 25 });
        sum += body.xp.awarded;
      }
      // Dřívější denní strop byl 700; teď se vyplatí vše.
      expect(sum).toBeGreaterThan(1100);
      expect(await total()).toBe(sum);
    });

    it('denní výzva dá bonus jednou za den a hru', async () => {
      const first = await h.play({ game: 'mavnik', mode: 'denni', minutes: 2 });
      expect(first.body.xp.bonuses.dailyMode).toBe(50);
      const again = await h.play({ game: 'mavnik', mode: 'denni', minutes: 2 });
      expect(again.body.xp.bonuses.dailyMode).toBe(0);
    });

    it('označený běh XP nedostane', async () => {
      // 1 000 000 bodů za minutu u Zdvojky je mimo meze → ruční kontrola.
      const { body } = await h.play({ game: 'zdvojka', minutes: 1, score: 1_000_000 });
      expect(body.accepted).toBe(false);
      expect(body.xp).toBeUndefined();
      expect(await total()).toBe(0);
    });

    it('opuštěný běh jde nahradit novým, cizí běh ne', async () => {
      const start = await h.app.inject({ method: 'POST', url: '/api/runs/start', headers: { cookie: h.cookie }, payload: { gameSlug: 'had', mode: 'klasik' } });
      const { runId } = start.json() as { runId: string };

      const blocked = await h.app.inject({ method: 'POST', url: '/api/runs/start', headers: { cookie: h.cookie }, payload: { gameSlug: 'had', mode: 'klasik' } });
      expect(blocked.statusCode).toBe(409);

      const other = await h.app.inject({ method: 'POST', url: '/api/auth/dev', payload: { nickname: 'Cizinec' } });
      const otherCookie = String(other.headers['set-cookie']).split(';')[0]!;
      const stolen = await h.app.inject({ method: 'POST', url: '/api/runs/abandon', headers: { cookie: otherCookie }, payload: { runId } });
      expect((stolen.json() as any).abandoned).toBe(false);

      const mine = await h.app.inject({ method: 'POST', url: '/api/runs/abandon', headers: { cookie: h.cookie }, payload: { runId } });
      expect((mine.json() as any).abandoned).toBe(true);
      const again = await h.app.inject({ method: 'POST', url: '/api/runs/start', headers: { cookie: h.cookie }, payload: { gameSlug: 'had', mode: 'klasik' } });
      expect(again.statusCode).toBe(200);
    });

    it('stav hráče ukazuje level, postup i dnešní zisk', async () => {
      await h.play({ game: 'sudoku', minutes: 40 });
      const r = await h.app.inject({ method: 'GET', url: '/api/xp/me', headers: { cookie: h.cookie } });
      const me = r.json() as any;
      // 480 + 100 = 580 XP. Prahy: 100, 210, 331, 464 (level 4), další level stojí 146.
      expect(me.total).toBe(580);
      expect(me.level).toBe(4);
      expect(me.xpIntoLevel).toBe(580 - 464);
      expect(me.xpForNext).toBe(146);
      expect(me.today.awarded).toBe(580);
      expect(me.today.max).toBeUndefined();
      expect(me.maxed).toBeUndefined();
      expect(me.fraction).toBeGreaterThanOrEqual(0);
      expect(me.fraction).toBeLessThanOrEqual(1);
    });

    it('stejný výsledek nejde odeslat dvakrát', async () => {
      const start = await h.app.inject({ method: 'POST', url: '/api/runs/start', headers: { cookie: h.cookie }, payload: { gameSlug: 'sudoku', mode: 'klasik' } });
      const { runId } = start.json() as { runId: string };
      await (h.store as any).__setCreatedAt(runId, h.clock.now);
      h.clock.now += 5 * MIN;
      const payload = { runId, score: 500, durationMs: 5 * MIN };
      const first = await h.app.inject({ method: 'POST', url: '/api/runs/submit', headers: { cookie: h.cookie }, payload });
      expect(first.statusCode).toBe(200);
      const second = await h.app.inject({ method: 'POST', url: '/api/runs/submit', headers: { cookie: h.cookie }, payload });
      expect(second.statusCode).toBe(409);
      expect(await total()).toBe(160);
    });
  });
}

const memory: StoreFactory = async () => {
  const store = createMemoryStore();
  const setCreatedAt = async (id: string, ms: number): Promise<void> => {
    const run = await store.getRun(id);
    if (run) run.createdAt = ms;
  };
  (store as any).__setCreatedAt = setCreatedAt;
  return { store, setCreatedAt };
};

suite('paměť', memory);

// --- Skutečný Postgres (jen s TEST_DATABASE_URL) ---------------------------

const databaseUrl = process.env.TEST_DATABASE_URL;

if (databaseUrl) {
  const migrations = ['0001_games_schema.sql', '0002_xp.sql', '0003_run_activity.sql', '0004_web_xp_link.sql'].map((file) =>
    readFileSync(fileURLToPath(new URL(`../../migrations/${file}`, import.meta.url)), 'utf8'));

  // Minimální obdoba webové strany (public.xp_rules + public.award_xp), kterou
  // v holém Postgresu nemáme. Funkce je idempotentní podle (uživatel, zdroj, ref).
  const webStub = `
    create schema if not exists public;
    drop table if exists public.web_xp, public.xp_rules, public.users, public.level_thresholds cascade;
    create table public.xp_rules (source text primary key, amount int, max_amount int, daily_cap int,
      bonus_applies boolean not null default true, active boolean not null default true);
    create table public.users (id text primary key, xp int not null default 0, level int not null default 1);
    create table public.level_thresholds (level int primary key, required_xp int not null);
    insert into public.level_thresholds values (1, 0), (2, 100), (3, 300);
    create table public.web_xp (user_id text, source text, ref_key text, amount int, primary key (user_id, source, ref_key));
    create or replace function public.award_xp(p_user_id text, p_source text, p_ref_key text, p_amount integer default null)
    returns jsonb language plpgsql as $f$
    begin
      if p_user_id = 'u-spadne' then raise exception 'web nedostupny'; end if;
      if not exists (select 1 from public.xp_rules where source = p_source and active) then
        return jsonb_build_object('awarded', 0, 'reason', 'unknown_source');
      end if;
      insert into public.web_xp values (p_user_id, p_source, p_ref_key, p_amount) on conflict do nothing;
      if not found then return jsonb_build_object('awarded', 0, 'reason', 'duplicate'); end if;
      update public.users set xp = xp + p_amount,
        level = (select max(level) from public.level_thresholds where required_xp <= xp + p_amount)
        where id = p_user_id;
      return jsonb_build_object('awarded', p_amount);
    end $f$;`;
  const prepare = async (pool: { query: (sql: string) => Promise<unknown> }): Promise<void> => {
    await pool.query(webStub);
    await pool.query('drop schema if exists games cascade');
    for (const sql of migrations) await pool.query(sql);
  };

  const postgres: StoreFactory = async () => {
    const store = createPostgresStore({ connectionString: databaseUrl, schema: 'games', max: 4 });
    // Migrace počítají se Supabase rolemi; v holém Postgresu je vytvoříme.
    await store.pool.query(`do $$ begin
      if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon nologin; end if;
      if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated nologin; end if;
    end $$`);
    // Čisté schéma pro každý test.
    await prepare(store.pool);
    const setCreatedAt = async (id: string, ms: number): Promise<void> => {
      await store.pool.query('update games.score_runs set created_at = to_timestamp($2 / 1000.0) where id::text = $1', [id, ms]);
    };
    (store as any).__setCreatedAt = setCreatedAt;
    return { store, setCreatedAt, cleanup: () => store.close() };
  };

  suite('Postgres', postgres);

  describe('Postgres — souběh', () => {
    it('souběžná odeslání nezapočítají stejný čas víckrát', async () => {
      const store = createPostgresStore({ connectionString: databaseUrl, schema: 'games', max: 6 });
      await prepare(store.pool);
      const clock = { now: Date.now() };
      const app = buildServer(store, { now: () => clock.now });
      const login = await app.inject({ method: 'POST', url: '/api/auth/dev', payload: { nickname: 'Souběh' } });
      const cookie = String(login.headers['set-cookie']).split(';')[0]!;

      // Deset různých her rozehraných najednou, odeslaných naráz.
      const games = ['sudoku', 'kostka', 'tocenka', 'mosty', 'paprsek', 'skladnik', 'ozvena', 'cara', 'pruchody', 'naklon'];
      const ids: string[] = [];
      for (const game of games) {
        const r = await app.inject({ method: 'POST', url: '/api/runs/start', headers: { cookie }, payload: { gameSlug: game, mode: 'klasik' } });
        ids.push((r.json() as { runId: string }).runId);
      }
      for (const id of ids) {
        await store.pool.query('update games.score_runs set created_at = to_timestamp($2 / 1000.0) where id::text = $1', [id, clock.now]);
      }
      clock.now += 15 * MIN; // pod hranicí nečinnosti (20 min)
      const results = await Promise.all(ids.map((runId) => app.inject({
        method: 'POST', url: '/api/runs/submit', headers: { cookie },
        payload: { runId, score: 500, durationMs: 15 * MIN },
      })));
      const awarded = results.map((r) => (r.json() as any).xp?.awarded ?? 0);
      const sum = awarded.reduce((a: number, b: number) => a + b, 0);
      // Deset bonusů za první hru (10 × 100) a čas jen jednou: 15 min při váze ≤ 1,3.
      expect(sum).toBeGreaterThan(1000);
      expect(sum).toBeLessThanOrEqual(1000 + Math.ceil((15 * 60 + 3) / 60 * 10 * 1.3));
      const me = await app.inject({ method: 'GET', url: '/api/xp/me', headers: { cookie } });
      expect((me.json() as any).total).toBe(sum);
      await app.close();
    }, 30_000);
  });

  describe('Postgres — propojení s webem', () => {
    const scope = (runId: string) => ({ runId, gameSlug: 'sudoku', day: '2026-12-08', claimRefs: [] as string[] });
    const grant = (awarded: number) => () => ({ raw: awarded, awarded, details: {}, creditedUntil: Date.now(), claims: [] as string[] });
    const RUN_A = '00000000-0000-4000-8000-00000000000a';
    const RUN_B = '00000000-0000-4000-8000-00000000000b';
    const RUN_C = '00000000-0000-4000-8000-00000000000c';
    const RUN_D = '00000000-0000-4000-8000-00000000000d';
    const withUsers = async (store: ReturnType<typeof createPostgresStore>) => {
      await prepare(store.pool);
      await store.pool.query(`insert into public.users (id, xp, level) values ('u-web-1', 250, 2), ('u-max', 500, 3)`);
      for (const id of ['vevit:u-web-1', 'vevit:u-spadne', 'dev:abc']) {
        await store.upsertUser({ id, nickname: id.replace(/\W/g, ''), role: 'player' });
      }
      // xp_events odkazuje na score_runs; každý běh patří svému hráči.
      const owners: Array<[string, string]> = [[RUN_A, 'vevit:u-web-1'], [RUN_B, 'vevit:u-web-1']];
      for (const [id, userId] of owners) {
        await store.createRun({ id, userId, gameSlug: 'sudoku', mode: 'klasik', seed: 's', score: 1, durationMs: 60_000, status: 'validated' });
      }
    };

    it('XP hráče z vevit.cz se připíše i na web, bez duplicit', async () => {
      const store = createPostgresStore({ connectionString: databaseUrl, schema: 'games', max: 2 });
      await withUsers(store);
      const first = await store.awardXp('vevit:u-web-1', scope(RUN_A), grant(120));
      expect(first.totalAfter).toBe(120);
      // Stejný běh podruhé: hry ho znají a web se znovu nevolá ani nezdvojí.
      expect((await store.awardXp('vevit:u-web-1', scope(RUN_A), grant(120))).duplicate).toBe(true);
      await store.awardXp('vevit:u-web-1', scope(RUN_B), grant(30));
      const rows = (await store.pool.query('select user_id, source, ref_key, amount from public.web_xp order by amount desc')).rows;
      expect(rows).toEqual([
        { user_id: 'u-web-1', source: 'games.xp', ref_key: RUN_A, amount: 120 },
        { user_id: 'u-web-1', source: 'games.xp', ref_key: RUN_B, amount: 30 },
      ]);
      await store.close();
    });

    it('hráč bez účtu na vevit.cz (dev:) se na web nezapisuje', async () => {
      const store = createPostgresStore({ connectionString: databaseUrl, schema: 'games', max: 2 });
      await withUsers(store);
      await store.createRun({ id: RUN_C, userId: 'dev:abc', gameSlug: 'sudoku', mode: 'klasik', seed: 's', score: 1, durationMs: 60_000, status: 'validated' });
      await store.awardXp('dev:abc', scope(RUN_C), grant(50));
      expect((await store.pool.query('select count(*)::int as n from public.web_xp')).rows[0].n).toBe(0);
      await store.close();
    });

    it('když web selže, nezapíše se ani herní XP (jedna transakce)', async () => {
      const store = createPostgresStore({ connectionString: databaseUrl, schema: 'games', max: 2 });
      await withUsers(store);
      await store.createRun({ id: RUN_D, userId: 'vevit:u-spadne', gameSlug: 'sudoku', mode: 'klasik', seed: 's', score: 1, durationMs: 60_000, status: 'validated' });
      await expect(store.awardXp('vevit:u-spadne', scope(RUN_D), grant(50))).rejects.toThrow('web nedostupny');
      const events = (await store.pool.query('select count(*)::int as n from games.xp_events')).rows[0].n;
      expect(events).toBe(0);
      await store.close();
    });

    it('hráč z vevit.cz má level a postup podle webového účtu', async () => {
      const store = createPostgresStore({ connectionString: databaseUrl, schema: 'games', max: 2 });
      await withUsers(store);
      // Web: 250 XP, level 2 (od 100, další level od 300) — hry mají 0.
      const before = await store.xpSummary('vevit:u-web-1', '2026-12-08');
      expect(before.totalXp).toBe(0);
      expect(before.web).toEqual({ xp: 250, level: 2, floorXp: 100, nextXp: 300 });
      // 80 XP z hry: web 330, level 3 (nejvyšší v tabulce).
      const outcome = await store.awardXp('vevit:u-web-1', scope(RUN_A), grant(80));
      expect(outcome.web?.before).toMatchObject({ xp: 250, level: 2 });
      expect(outcome.web?.after).toEqual({ xp: 330, level: 3, floorXp: 300, nextXp: null });
      await store.close();
    });

    it('API: /api/xp/me ukazuje web a na nejvyšším levelu maxed', async () => {
      const store = createPostgresStore({ connectionString: databaseUrl, schema: 'games', max: 2 });
      await withUsers(store);
      await store.upsertUser({ id: 'vevit:u-max', nickname: 'Max', role: 'player' });
      const token = createSessionToken();
      await store.createSession(hashToken(token), 'vevit:u-max', Date.now() + 3_600_000);
      const app = buildServer(store, { now: () => Date.now() });
      const me = (await app.inject({ method: 'GET', url: '/api/xp/me', headers: { cookie: `${config.sessionCookie}=${token}` } })).json() as any;
      expect(me).toMatchObject({ total: 500, level: 3, maxed: true, fraction: 1 });
      await app.close(); // zavře i úložiště
    });
  });
}
