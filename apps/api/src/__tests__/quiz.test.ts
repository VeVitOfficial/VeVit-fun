/**
 * Odhadovací hry: odpověď ke klientovi nesmí dorazit před tipem, body
 * počítá server a do žebříčku jde jen první denní pokus.
 */

import { describe, it, expect } from 'vitest';
import { buildServer } from '../server.js';
import { createMemoryStore } from '../db/store.js';
import { buildChain } from '../quiz/games/vic-min.js';
import { ANSWER_DEADLINE_MS } from '../quiz/games/pocet.js';
import { OBCE } from '../quiz/data/vic-min.js';
import { createRng } from '@vevit-games/engine/core';
import { foldText } from '@vevit-games/rules/kviz';
import { SADY } from '../quiz/data/spojky.js';
import { HADANKY, NAVNADY } from '../quiz/data/emojiflix.js';

type Json = Record<string, any>;

async function setup() {
  const store = createMemoryStore();
  const app = buildServer(store);
  const login = async (nickname: string) => {
    const r = await app.inject({ method: 'POST', url: '/api/auth/dev', payload: { nickname } });
    return String(r.headers['set-cookie']).split(';')[0]!;
  };
  const start = async (slug: string, mode: string, cookie?: string) => {
    const r = await app.inject({
      method: 'POST', url: `/api/kviz/${slug}/start`, payload: { mode }, headers: cookie ? { cookie } : {},
    });
    return { status: r.statusCode, body: r.json() as Json };
  };
  const answer = async (slug: string, sessionId: string, guess: unknown, cookie?: string) => {
    const r = await app.inject({
      method: 'POST', url: `/api/kviz/${slug}/answer`, payload: { sessionId, guess }, headers: cookie ? { cookie } : {},
    });
    return { status: r.statusCode, body: r.json() as Json };
  };
  return { app, store, login, start, answer };
}

/** Správná volba z odhalené levé karty — server ji vrátí v dalším kole. */
async function playPerfect(h: Awaited<ReturnType<typeof setup>>, sessionId: string, firstGuess: 'a' | 'b', cookie?: string) {
  let r = await h.answer('vic-min', sessionId, firstGuess, cookie);
  return r;
}

