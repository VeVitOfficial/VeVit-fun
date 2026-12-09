/**
 * Kolik jich je.
 *
 * Obrázek kreslí server; hra ho stáhne až na klepnutí „Ukázat", nechá ho
 * 5 sekund na očích a pak ho zakryje. Tip se píše na klávesnici na
 * obrazovce (nebo číslicemi na fyzické klávesnici).
 */

import {
  isEditableTarget, paleta,
  createLoop, createSurface, roundRect, centerText, withAlpha, clamp01,
  type GameContext, type GameInstance, type GameModule,
} from '@vevit-games/engine';
import { shareText } from '@vevit-games/rules/kviz';
import {
  createKvizClient, kvizMode, rankedNote, toSubmission, formatPoints, formatNumber, hit,
  type KvizAnswer, type KvizStart, type Rect,
} from '@titles/kviz-spolecne/src/klient.js';
import { manifest } from './manifest.js';

export { manifest };

const W = 480;
const H = 760;
const IMG: Rect = { x: 60, y: 92, w: 360, h: 360 };
const SHOW_TICKS = 5 * 60;
const MAX_DIGITS = 4;

interface Round { index: number; total: number; question: string; seconds: number }
interface Reveal { guess: number; answer: number; points: number; square: string; late: boolean }

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '⌫', '0', 'OK'] as const;
const KEY_W = 112;
const KEY_H = 48;
const KEY_GAP = 8;
const KEYS_TOP = 532;
const keyRects: { key: (typeof KEYS)[number]; rect: Rect }[] = KEYS.map((key, i) => {
  const col = i % 3;
  const row = Math.floor(i / 3);
  const left = (W - (3 * KEY_W + 2 * KEY_GAP)) / 2;
  return { key, rect: { x: left + col * (KEY_W + KEY_GAP), y: KEYS_TOP + row * (KEY_H + KEY_GAP), w: KEY_W, h: KEY_H } };
});

export const controlHints = [
  { action: 'pointer', label: 'Psaní čísla', keys: 'klávesnice na obrazovce' },
  { action: 'start', label: 'Odeslat / další kolo', keys: 'Enter' },
];

export function renderAttract(canvas: HTMLCanvasElement, t: number): void {
  const c = canvas.getContext('2d');
  if (!c) return;
  const { width, height } = canvas;
  c.fillStyle = paleta.noc;
  c.fillRect(0, 0, width, height);
  // Deterministické „náhodné" rozmístění — attract se nesmí lišit snímek od snímku.
  const colors = [paleta.zelena, paleta.oranzova, '#60A5FA'];
  const visible = Math.floor((t * 6) % 40) + 8;
  for (let i = 0; i < visible; i++) {
    const x = ((i * 97) % 89) / 89;
    const y = ((i * 61) % 83) / 83;
    c.fillStyle = colors[i % 3]!;
    c.beginPath();
    c.arc(width * (0.1 + x * 0.8), height * (0.1 + y * 0.8), Math.min(width, height) * 0.03, 0, Math.PI * 2);
    c.fill();
  }
  centerText(c, `${visible}?`, width / 2, height / 2, `800 ${Math.round(height * 0.16)}px system-ui, sans-serif`, paleta.text, paleta.noc);
}

type Phase =
  | { kind: 'loading' }
  | { kind: 'error'; message: string }
  | { kind: 'intro' }
  | { kind: 'fetching' }
  | { kind: 'showing'; t: number }
  | { kind: 'guessing' }
  | { kind: 'sending' }
  | { kind: 'reveal'; reveal: Reveal; next: KvizAnswer<Round, Reveal> }
  | { kind: 'over' };

