/**
 * Spojky.
 *
 * Mřížka 4 × 4 slov. Hráč označí čtyři a odešle; server řekne, jestli
 * tvoří skupinu. Rozdělení do skupin zná jen server (D-024).
 */

import {
  isEditableTarget, paleta, createRng,
  createLoop, createSurface, roundRect, centerText, withAlpha,
  type GameContext, type GameInstance, type GameModule,
} from '@vevit-games/engine';
import { shareText } from '@vevit-games/rules/kviz';
import {
  createKvizClient, kvizMode, rankedNote, toSubmission, formatPoints, fitFont, hit,
  type KvizAnswer, type KvizStart, type Rect,
} from '@titles/kviz-spolecne/src/klient.js';
import { manifest } from './manifest.js';

export { manifest };

const W = 480;
const H = 760;
const COLS = 4;
const TILE_W = 108;
const TILE_H = 78;
const GAP = 8;
const GRID_X = (W - (COLS * TILE_W + (COLS - 1) * GAP)) / 2;
const GRID_Y = 96;
const GRID_W = COLS * TILE_W + (COLS - 1) * GAP;
const SHAKE_TICKS = 24;

interface Group { name: string; words: string[]; level: number }
interface Round { words: string[]; solved: Group[]; mistakes: number; maxMistakes: number }
interface Reveal { correct: boolean; oneAway: boolean; group?: Group; mistakes: number }
interface Summary {
  won: boolean;
  mistakes: number;
  rows: number[][];
  /** Úrovně nalezených skupin v pořadí nalezení. */
  solved: number[];
  groups: (Group & { found: boolean })[];
}

/** Barvy úrovní od nejlehčí. */
const LEVEL_COLOR = ['', paleta.zelena, '#60A5FA', paleta.oranzova, '#F87171'] as const;
const LEVEL_SQUARE = ['', '🟩', '🟦', '🟧', '🟥'] as const;

const BUTTONS: Record<'shuffle' | 'clear' | 'send', Rect> = {
  shuffle: { x: GRID_X, y: 560, w: 140, h: 52 },
  clear: { x: W / 2 - 70, y: 560, w: 140, h: 52 },
  send: { x: GRID_X + GRID_W - 140, y: 560, w: 140, h: 52 },
};
const RESULT_BUTTON: Rect = { x: W / 2 - 110, y: 640, w: 220, h: 56 };

export const controlHints = [
  { action: 'pointer', label: 'Označit slovo', keys: 'klepnutí' },
  { action: 'start', label: 'Odeslat čtveřici', keys: 'Enter' },
  { action: 'back', label: 'Zrušit výběr', keys: 'Esc' },
];

export function renderAttract(canvas: HTMLCanvasElement, t: number): void {
  const c = canvas.getContext('2d');
  if (!c) return;
  const { width, height } = canvas;
  c.fillStyle = paleta.noc;
  c.fillRect(0, 0, width, height);
  const size = Math.min(width, height) * 0.17;
  const gap = size * 0.12;
  const left = (width - (4 * size + 3 * gap)) / 2;
  const top = (height - (4 * size + 3 * gap)) / 2;
  const lit = Math.floor(t * 2) % 4;
  for (let row = 0; row < 4; row++) {
    for (let col = 0; col < 4; col++) {
      c.fillStyle = row === lit ? LEVEL_COLOR[row + 1]! : withAlpha(paleta.text, 0.12);
      roundRect(c, left + col * (size + gap), top + row * (size + gap), size, size, size * 0.14);
      c.fill();
    }
  }
}

type Phase =
  | { kind: 'loading' }
  | { kind: 'error'; message: string }
  | { kind: 'play' }
  | { kind: 'sending' }
  | { kind: 'over'; summary: Summary | null };