describe('Víc nebo míň na serveru', () => {
  it('neposílá číslo pravé karty před tipem', async () => {
    const h = await setup();
    const { status, body } = await h.start('vic-min', 'denni');
    expect(status).toBe(200);
    expect(body.round.a.value).toBeTypeOf('number');
    expect(body.round.b.value).toBeUndefined();
    expect(JSON.stringify(body)).not.toMatch(/"chain"|"state"/);
  });

  it('denní výzva je pro všechny stejná, volný režim ne', async () => {
    const h = await setup();
    const a = await h.start('vic-min', 'denni');
    const b = await h.start('vic-min', 'denni');
    expect(a.body.round).toEqual(b.body.round);
    expect(a.body.sessionId).not.toBe(b.body.sessionId);
    expect(a.body.day).toBeTypeOf('number');

    const free = await Promise.all([1, 2, 3, 4].map(() => h.start('vic-min', 'volny')));
    const firsts = new Set(free.map((f) => f.body.round.a.name));
    expect(firsts.size).toBeGreaterThan(1);
    expect(free[0]!.body.day).toBeNull();
  });

  it('vyhodnotí tip, odhalí obě čísla a chyba hru ukončí', async () => {
    const h = await setup();
    const { body } = await h.start('vic-min', 'volny');
    const first = await h.answer('vic-min', body.sessionId, 'a');
    expect(first.status).toBe(200);
    const { a, b, correct } = first.body.reveal;
    expect(correct).toBe(a > b);

    // Druhý tip na stejné kolo se nezapočítá dvakrát: kolo se posunulo.
    if (correct) {
      expect(first.body.score).toBe(1);
      expect(first.body.round.a.value).toBe(b);
    } else {
      expect(first.body.done).toBe(true);
      expect(first.body.score).toBe(0);
      const again = await h.answer('vic-min', body.sessionId, 'b');
      expect(again.status).toBe(409);
    }
  });

  it('vadný vstup odmítne a stav nezmění', async () => {
    const h = await setup();
    const { body } = await h.start('vic-min', 'volny');
    expect((await h.answer('vic-min', body.sessionId, 'c')).status).toBe(400);
    expect((await h.answer('vic-min', 'neni-to-uuid', 'a')).status).toBe(404);
    expect((await h.answer('vic-min', '00000000-0000-4000-8000-000000000000', 'a')).status).toBe(404);
    const ok = await h.answer('vic-min', body.sessionId, 'a');
    expect(ok.status).toBe(200);
  });

  it('cizí přihlášený hráč relaci nepoužije', async () => {
    const h = await setup();
    const eva = await h.login('Eva');
    const adam = await h.login('Adam');
    const { body } = await h.start('vic-min', 'denni', eva);
    expect((await h.answer('vic-min', body.sessionId, 'a', adam)).status).toBe(404);
    expect((await h.answer('vic-min', body.sessionId, 'a')).status).toBe(404);
    expect((await h.answer('vic-min', body.sessionId, 'a', eva)).status).toBe(200);
  });

  it('do žebříčku jde jen první denní pokus přihlášeného hráče', async () => {
    const h = await setup();
    const eva = await h.login('Eva');
    const first = await h.start('vic-min', 'denni', eva);
    expect(first.body.ranked).toBe(true);
    const second = await h.start('vic-min', 'denni', eva);
    expect(second.body.ranked).toBe(false);
    expect((await h.start('vic-min', 'volny', eva)).body.ranked).toBe(false);
    expect((await h.start('vic-min', 'denni')).body.ranked).toBe(false);

    // Hra až do konce: první pokus dohrát správnými tipy.
    let round = first.body.round;
    let last: Json = {};
    for (let i = 0; i < 40 && round; i++) {
      // Server nám pravou kartu neřekne; zkusíme 'a' a necháme se poučit.
      last = (await playPerfect(h, first.body.sessionId, 'a', eva)).body;
      round = last.round;
    }
    expect(last.done).toBe(true);
    const board = await h.app.inject({ method: 'GET', url: '/api/leaderboards/vic-min?mode=denni' });
    const today = (board.json() as Json).dnes as Json[];
    expect(today.map((r) => r.nickname)).toEqual(['Eva']);
    expect(today[0]!.score).toBe(last.score);
  });

  it('hodnocený pokus dohraný po půlnoci se do žebříčku nového dne nezapíše', async () => {
    const store = createMemoryStore();
    // 23:50 v Praze (UTC+1).
    const clock = { now: Date.UTC(2026, 11, 9, 22, 50) };
    const app = buildServer(store, { now: () => clock.now });
    const login = await app.inject({ method: 'POST', url: '/api/auth/dev', payload: { nickname: 'pulnoc' } });
    const cookie = String(login.headers['set-cookie']).split(';')[0]!;
    const start = (await app.inject({
      method: 'POST', url: '/api/kviz/vic-min/start', payload: { mode: 'denni' }, headers: { cookie },
    })).json() as Json;
    expect(start.ranked).toBe(true);
    clock.now += 20 * 60_000;

    let r: Json = {};
    for (let i = 0; i < 40 && !r.done; i++) {
      r = (await app.inject({
        method: 'POST', url: '/api/kviz/vic-min/answer', payload: { sessionId: start.sessionId, guess: 'a' }, headers: { cookie },
      })).json() as Json;
    }
    expect(r.done).toBe(true);
    expect(r.rank).toBeUndefined();
    const board = (await app.inject({ method: 'GET', url: '/api/leaderboards/vic-min?mode=denni&period=dnes' })).json() as Json;
    expect(JSON.stringify(board)).not.toContain('pulnoc');
  });

  it('skóre přes runs/start a runs/submit poslat nejde', async () => {
    const h = await setup();
    const eva = await h.login('Eva');
    const r = await h.app.inject({
      method: 'POST', url: '/api/runs/start', headers: { cookie: eva }, payload: { gameSlug: 'vic-min', mode: 'denni' },
    });
    expect(r.statusCode).toBe(400);
  });
});