export function mount(el: HTMLElement, ctx: GameContext): GameInstance {
  const surface = createSurface(el, { logicalWidth: W, logicalHeight: H, letterbox: ctx.theme.background });
  const client = createKvizClient<Round, Reveal>(manifest.slug);
  const mode = kvizMode(ctx.mode);

  let session: KvizStart<Round> | null = null;
  let round: Round | null = null;
  let score = 0;
  let typed = '';
  let image: ImageBitmap | null = null;
  let phase: Phase = { kind: 'loading' };
  let squares: string[] = [];
  let lastAnswer: KvizAnswer<Round, Reveal> | null = null;
  let tick = 0;
  let destroyed = false;
  let message = '';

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
    score = 0;
    squares = [];
    phase = { kind: 'intro' };
  };

  /** Stáhne obrázek kola. Server od této chvíle měří čas. */
  const showImage = async (): Promise<void> => {
    if (phase.kind !== 'intro' || !session) return;
    phase = { kind: 'fetching' };
    try {
      const response = await fetch(`/api/kviz/${manifest.slug}/media/${session.sessionId}`, { credentials: 'same-origin' });
      if (!response.ok) {
        const body = (await response.json().catch(() => null)) as { error?: string } | null;
        throw new Error(body?.error ?? 'Obrázek se nepodařilo načíst.');
      }
      const bitmap = await createImageBitmap(await response.blob());
      if (destroyed) return;
      image?.close();
      image = bitmap;
      typed = '';
      message = '';
      phase = { kind: 'showing', t: 0 };
      ctx.audio.play('click');
    } catch (error) {
      if (destroyed) return;
      phase = { kind: 'error', message: (error as Error).message };
    }
  };

  const submit = async (): Promise<void> => {
    if ((phase.kind !== 'guessing' && phase.kind !== 'showing') || !session) return;
    const guess = Number(typed);
    if (!typed || guess < 1) {
      message = 'Napiš svůj odhad.';
      ctx.audio.play('error');
      return;
    }
    phase = { kind: 'sending' };
    const result = await client.answer(session.sessionId, guess);
    if (destroyed) return;
    if (!result.ok) {
      phase = { kind: 'error', message: result.error };
      return;
    }
    lastAnswer = result.data;
    score = result.data.score;
    squares.push(result.data.reveal.square);
    ctx.emit({ type: 'score', value: score });
    ctx.audio.play(result.data.reveal.points >= 80 ? 'win' : result.data.reveal.points > 0 ? 'click' : 'lose');
    phase = { kind: 'reveal', reveal: result.data.reveal, next: result.data };
  };

  const advance = (): void => {
    if (phase.kind !== 'reveal') return;
    if (phase.next.done || !phase.next.round) {
      phase = { kind: 'over' };
      finish();
      return;
    }
    round = phase.next.round;
    image?.close();
    image = null;
    phase = { kind: 'intro' };
  };

  const finish = (): void => {
    if (!session || !lastAnswer) return;
    const max = (round?.total ?? 5) * 100;
    ctx.emit({
      type: 'gameover',
      score,
      durationMs: Math.round((tick * 1000) / 60),
      stats: { body: score },
      shareText: shareText({
        title: manifest.title.cs, day: session.day, result: `${score}/${max}`,
        squares: squares.join(''), slug: manifest.slug,
      }),
      submission: toSubmission(session, lastAnswer),
    });
  };

  const press = (key: string): void => {
    if (phase.kind === 'intro' && (key === 'OK' || key === 'Enter')) {
      void showImage();
      return;
    }
    if (phase.kind === 'reveal' && (key === 'OK' || key === 'Enter')) {
      advance();
      return;
    }
    if (phase.kind !== 'showing' && phase.kind !== 'guessing') return;
    if (key === '⌫' || key === 'Backspace') typed = typed.slice(0, -1);
    else if (key === 'OK' || key === 'Enter') void submit();
    else if (/^\d$/.test(key) && typed.length < MAX_DIGITS && !(typed === '' && key === '0')) {
      typed += key;
      ctx.audio.play('tick');
    }
  };

  const update = (): void => {
    tick++;
    if (phase.kind === 'showing') {
      phase.t++;
      if (phase.t >= SHOW_TICKS) phase = { kind: 'guessing' };
    }
  };

  // --- Vykreslení ---

  const drawButton = (rect: Rect, label: string, primary: boolean): void => {
    const c = surface.ctx;
    c.fillStyle = primary ? ctx.theme.accent : ctx.theme.surface;
    roundRect(c, rect.x, rect.y, rect.w, rect.h, 10);
    c.fill();
    centerText(c, label, rect.x + rect.w / 2, rect.y + rect.h / 2 + 1, '700 20px system-ui, sans-serif', primary ? paleta.noc : ctx.theme.text);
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

    centerText(c, round.question, W / 2, 30, '700 20px system-ui, sans-serif', ctx.theme.text);
    c.font = '600 15px system-ui, sans-serif';
    c.textBaseline = 'middle';
    c.textAlign = 'left';
    c.fillStyle = ctx.theme.textMuted;
    c.fillText(`Kolo ${Math.min(round.index + 1, round.total)} z ${round.total}`, 24, 64);
    c.textAlign = 'right';
    c.fillStyle = paleta.zelena;
    c.fillText(formatPoints(score), W - 24, 64);
    c.textAlign = 'left';

    // Plocha obrázku.
    c.fillStyle = ctx.theme.surface;
    roundRect(c, IMG.x - 4, IMG.y - 4, IMG.w + 8, IMG.h + 8, 12);
    c.fill();
    const showPicture = image && (phase.kind === 'showing' || phase.kind === 'reveal' || phase.kind === 'over');
    if (showPicture && image) {
      c.drawImage(image, IMG.x, IMG.y, IMG.w, IMG.h);
    } else if (phase.kind === 'intro' || phase.kind === 'fetching') {
      centerText(c, 'Obrázek uvidíš 5 sekund.', W / 2, IMG.y + IMG.h / 2 - 50, '600 18px system-ui, sans-serif', ctx.theme.text);
      drawButton({ x: W / 2 - 110, y: IMG.y + IMG.h / 2 - 10, w: 220, h: 56 }, phase.kind === 'fetching' ? 'Načítám…' : 'Ukázat obrázek', true);
    } else {
      centerText(c, '?', W / 2, IMG.y + IMG.h / 2, '800 120px system-ui, sans-serif', withAlpha(ctx.theme.text, 0.15));
    }

    // Odpočet pod obrázkem.
    if (phase.kind === 'showing') {
      const left = 1 - clamp01(phase.t / SHOW_TICKS);
      c.fillStyle = withAlpha(ctx.theme.text, 0.12);
      roundRect(c, IMG.x, IMG.y + IMG.h + 12, IMG.w, 6, 3);
      c.fill();
      c.fillStyle = left > 0.3 ? paleta.zelena : paleta.oranzova;
      roundRect(c, IMG.x, IMG.y + IMG.h + 12, IMG.w * left, 6, 3);
      c.fill();
    }

    // Tip nebo vyhodnocení.
    if (phase.kind === 'reveal') {
      const r = phase.reveal;
      centerText(c, `Bylo jich ${formatNumber(r.answer)}`, W / 2, 492, '800 26px system-ui, sans-serif', ctx.theme.text);
      const detail = r.late ? 'Tip přišel po limitu, kolo je bez bodů.' : `Tvůj tip ${formatNumber(r.guess)} · ${formatPoints(r.points)} ${r.square}`;
      centerText(c, detail, W / 2, 526, '600 17px system-ui, sans-serif', r.points >= 80 ? paleta.zelena : ctx.theme.textMuted);
      drawButton({ x: W / 2 - 110, y: 600, w: 220, h: 56 }, phase.next.done ? 'Výsledek' : 'Další kolo', true);
    } else if (phase.kind !== 'intro' && phase.kind !== 'fetching' && phase.kind !== 'over') {
      c.fillStyle = ctx.theme.surface;
      roundRect(c, W / 2 - 110, 468, 220, 46, 10);
      c.fill();
      centerText(c, typed || 'tvůj odhad', W / 2, 492, typed ? '800 28px system-ui, sans-serif' : '500 18px system-ui, sans-serif', typed ? ctx.theme.text : ctx.theme.textMuted);
      for (const { key, rect } of keyRects) drawButton(rect, key, key === 'OK');
      if (message) centerText(c, message, W / 2, 522, '500 13px system-ui, sans-serif', paleta.oranzova);
    }

    const note = rankedNote(session);
    if (note && (phase.kind === 'intro' || phase.kind === 'over')) {
      centerText(c, note, W / 2, 740, '500 13px system-ui, sans-serif', ctx.theme.textMuted);
    }
  };

  // --- Vstup ---

  const onPointerUp = (e: PointerEvent): void => {
    if (phase.kind === 'error') {
      void begin();
      return;
    }
    const p = surface.toLogical(e.clientX, e.clientY);
    if (phase.kind === 'intro') {
      if (hit({ x: W / 2 - 110, y: IMG.y + IMG.h / 2 - 10, w: 220, h: 56 }, p.x, p.y)) void showImage();
      return;
    }
    if (phase.kind === 'reveal') {
      if (hit({ x: W / 2 - 110, y: 600, w: 220, h: 56 }, p.x, p.y)) advance();
      return;
    }
    const key = keyRects.find((k) => hit(k.rect, p.x, p.y));
    if (key) press(key.key);
  };
  surface.canvas.addEventListener('pointerup', onPointerUp);

  const onKeyDown = (e: KeyboardEvent): void => {
    if (e.ctrlKey || e.metaKey || e.altKey || isEditableTarget(e.target)) return;
    if (phase.kind === 'error' && e.key === 'Enter') {
      e.preventDefault();
      void begin();
      return;
    }
    if (/^\d$/.test(e.key) || e.key === 'Backspace' || e.key === 'Enter') {
      e.preventDefault();
      press(e.key);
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
      image?.close();
      window.removeEventListener('keydown', onKeyDown);
      surface.canvas.removeEventListener('pointerup', onPointerUp);
      surface.destroy();
    },
  };
}

export const module_: GameModule = { manifest, mount, renderAttract, controlHints };
