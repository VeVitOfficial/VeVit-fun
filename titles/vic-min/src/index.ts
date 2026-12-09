/**
 * Víc nebo míň.
 *
 * Dvě karty nad sebou (ovládání palcem), hráč klepne na tu s víc obyvateli.
 * Číslo pravé karty zná jen server; po tipu ho pošle a hra ho „napočítá".
 * Pravá karta pak vyjede nahoru a přijde nová.
 */

import {
  isEditableTarget, paleta,
  createLoop, createSurface, roundRect, centerText, withAlpha,
  easing, clamp01,
  type GameContext, type GameInstance, type GameModule,
} from '@vevit-games/engine';
import { shareText } from '@vevit-games/rules/kviz';
import {
  createKvizClient, kvizMode, rankedNote, toSubmission, fitFont, formatNumber, hit,
  type KvizAnswer, type KvizStart, type Rect,
} from '@titles/kviz-spolecne/src/klient.js';
import { manifest } from './manifest.js';

export { manifest };

const W = 480;
const H = 760;
const CARD_A: Rect = { x: 24, y: 104, w: W - 48, h: 236 };
const CARD_B: Rect = { x: 24, y: 384, w: W - 48, h: 236 };
const SHIFT = CARD_B.y - CARD_A.y;

interface Card { name: string; sub: string; value?: number }
interface Round { category: 'obce' | 'staty'; question: string; index: number; total: number; a: Card; b: Card }
type CardState = 'idle' | 'picked' | 'right' | 'wrong';
interface Reveal { correct: boolean; a: number; b: number; source: string }

/** Délky animací v krocích logiky (60 za sekundu). */
const COUNT_TICKS = 48;
const HOLD_TICKS = 34;
const SLIDE_TICKS = 22;

export const controlHints = [
  { action: 'pointer', label: 'Vybrat kartu', keys: 'klepnutí' },
  { action: 'up', label: 'Horní karta', keys: '↑ / 1' },
  { action: 'down', label: 'Dolní karta', keys: '↓ / 2' },
];

export function renderAttract(canvas: HTMLCanvasElement, t: number): void {
  const c = canvas.getContext('2d');
  if (!c) return;
  const { width, height } = canvas;
  c.fillStyle = paleta.noc;
  c.fillRect(0, 0, width, height);
  const cardW = width * 0.7;
  const cardH = height * 0.3;
  const x = (width - cardW) / 2;
  const phase = (t * 0.6) % 2;
  const count = Math.round(easing.outCubic(clamp01(phase)) * 48_731);
  const cards = [
    { y: height * 0.12, label: 'Kladno', value: '69 337' },
    { y: height * 0.56, label: 'Mladá Boleslav', value: phase < 1 ? formatNumber(count) : '48 731' },
  ];
  for (const card of cards) {
    c.fillStyle = paleta.pult;
    roundRect(c, x, card.y, cardW, cardH, 12);
    c.fill();
    centerText(c, card.label, width / 2, card.y + cardH * 0.38, `700 ${Math.round(cardH * 0.2)}px system-ui, sans-serif`, paleta.text);
    centerText(c, card.value, width / 2, card.y + cardH * 0.72, `700 ${Math.round(cardH * 0.17)}px system-ui, sans-serif`, paleta.zelena);
  }
  c.fillStyle = paleta.oranzova;
  c.beginPath();
  c.arc(width / 2, height * 0.5, Math.min(width, height) * 0.07, 0, Math.PI * 2);
  c.fill();
  centerText(c, '?', width / 2, height * 0.5 + 1, `800 ${Math.round(height * 0.07)}px system-ui, sans-serif`, paleta.noc);
}

type Phase =
  | { kind: 'loading' }
  | { kind: 'error'; message: string }
  | { kind: 'choose' }
  | { kind: 'waiting'; pick: 'a' | 'b' }
  | { kind: 'reveal'; pick: 'a' | 'b'; reveal: Reveal; t: number; next: KvizAnswer<Round, Reveal> }
  | { kind: 'slide'; t: number; next: Round }
  | { kind: 'over'; t: number; reveal: Reveal };