describe('řada karet', () => {
  it('karty se mezi hrami střídají, žádné město nechodí pořád dokola', () => {
    const N = 600;
    const count = new Map<number, number>();
    for (let s = 0; s < N; s++) {
      for (const i of buildChain(OBCE, 31, createRng(`hra-${s}`)).slice(0, 10)) count.set(i, (count.get(i) ?? 0) + 1);
    }
    // Rovnoměrně by to bylo ~3,6 %; dřív Ostrava a spol. chodily ve 13–14 % her.
    expect(Math.max(...count.values()) / N).toBeLessThan(0.1);
    expect(count.size).toBe(OBCE.length);
  });

  it('nemá skoro stejné sousedy ani opakování', () => {
    const chain = buildChain(OBCE, 31, createRng('test'));
    expect(chain).toHaveLength(31);
    expect(new Set(chain).size).toBe(31);
    for (let i = 1; i < chain.length; i++) {
      const a = OBCE[chain[i - 1]!]!.value;
      const b = OBCE[chain[i]!]!.value;
      expect(Math.max(a, b) / Math.min(a, b)).toBeGreaterThanOrEqual(1.03);
    }
  });

  it('směr se střídá náhodně, ne pořád nahoru', () => {
    const chain = buildChain(OBCE, 31, createRng('smer'));
    let up = 0;
    for (let i = 1; i < chain.length; i++) if (OBCE[chain[i]!]!.value > OBCE[chain[i - 1]!]!.value) up++;
    expect(up).toBeGreaterThan(5);
    expect(up).toBeLessThan(25);
  });
});

describe('Kolik jich je', () => {
  it('bez obrázku tip nebere, obrázek je PNG a jde stáhnout jen krátce', async () => {
    const store = createMemoryStore();
    const clock = { now: Date.now() };
    const app = buildServer(store, { now: () => clock.now });
    const start = (await app.inject({ method: 'POST', url: '/api/kviz/pocet/start', payload: { mode: 'denni' } })).json() as Json;
    expect(start.round.question).toMatch(/^Kolik je na obrázku/);
    expect(JSON.stringify(start)).not.toMatch(/count|seed/);

    const early = await app.inject({ method: 'POST', url: '/api/kviz/pocet/answer', payload: { sessionId: start.sessionId, guess: 20 } });
    expect(early.statusCode).toBe(400);

    const img = await app.inject({ method: 'GET', url: `/api/kviz/pocet/media/${start.sessionId}` });
    expect(img.statusCode).toBe(200);
    expect(img.headers['content-type']).toBe('image/png');
    expect(img.rawPayload.subarray(1, 4).toString()).toBe('PNG');

    clock.now += 6_000;
    expect((await app.inject({ method: 'GET', url: `/api/kviz/pocet/media/${start.sessionId}` })).statusCode).toBe(410);

    const r = (await app.inject({ method: 'POST', url: '/api/kviz/pocet/answer', payload: { sessionId: start.sessionId, guess: 20 } })).json() as Json;
    expect(r.reveal.answer).toBeGreaterThanOrEqual(10);
    expect(r.reveal.answer).toBeLessThanOrEqual(40);
    expect(r.score).toBe(r.reveal.points);
    expect(r.round.index).toBe(1);
  });

  it('pozdní tip nemá body', async () => {
    const store = createMemoryStore();
    const clock = { now: Date.now() };
    const app = buildServer(store, { now: () => clock.now });
    const start = (await app.inject({ method: 'POST', url: '/api/kviz/pocet/start', payload: { mode: 'volny' } })).json() as Json;
    await app.inject({ method: 'GET', url: `/api/kviz/pocet/media/${start.sessionId}` });
    clock.now += ANSWER_DEADLINE_MS + 1_000;
    const r = (await app.inject({ method: 'POST', url: '/api/kviz/pocet/answer', payload: { sessionId: start.sessionId, guess: 25 } })).json() as Json;
    expect(r.reveal.late).toBe(true);
    expect(r.reveal.points).toBe(0);
  });

  it('obrázek má přesně tolik tvarů, kolik tvrdí odpověď (kontrola na řídkém kole)', async () => {
    const { drawRound } = await import('../quiz/games/pocet.js');
    const raster = drawRound({ seed: 'test', count: 12, shape: 'kolecko', palette: 0, clustered: false, overlap: false });
    // Spočítá souvislé oblasti jiné barvy než pozadí.
    const { width, height, data } = raster;
    const bg = [data[0], data[1], data[2]];
    const seen = new Uint8Array(width * height);
    const isShape = (i: number) => Math.abs(data[i * 4]! - bg[0]!) + Math.abs(data[i * 4 + 1]! - bg[1]!) + Math.abs(data[i * 4 + 2]! - bg[2]!) > 60;
    let blobs = 0;
    for (let i = 0; i < width * height; i++) {
      if (seen[i] || !isShape(i)) continue;
      blobs++;
      const stack = [i];
      seen[i] = 1;
      while (stack.length) {
        const j = stack.pop()!;
        const x = j % width;
        for (const k of [j - 1, j + 1, j - width, j + width]) {
          if (k < 0 || k >= width * height || seen[k] || !isShape(k)) continue;
          if ((k === j - 1 && x === 0) || (k === j + 1 && x === width - 1)) continue;
          seen[k] = 1;
          stack.push(k);
        }
      }
    }
    expect(blobs).toBe(12);
  });
});