export function mount(el: HTMLElement, ctx: GameContext): GameInstance {
  const surface = createSurface(el, { logicalWidth: W, logicalHeight: H, letterbox: ctx.theme.background });
  const client = createKvizClient<Round, Reveal>(manifest.slug);
  const mode = kvizMode(ctx.mode);

  let session: KvizStart<Round> | null = null;
  let round: Round | null = null;
  let words: string[] = [];
  let selected = new Set<string>();
  let score = 0;
  let phase: Phase = { kind: 'loading' };
  let message = '';
  let messageTicks = 0;
  let shake = 0;
  let shuffles = 0;
  let lastAnswer: KvizAnswer<Round, Reveal> | null = null;
  let tick = 0;
  let destroyed = false;
  let finished = false;

  const say = (text: string, seconds = 2.5): void => {
    message = text;
    messageTicks = Math.round(seconds * 60);
  };

  const begin = async (): Promise<void> => {
    phase = { kind: 'loading' };
    const result = await client.start(mode);
    if (destroyed) return;
    if (!result.ok) {
      phase = { kind: 'error', message: result.error };
      return;
    }
    session = result.data;
    round = session.round;
    words = [...round.words];
    selected = new Set();
    score = 0;
    finished = false;
    phase = { kind: 'play' };
  };

  const toggle = (word: string): void => {
    if (phase.kind !== 'play') return;
    if (selected.has(word)) selected.delete(word);
    else if (selected.size < 4) selected.add(word);
    else return;
    ctx.audio.play('tick');
  };

  const shuffle = (): void => {
    if (phase.kind !== 'play' || !session) return;
    // Bez Math.random: seed z relace a počtu zamíchání.
    words = createRng(`${session.sessionId}:${++shuffles}`).shuffle(words);
    ctx.audio.play('move');
  };

  const submit = async (): Promise<void> => {
    if (phase.kind !== 'play' || !session) return;
    if (selected.size !== 4) {
      say('Označ čtyři slova.');
      ctx.audio.play('error');
      return;
    }
    phase = { kind: 'sending' };
    const result = await client.answer(session.sessionId, { words: [...selected] });
    if (destroyed) return;
    if (!result.ok) {
      // Opakovaný tip nebo jiná drobnost: hra pokračuje, jen ukážeme proč.
      phase = { kind: 'play' };
      say(result.error, 3);
      ctx.audio.play('error');
      return;
    }
    lastAnswer = result.data;
    score = result.data.score;
    ctx.emit({ type: 'score', value: score });
    const { reveal } = result.data;
    if (result.data.round) round = result.data.round;
    if (reveal.correct && reveal.group) {
      const found = new Set(reveal.group.words);
      words = words.filter((w) => !found.has(w));
      selected = new Set();
      ctx.audio.play('win');
    } else {
      shake = SHAKE_TICKS;
      say(reveal.oneAway ? 'O jedno vedle!' : 'Tohle není skupina.');
      ctx.audio.play('lose');
      if (round) round = { ...round, mistakes: reveal.mistakes };
    }
    if (result.data.done) {
      selected = new Set();
      phase = { kind: 'over', summary: (result.data.summary as Summary | undefined) ?? null };
      return;
    }
    phase = { kind: 'play' };
  };

  const finish = (): void => {
    if (finished || !session || !lastAnswer || phase.kind !== 'over') return;
    finished = true;
    const summary = phase.summary;
    const won = summary?.won ?? false;
    const found = summary?.groups.filter((g) => g.found).length ?? 0;
    const result = won
      ? summary!.mistakes === 0 ? 'bez chyby' : `chyb: ${summary!.mistakes}`
      : `${found}/4 skupin`;
    ctx.emit({
      type: won ? 'win' : 'gameover',
      score,
      durationMs: Math.round((tick * 1000) / 60),
      stats: { body: score, skupiny: found },
      shareText: shareText({
        title: manifest.title.cs, day: session.day, result,
        squares: summary?.rows.map((row) => row.map((l) => LEVEL_SQUARE[l] ?? '⬛').join('')).join('\n'),
        slug: manifest.slug,
      }),
      submission: toSubmission(session, lastAnswer),
    });
  };

  const update = (): void => {
    tick++;
    if (shake > 0) shake--;
    if (messageTicks > 0 && --messageTicks === 0) message = '';
  };

  // --- Vykreslení ---

  const tileRect = (index: number, rowOffset: number): Rect => ({
    x: GRID_X + (index % COLS) * (TILE_W + GAP),
    y: GRID_Y + (Math.floor(index / COLS) + rowOffset) * (TILE_H + GAP),
    w: TILE_W,
    h: TILE_H,
  });

  const drawButton = (rect: Rect, label: string, primary: boolean, enabled = true): void => {
    const c = surface.ctx;
    c.fillStyle = primary && enabled ? ctx.theme.accent : ctx.theme.surface;
    roundRect(c, rect.x, rect.y, rect.w, rect.h, 10);
    c.fill();
    const color = primary && enabled ? paleta.noc : enabled ? ctx.theme.text : ctx.theme.textMuted;
    centerText(c, label, rect.x + rect.w / 2, rect.y + rect.h / 2 + 1, '700 18px system-ui, sans-serif', color);
  };

  const drawGroup = (group: Group, row: number, dim: boolean): void => {
    const c = surface.ctx;
    const y = GRID_Y + row * (TILE_H + GAP);
    c.fillStyle = dim ? withAlpha(LEVEL_COLOR[group.level]!, 0.45) : LEVEL_COLOR[group.level]!;
    roundRect(c, GRID_X, y, GRID_W, TILE_H, 10);
    c.fill();
    centerText(c, group.name.toUpperCase(), W / 2, y + 26, '800 17px system-ui, sans-serif', paleta.noc);
    const list = fitFont(c, group.words.join(', '), GRID_W - 24, 1, [17, 15, 14, 13]);
    centerText(c, list.lines[0] ?? '', W / 2, y + 52, list.font.replace('700', '500'), paleta.noc);
  };

  const drawTile = (word: string, rect: Rect): void => {
    const c = surface.ctx;
    const on = selected.has(word);
    const dx = on && shake > 0 ? Math.sin(shake * 1.3) * 5 * (shake / SHAKE_TICKS) : 0;
    c.fillStyle = on ? ctx.theme.text : ctx.theme.surface;
    roundRect(c, rect.x + dx, rect.y, rect.w, rect.h, 10);
    c.fill();
    const fit = fitFont(c, word.toUpperCase(), rect.w - 10, 2, [18, 16, 15, 14, 13, 12, 11]);
    const color = on ? ctx.theme.background : ctx.theme.text;
    const lineH = fit.size + 3;
    const top = rect.y + rect.h / 2 - ((fit.lines.length - 1) * lineH) / 2;
    fit.lines.forEach((line, i) => centerText(c, line, rect.x + dx + rect.w / 2, top + i * lineH + 1, fit.font, color));
  };

  const drawMistakes = (y: number): void => {
    if (!round) return;
    const c = surface.ctx;
    const left = round.maxMistakes - round.mistakes;
    c.font = '600 15px system-ui, sans-serif';
    c.textBaseline = 'middle';
    c.textAlign = 'right';
    c.fillStyle = ctx.theme.textMuted;
    c.fillText('Zbývá pokusů:', W / 2 + 20, y);
    for (let i = 0; i < round.maxMistakes; i++) {
      c.fillStyle = i < left ? ctx.theme.text : withAlpha(ctx.theme.text, 0.15);
      c.beginPath();
      c.arc(W / 2 + 38 + i * 22, y, 7, 0, Math.PI * 2);
      c.fill();
    }
    c.textAlign = 'left';
  };

  const draw = (): void => {
    const c = surface.ctx;
    c.fillStyle = ctx.theme.background;
    c.fillRect(0, 0, W, H);

    if (phase.kind === 'loading') {
      centerText(c, 'Načítám…', W / 2, H / 2, '600 20px system-ui, sans-serif', ctx.theme.textMuted);
      return;
    }
    if (phase.kind === 'error') {
      centerText(c, phase.message, W / 2, H / 2 - 20, '600 17px system-ui, sans-serif', ctx.theme.text);
      centerText(c, 'Klepni pro nový pokus', W / 2, H / 2 + 16, '500 15px system-ui, sans-serif', ctx.theme.accent);
      return;
    }
    if (!round || !session) return;

    centerText(c, 'Najdi čtyři skupiny po čtyřech', W / 2, 30, '700 20px system-ui, sans-serif', ctx.theme.text);
    c.font = '600 15px system-ui, sans-serif';
    c.textBaseline = 'middle';
    c.textAlign = 'left';
    c.fillStyle = ctx.theme.textMuted;
    c.fillText(session.day === null ? 'Volná hra' : `Spojky #${session.day}`, GRID_X, 66);
    c.textAlign = 'right';
    c.fillStyle = paleta.zelena;
    c.fillText(formatPoints(score), GRID_X + GRID_W, 66);
    c.textAlign = 'left';

    if (phase.kind === 'over') {
      // Konec: všechny skupiny od nalezených, nenalezené zašedlé.
      const summary = phase.summary;
      const groups = summary
        ? [
          ...summary.solved.map((level) => summary.groups.find((g) => g.level === level)!),
          ...summary.groups.filter((g) => !g.found),
        ]
        : round.solved.map((g) => ({ ...g, found: true }));
      groups.forEach((g, row) => drawGroup(g, row, !g.found));
      const won = phase.summary?.won ?? false;
      centerText(c, won ? 'Hotovo! Všechny spojky nalezené.' : 'Došly pokusy.', W / 2, 470, '700 19px system-ui, sans-serif', won ? paleta.zelena : ctx.theme.text);
      const rows = phase.summary?.rows ?? [];
      const square = 14;
      rows.forEach((r, i) => {
        r.forEach((level, j) => {
          c.fillStyle = LEVEL_COLOR[level] ?? ctx.theme.surface;
          roundRect(c, W / 2 - 2 * (square + 4) + j * (square + 4), 494 + i * (square + 4), square, square, 3);
          c.fill();
        });
      });
      drawButton(RESULT_BUTTON, 'Výsledek', true);
    } else {
      round.solved.forEach((g, i) => drawGroup(g, i, false));
      words.forEach((word, i) => drawTile(word, tileRect(i, round!.solved.length)));
      drawMistakes(470);
      if (message) centerText(c, message, W / 2, 514, '700 17px system-ui, sans-serif', paleta.oranzova);
      const busy = phase.kind === 'sending';
      drawButton(BUTTONS.shuffle, 'Zamíchat', false, !busy);
      drawButton(BUTTONS.clear, 'Zrušit', false, !busy && selected.size > 0);
      drawButton(BUTTONS.send, busy ? '…' : 'Odeslat', true, !busy && selected.size === 4);
    }

    const note = rankedNote(session);
    if (note) centerText(c, note, W / 2, 740, '500 13px system-ui, sans-serif', ctx.theme.textMuted);
  };

  // --- Vstup ---

  const onPointerUp = (e: PointerEvent): void => {
    if (phase.kind === 'error') {
      void begin();
      return;
    }
    const p = surface.toLogical(e.clientX, e.clientY);
    if (phase.kind === 'over') {
      if (hit(RESULT_BUTTON, p.x, p.y)) finish();
      return;
    }
    if (phase.kind !== 'play' || !round) return;
    if (hit(BUTTONS.shuffle, p.x, p.y)) return shuffle();
    if (hit(BUTTONS.clear, p.x, p.y)) {
      selected = new Set();
      return;
    }
    if (hit(BUTTONS.send, p.x, p.y)) return void submit();
    const index = words.findIndex((_, i) => hit(tileRect(i, round!.solved.length), p.x, p.y));
    if (index >= 0) toggle(words[index]!);
  };
  surface.canvas.addEventListener('pointerup', onPointerUp);

  const onKeyDown = (e: KeyboardEvent): void => {
    if (e.ctrlKey || e.metaKey || e.altKey || isEditableTarget(e.target)) return;
    if (e.key === 'Enter') {
      e.preventDefault();
      if (phase.kind === 'error') void begin();
      else if (phase.kind === 'over') finish();
      else void submit();
    } else if (e.key === 'Escape' && phase.kind === 'play' && selected.size > 0) {
      e.preventDefault();
      selected = new Set();
    }
  };
  window.addEventListener('keydown', onKeyDown);

  const loop = createLoop(
    { update, render() { surface.begin(); draw(); } },
    { onAutoPause: () => ctx.emit({ type: 'paused' }) },
  );
  loop.start();
  void begin();
  ctx.emit({ type: 'ready' });
  ctx.emit({ type: 'started' });

  return {
    pause: () => loop.pause(),
    resume: () => loop.resume(),
    destroy() {
      destroyed = true;
      loop.stop();
      window.removeEventListener('keydown', onKeyDown);
      surface.canvas.removeEventListener('pointerup', onPointerUp);
      surface.destroy();
    },
  };
}

export const module_: GameModule = { manifest, mount, renderAttract, controlHints };