export function mount(el: HTMLElement, ctx: GameContext): GameInstance {
  const surface = createSurface(el, { logicalWidth: W, logicalHeight: H, letterbox: ctx.theme.background });
  const client = createKvizClient<Round, Reveal>(manifest.slug);
  const mode = kvizMode(ctx.mode);

  let session: KvizStart<Round> | null = null;
  let round: Round | null = null;
  let score = 0;
  let phase: Phase = { kind: 'loading' };
  let tick = 0;
  let destroyed = false;
  let lastAnswer: KvizAnswer<Round, Reveal> | null = null;
  let source = '';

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
    phase = { kind: 'choose' };
  };

  const pick = async (choice: 'a' | 'b'): Promise<void> => {
    if (phase.kind !== 'choose' || !session) return;
    phase = { kind: 'waiting', pick: choice };
    ctx.audio.play('click');
    const result = await client.answer(session.sessionId, choice);
    if (destroyed) return;
    if (!result.ok) {
      phase = { kind: 'error', message: result.error };
      return;
    }
    lastAnswer = result.data;
    source = result.data.reveal.source;
    phase = { kind: 'reveal', pick: choice, reveal: result.data.reveal, t: 0, next: result.data };
  };

  const finish = (): void => {
    if (!session || !lastAnswer) return;
    const won = lastAnswer.reveal.correct;
    const share = shareText({
      title: manifest.title.cs,
      day: session.day,
      result: won ? `všech ${score} ✔` : `${score} v řadě`,
      slug: manifest.slug,
    });
    ctx.emit({
      type: won ? 'win' : 'gameover',
      score,
      durationMs: Math.round((tick * 1000) / 60),
      stats: { 'v řadě': score },
      shareText: share,
      submission: toSubmission(session, lastAnswer),
    });
  };

  const update = (): void => {
    tick++;
    if (phase.kind === 'reveal') {
      phase.t++;
      if (phase.t === COUNT_TICKS) ctx.audio.play(phase.reveal.correct ? 'win' : 'lose');
      if (phase.t >= COUNT_TICKS + HOLD_TICKS) {
        score = phase.next.score;
        ctx.emit({ type: 'score', value: score });
        if (phase.next.done || !phase.next.round) {
          phase = { kind: 'over', t: 0, reveal: phase.reveal };
        } else {
          phase = { kind: 'slide', t: 0, next: phase.next.round };
        }
      }
    } else if (phase.kind === 'slide') {
      phase.t++;
      if (phase.t >= SLIDE_TICKS) {
        round = phase.next;
        phase = { kind: 'choose' };
      }
    } else if (phase.kind === 'over') {
      phase.t++;
      if (phase.t === 50) finish();
    }
  };

  // --- Vykreslení ---

  const drawCard = (
    rect: Rect, card: Card, valueText: string, state: CardState, dy = 0, alpha = 1,
  ): void => {
    const c = surface.ctx;
    const y = rect.y + dy;
    c.globalAlpha = alpha;
    c.fillStyle = ctx.theme.surface;
    roundRect(c, rect.x, y, rect.w, rect.h, 14);
    c.fill();
    const border = state === 'right' ? paleta.uspech
      : state === 'wrong' ? paleta.chyba
      : state === 'picked' ? ctx.theme.accent
      : withAlpha(ctx.theme.text, 0.12);
    c.lineWidth = state === 'idle' ? 2 : 4;
    c.strokeStyle = border;
    roundRect(c, rect.x, y, rect.w, rect.h, 14);
    c.stroke();

    const { font, lines, size } = fitFont(c, card.name, rect.w - 48, 2, [36, 32, 28, 24, 20]);
    const lineH = size * 1.15;
    const top = y + 70 - ((lines.length - 1) * lineH) / 2;
    lines.forEach((line, i) => centerText(c, line, W / 2, top + i * lineH, font, ctx.theme.text));
    if (card.sub) {
      centerText(c, card.sub, W / 2, y + 128, '500 16px system-ui, sans-serif', ctx.theme.textMuted);
    }
    centerText(c, valueText, W / 2, y + 180, '800 30px system-ui, sans-serif', valueText === '?' ? ctx.theme.textMuted : paleta.zelena);
    centerText(c, 'obyvatel', W / 2, y + 210, '500 14px system-ui, sans-serif', ctx.theme.textMuted);
    c.globalAlpha = 1;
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

    // Hlavička: otázka, série, kolo.
    centerText(c, round.question, W / 2, 34, '700 20px system-ui, sans-serif', ctx.theme.text);
    const progress = session.mode === 'denni' ? `Dvojice ${Math.min(round.index + 1, round.total)} z ${round.total}` : 'Volná hra';
    c.font = '600 15px system-ui, sans-serif';
    c.textBaseline = 'middle';
    c.textAlign = 'left';
    c.fillStyle = ctx.theme.textMuted;
    c.fillText(progress, 24, 72);
    c.textAlign = 'right';
    c.fillStyle = paleta.zelena;
    c.fillText(`Série ${score}`, W - 24, 72);
    c.textAlign = 'left';

    const valueOf = (card: Card): string => (card.value === undefined ? '?' : formatNumber(card.value));

    if (phase.kind === 'slide') {
      const t = easing.inOutQuad(clamp01(phase.t / SLIDE_TICKS));
      drawCard(CARD_A, round.a, valueOf(round.a), 'idle', -SHIFT * t, 1 - t);
      drawCard(CARD_B, { ...round.b, value: phase.next.a.value }, formatNumber(phase.next.a.value ?? 0), 'idle', -SHIFT * t);
      drawCard(CARD_B, phase.next.b, '?', 'idle', SHIFT * (1 - t) * 0.6, t);
    } else {
      let stateA: CardState = 'idle';
      let stateB: CardState = 'idle';
      let bText = '?';
      if (phase.kind === 'waiting') {
        if (phase.pick === 'a') stateA = 'picked'; else stateB = 'picked';
      }
      if (phase.kind === 'reveal' || phase.kind === 'over') {
        const reveal = phase.reveal;
        const t = phase.kind === 'reveal' ? clamp01(phase.t / COUNT_TICKS) : 1;
        const shown = ctx.theme.reducedMotion ? reveal.b : reveal.b * easing.outCubic(t);
        bText = formatNumber(shown);
        if (t >= 1) {
          const winner = reveal.a > reveal.b ? 'a' : 'b';
          stateA = winner === 'a' ? 'right' : 'wrong';
          stateB = winner === 'b' ? 'right' : 'wrong';
        } else if (phase.kind === 'reveal') {
          if (phase.pick === 'a') stateA = 'picked'; else stateB = 'picked';
        }
      }
      drawCard(CARD_A, round.a, valueOf(round.a), stateA);
      drawCard(CARD_B, round.b, bText, stateB);
    }

    // Kolečko mezi kartami.
    const midY = (CARD_A.y + CARD_A.h + CARD_B.y) / 2;
    c.fillStyle = paleta.oranzova;
    c.beginPath();
    c.arc(W / 2, midY, 24, 0, Math.PI * 2);
    c.fill();
    centerText(c, 'víc?', W / 2, midY + 1, '800 14px system-ui, sans-serif', paleta.noc);

    // Pata: nápověda, poznámka k žebříčku, zdroj.
    const note = rankedNote(session);
    const hint = phase.kind === 'over'
      ? (phase.reveal.correct ? `Hotovo! Všech ${score} dvojic.` : `Konec. Série ${score}.`)
      : 'Klepni na kartu, která má víc obyvatel.';
    centerText(c, hint, W / 2, 656, '600 17px system-ui, sans-serif', phase.kind === 'over' ? paleta.oranzova : ctx.theme.text);
    if (note) centerText(c, note, W / 2, 686, '500 13px system-ui, sans-serif', ctx.theme.textMuted);
    if (source) centerText(c, `Zdroj: ${source}`, W / 2, 732, '400 11px system-ui, sans-serif', withAlpha(ctx.theme.textMuted, 0.8));
  };

  // --- Vstup ---

  const onPointerUp = (e: PointerEvent): void => {
    if (phase.kind === 'error') {
      void begin();
      return;
    }
    const p = surface.toLogical(e.clientX, e.clientY);
    if (hit(CARD_A, p.x, p.y)) void pick('a');
    else if (hit(CARD_B, p.x, p.y)) void pick('b');
  };
  surface.canvas.addEventListener('pointerup', onPointerUp);

  const onKeyDown = (e: KeyboardEvent): void => {
    if (e.ctrlKey || e.metaKey || e.altKey || isEditableTarget(e.target)) return;
    if (phase.kind === 'error' && (e.key === 'Enter' || e.key === ' ')) {
      e.preventDefault();
      void begin();
      return;
    }
    if (['ArrowUp', '1', 'w', 'W'].includes(e.key)) {
      e.preventDefault();
      void pick('a');
    } else if (['ArrowDown', '2', 's', 'S'].includes(e.key)) {
      e.preventDefault();
      void pick('b');
    }
  };
  window.addEventListener('keydown', onKeyDown);

  const loop = createLoop(
    {
      update,
      render() {
        surface.begin();
        draw();
      },
    },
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