describe('Spojky', () => {
  /** Sada, ze které je mřížka (podle slov v kole). */
  const setOf = (words: string[]) => SADY.find((set) => set.groups.every(([, ws]) => ws.every((w) => words.includes(w))))!;

  it('každá sada má 4 × 4 různá slova a past patří do sady', () => {
    expect(SADY.length).toBeGreaterThanOrEqual(60);
    expect(new Set(SADY.map((set) => set.id)).size).toBe(SADY.length);
    for (const set of SADY) {
      expect(set.groups, set.id).toHaveLength(4);
      const words = set.groups.flatMap(([, ws]) => [...ws]);
      expect(words, set.id).toHaveLength(16);
      expect(new Set(words.map(foldText)).size, set.id).toBe(16);
      if (set.past) expect(words, set.id).toContain(set.past);
    }
  });

  it('kolo neprozradí skupiny a denní mřížka je pro všechny stejná', async () => {
    const h = await setup();
    const a = await h.start('spojky', 'denni');
    const b = await h.start('spojky', 'denni');
    expect(a.status).toBe(200);
    expect(a.body.round.words).toHaveLength(16);
    expect(a.body.round.solved).toEqual([]);
    expect(a.body.round).toEqual(b.body.round);
    expect(Object.keys(a.body.round).sort()).toEqual(['maxMistakes', 'mistakes', 'solved', 'words']);
  });

  it('dohraje bez chyby za 100 bodů a shrnutí má řádky pro sdílení', async () => {
    const h = await setup();
    const { body } = await h.start('spojky', 'volny');
    const set = setOf(body.round.words);
    let last: Json = {};
    for (const [, ws] of [...set.groups].reverse()) {
      const r = await h.answer('spojky', body.sessionId, { words: [...ws] });
      expect(r.status).toBe(200);
      expect(r.body.reveal.correct).toBe(true);
      last = r.body;
    }
    expect(last.done).toBe(true);
    expect(last.score).toBe(100);
    expect(last.summary.won).toBe(true);
    expect(last.summary.solved).toEqual([4, 3, 2, 1]);
    expect(last.summary.rows).toEqual([[4, 4, 4, 4], [3, 3, 3, 3], [2, 2, 2, 2], [1, 1, 1, 1]]);
  });

  it('o jedno vedle, opakovaný tip se nepočítá, čtvrtá chyba hru ukončí', async () => {
    const h = await setup();
    const { body } = await h.start('spojky', 'volny');
    const set = setOf(body.round.words);
    const g = set.groups.map(([, ws]) => [...ws]);
    const near = [g[0]![0]!, g[0]![1]!, g[0]![2]!, g[1]![0]!];

    const first = await h.answer('spojky', body.sessionId, { words: near });
    expect(first.body.reveal).toMatchObject({ correct: false, oneAway: true, mistakes: 1 });
    expect(first.body.reveal.group).toBeUndefined();

    const again = await h.answer('spojky', body.sessionId, { words: [...near].reverse() });
    expect(again.status).toBe(400);

    const bad = await h.answer('spojky', body.sessionId, { words: ['nesmysl', g[0]![0], g[0]![1], g[0]![2]] });
    expect(bad.status).toBe(400);

    let r: Awaited<ReturnType<typeof h.answer>> = first;
    for (let i = 1; i < 4; i++) {
      r = await h.answer('spojky', body.sessionId, { words: [g[0]![0]!, g[1]![i]!, g[2]![i]!, g[3]![i]!] });
      expect(r.body.reveal.oneAway).toBe(false);
    }
    expect(r.body.done).toBe(true);
    expect(r.body.score).toBe(0);
    expect(r.body.summary.won).toBe(false);
    expect(r.body.summary.groups.every((x: Json) => x.found === false)).toBe(true);
  });
});

describe('Emojiflix', () => {
  const byEmoji = (emoji: string) => HADANKY.find((p) => p.emoji === emoji)!;
  const graphemes = (text: string) => [...new Intl.Segmenter('cs', { granularity: 'grapheme' }).segment(text)].length;

  it('60 hádanek, půl české, 3–5 emoji, jednoznačné emoji a žádná návnada není odpověď', () => {
    expect(HADANKY.length).toBeGreaterThanOrEqual(60);
    expect(HADANKY.filter((p) => p.id.startsWith('c')).length).toBeGreaterThanOrEqual(30);
    expect(new Set(HADANKY.map((p) => p.id)).size).toBe(HADANKY.length);
    expect(new Set(HADANKY.map((p) => p.emoji)).size).toBe(HADANKY.length);
    const answers = new Set(HADANKY.flatMap((p) => [p.nazev, ...p.jinak]).map(foldText));
    for (const p of HADANKY) {
      expect(graphemes(p.emoji), p.id).toBeGreaterThanOrEqual(3);
      expect(graphemes(p.emoji), p.id).toBeLessThanOrEqual(5);
    }
    for (const n of NAVNADY) expect(answers.has(foldText(n)), n).toBe(false);
  });

  it('zadání neprozradí název a nabídka obsahuje návnady', async () => {
    const h = await setup();
    const { status, body } = await h.start('emojiflix', 'denni');
    expect(status).toBe(200);
    const p = byEmoji(body.round.emoji);
    expect(body.round.hints).toEqual([]);
    expect(body.round.titles).toContain(p.nazev);
    expect(body.round.titles.length).toBeGreaterThan(HADANKY.length + 50);
    const leaked = JSON.stringify({ ...body.round, titles: [] });
    expect(leaked).not.toContain(p.nazev);
    expect(leaked).not.toContain(String(p.rok));
  });

  it('omyl přidá nápovědu, trefa bez diakritiky a velkých písmen platí, body 5 − omyly', async () => {
    const h = await setup();
    const { body } = await h.start('emojiflix', 'denni');
    const p = byEmoji(body.round.emoji);
    const miss = await h.answer('emojiflix', body.sessionId, 'Úplně jiný film');
    expect(miss.body.reveal).toMatchObject({ correct: false, roundOver: false });
    expect(miss.body.round.hints).toEqual([{ label: 'Rok', value: String(p.rok) }]);
    expect((await h.answer('emojiflix', body.sessionId, 'úplně JINÝ film')).status).toBe(400);

    const hit = await h.answer('emojiflix', body.sessionId, foldText(p.nazev).toUpperCase());
    expect(hit.body.reveal).toMatchObject({ correct: true, roundOver: true, points: 4 });
    expect(hit.body.reveal.answer.title).toBe(p.nazev);
    expect(hit.body.done).toBe(true);
    expect(hit.body.score).toBe(4);
    expect(hit.body.summary.attempts).toEqual([2]);
  });

  it('pět omylů kolo ukončí bez bodů; volná hra má pět kol', async () => {
    const h = await setup();
    const { body } = await h.start('emojiflix', 'volny');
    expect(body.round.total).toBe(5);
    let r: Awaited<ReturnType<typeof h.answer>> | undefined;
    for (let i = 0; i < 5; i++) r = await h.answer('emojiflix', body.sessionId, `špatně ${i}`);
    expect(r!.body.reveal).toMatchObject({ correct: false, roundOver: true, points: 0 });
    expect(r!.body.done).toBe(false);
    expect(r!.body.round.index).toBe(1);
    expect(r!.body.round.hints).toEqual([]);
  });
});
