/**
 * Emojiflix.
 *
 * Hádanka je pár emoji; hráč píše název. Psaní jde přes skutečné
 * `<input>` nad plátnem, jinak by se na mobilu neukázala klávesnice.
 * Nabídka názvů (včetně návnad) přichází se zadáním ze serveru; správnou
 * odpověď server neposílá, dokud kolo neskončí (D-024).
 */

import {
  paleta, isEditableTarget,
  createLoop, createSurface, roundRect, centerText, withAlpha,
  type GameContext, type GameInstance, type GameModule,
} from '@vevit-games/engine';
import { foldText, shareText } from '@vevit-games/rules/kviz';
import {
  createKvizClient, kvizMode, rankedNote, toSubmission, formatPoints, fitFont, hit,
  type KvizAnswer, type KvizStart, type Rect,
} from '@titles/kviz-spolecne/src/klient.js';
import { manifest } from './manifest.js';

export { manifest };

const W = 480;
const H = 760;
const CARD: Rect = { x: 24, y: 84, w: 432, h: 150 };
const INPUT: Rect = { x: 24, y: 452, w: 316, h: 50 };
const SEND: Rect = { x: 348, y: 452, w: 108, h: 50 };
const SUGGEST_TOP = 512;
const SUGGEST_H = 40;
const SUGGEST_MAX = 5;
const NEXT_BUTTON: Rect = { x: W / 2 - 110, y: 560, w: 220, h: 56 };

interface Hint { label: string; value: string }
interface Round {
  index: number;
  total: number;
  emoji: string;
  kind: string;
  attempt: number;
  maxAttempts: number;
  wrong: string[];
  hints: Hint[];
  titles: string[];
}
interface Answer { title: string; year: number; creator: string; kind: string }
interface Reveal { correct: boolean; roundOver: boolean; attempt: number; points?: number; answer?: Answer }
interface Summary { attempts: number[]; max: number }

export const controlHints = [
  { action: 'pointer', label: 'Psaní názvu', keys: 'klávesnice' },
  { action: 'start', label: 'Tipnout / další', keys: 'Enter' },
];

const KIND_LABEL: Record<string, string> = { film: 'Film', 'seriál': 'Seriál', kniha: 'Kniha' };

export function renderAttract(canvas: HTMLCanvasElement, t: number): void {
  const c = canvas.getContext('2d');
  if (!c) return;
  const { width, height } = canvas;
  c.fillStyle = paleta.noc;
  c.fillRect(0, 0, width, height);
  const sets = ['🚢🧊💔', '🦖🏝️🧬', '🐋⚓🦵', '👦🌹🦊'];
  const text = sets[Math.floor(t / 1.5) % sets.length]!;
  centerText(c, text, width / 2, height / 2 - height * 0.05, `${Math.round(height * 0.16)}px system-ui, sans-serif`, paleta.text);
  centerText(c, '?', width / 2, height * 0.78, `800 ${Math.round(height * 0.12)}px system-ui, sans-serif`, paleta.zelena);
}

type Phase =
  | { kind: 'loading' }
  | { kind: 'error'; message: string }
  | { kind: 'play' }
  | { kind: 'sending' }
  | { kind: 'reveal'; reveal: Reveal; next: KvizAnswer<Round, Reveal> }
  | { kind: 'over' };

export function mount(el: HTMLElement, ctx: GameContext): GameInstance {
  const surface = createSurface(el, { logicalWidth: W, logicalHeight: H, letterbox: ctx.theme.background });
  const client = createKvizClient<Round, Reveal>(manifest.slug);
  const mode = kvizMode(ctx.mode);

  if (getComputedStyle(el).position === 'static') el.style.position = 'relative';
  const input = document.createElement('input');
  input.type = 'text';
  input.autocomplete = 'off';
  input.spellcheck = false;
  input.enterKeyHint = 'send';
  input.placeholder = 'Napiš název…';
  input.setAttribute('aria-label', 'Tvůj tip');
  Object.assign(input.style, {
    position: 'absolute', boxSizing: 'border-box', border: '2px solid transparent', borderRadius: '10px',
    outline: 'none', padding: '0 12px', background: ctx.theme.surface, color: ctx.theme.text,
    fontFamily: 'system-ui, sans-serif', fontWeight: '600', display: 'none',
  } satisfies Partial<CSSStyleDeclaration>);
  el.appendChild(input);

  let session: KvizStart<Round> | null = null;
  let round: Round | null = null;
  let score = 0;
  let phase: Phase = { kind: 'loading' };
  let message = '';
  let suggestions: string[] = [];
  let attempts: number[] = [];
  let lastAnswer: KvizAnswer<Round, Reveal> | null = null;
  let tick = 0;
  let destroyed = false;
  let layoutKey = '';

  /** Postaví `<input>` přesně na jeho místo v logických souřadnicích. */
  const placeInput = (): void => {
    const visible = phase.kind === 'play' || phase.kind === 'sending';
    const rect = surface.canvas.getBoundingClientRect();
    const box = el.getBoundingClientRect();
    const s = surface.scale;
    const ox = rect.left - box.left + (rect.width - W * s) / 2;
    const oy = rect.top - box.top + (rect.height - H * s) / 2;
    const key = `${visible}:${ox}:${oy}:${s}`;
    if (key === layoutKey) return;
    layoutKey = key;
    input.style.display = visible ? 'block' : 'none';
    input.style.left = `${ox + INPUT.x * s}px`;
    input.style.top = `${oy + INPUT.y * s}px`;
    input.style.width = `${INPUT.w * s}px`;
    input.style.height = `${INPUT.h * s}px`;
    // Pod 16 px iOS při psaní přiblíží celou stránku.
    input.style.fontSize = `${Math.max(16, 16 * s)}px`;
  };

  const refreshSuggestions = (): void => {
    const q = foldText(input.value);
    if (!round || q.length < 2) {
      suggestions = [];
      return;
    }
    const tried = new Set(round.wrong.map(foldText));
    const scored = round.titles
      .map((title) => ({ title, f: foldText(title) }))
      .filter(({ f }) => f.includes(q) && !tried.has(f))
      .sort((a, b) => Number(!a.f.startsWith(q)) - Number(!b.f.startsWith(q)));
    suggestions = scored.slice(0, SUGGEST_MAX).map((s) => s.title);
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
    score = 0;
    attempts = [];
    input.value = '';
    suggestions = [];
    phase = { kind: 'play' };
  };

  const submit = async (): Promise<void> => {
    if (phase.kind !== 'play' || !session) return;
    const guess = input.value.trim();
    if (!foldText(guess)) {
      message = 'Napiš název.';
      ctx.audio.play('error');
      return;
    }
    phase = { kind: 'sending' };
    const result = await client.answer(session.sessionId, guess);
    if (destroyed) return;
    if (!result.ok) {
      phase = { kind: 'play' };
      message = result.error;
      ctx.audio.play('error');
      return;
    }
    lastAnswer = result.data;
    score = result.data.score;
    ctx.emit({ type: 'score', value: score });
    input.value = '';
    suggestions = [];
    message = '';
    const { reveal } = result.data;
    if (!reveal.roundOver) {
      round = result.data.round;
      message = 'Vedle. Přibyla nápověda.';
      ctx.audio.play('lose');
      phase = { kind: 'play' };
      input.focus();
      return;
    }
    attempts.push(reveal.correct ? reveal.attempt : 0);
    ctx.audio.play(reveal.correct ? 'win' : 'lose');
    input.blur();
    phase = { kind: 'reveal', reveal, next: result.data };
  };

  const advance = (): void => {
    if (phase.kind !== 'reveal') return;
    if (phase.next.done || !phase.next.round) {
      phase = { kind: 'over' };
      finish();
      return;
    }
    round = phase.next.round;
    phase = { kind: 'play' };
  };

  const finish = (): void => {
    if (!session || !lastAnswer) return;
    const summary = lastAnswer.summary as Summary | undefined;
    const max = summary?.max ?? attempts.length * 5;
    const squares = attempts
      .map((a) => (a > 0 ? `${'⬛'.repeat(a - 1)}🟩` : '⬛'.repeat(5)))
      .join(' ');
    ctx.emit({
      type: score > 0 ? 'win' : 'gameover',
      score,
      durationMs: Math.round((tick * 1000) / 60),
      stats: { body: score },
      shareText: shareText({ title: manifest.title.cs, day: session.day, result: `${score}/${max}`, squares, slug: manifest.slug }),
      submission: toSubmission(session, lastAnswer),
    });
  };

  const update = (): void => {
    tick++;
  };

  // --- Vykreslení ---

  const drawButton = (rect: Rect, label: string, primary: boolean, enabled = true): void => {
    const c = surface.ctx;
    c.fillStyle = primary && enabled ? ctx.theme.accent : ctx.theme.surface;
    roundRect(c, rect.x, rect.y, rect.w, rect.h, 10);
    c.fill();
    const color = primary && enabled ? paleta.noc : enabled ? ctx.theme.text : ctx.theme.textMuted;
    centerText(c, label, rect.x + rect.w / 2, rect.y + rect.h / 2 + 1, '700 18px system-ui, sans-serif', color);
  };

  const suggestRect = (i: number): Rect => ({ x: INPUT.x, y: SUGGEST_TOP + i * SUGGEST_H, w: INPUT.w, h: SUGGEST_H - 4 });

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

    centerText(c, 'Uhodni film, seriál nebo knihu', W / 2, 30, '700 20px system-ui, sans-serif', ctx.theme.text);
    c.font = '600 15px system-ui, sans-serif';
    c.textBaseline = 'middle';
    c.textAlign = 'left';
    c.fillStyle = ctx.theme.textMuted;
    const label = session.day === null ? `Kolo ${Math.min(round.index + 1, round.total)} z ${round.total}` : `Emojiflix #${session.day}`;
    c.fillText(label, 24, 62);
    c.textAlign = 'right';
    c.fillStyle = paleta.zelena;
    c.fillText(formatPoints(score), W - 24, 62);
    c.textAlign = 'left';

    // Karta s emoji.
    c.fillStyle = ctx.theme.surface;
    roundRect(c, CARD.x, CARD.y, CARD.w, CARD.h, 14);
    c.fill();
    const emoji = fitFont(c, round.emoji, CARD.w - 32, 1, [64, 56, 48, 40], '{s}px system-ui, sans-serif');
    centerText(c, emoji.lines[0] ?? round.emoji, W / 2, CARD.y + CARD.h / 2 - 8, emoji.font, ctx.theme.text);
    centerText(c, KIND_LABEL[round.kind] ?? round.kind, W / 2, CARD.y + CARD.h - 20, '700 14px system-ui, sans-serif', ctx.theme.textMuted);

    if (phase.kind === 'reveal' || phase.kind === 'over') {
      const reveal = phase.kind === 'reveal' ? phase.reveal : lastAnswer?.reveal;
      const answer = reveal?.answer;
      if (reveal && answer) {
        centerText(c, reveal.correct ? 'Správně!' : 'Tentokrát ne.', W / 2, 290, '800 26px system-ui, sans-serif', reveal.correct ? paleta.zelena : ctx.theme.text);
        const title = fitFont(c, answer.title, W - 48, 2, [26, 22, 20, 18]);
        title.lines.forEach((line, i) => centerText(c, line, W / 2, 340 + i * (title.size + 6), title.font, ctx.theme.text));
        const y = 340 + title.lines.length * (title.size + 6) + 6;
        centerText(c, `${answer.year} · ${answer.creator}`, W / 2, y, '500 16px system-ui, sans-serif', ctx.theme.textMuted);
        centerText(c, `+${formatPoints(reveal.points ?? 0)}`, W / 2, y + 36, '700 18px system-ui, sans-serif', paleta.zelena);
      }
      if (phase.kind === 'reveal') drawButton(NEXT_BUTTON, phase.next.done ? 'Výsledek' : 'Další hádanka', true);
    } else {
      // Nápovědy.
      round.hints.forEach((hint, i) => {
        const y = 262 + i * 32;
        c.font = '600 16px system-ui, sans-serif';
        c.textAlign = 'left';
        c.fillStyle = ctx.theme.textMuted;
        c.fillText(`${hint.label}:`, 32, y);
        const value = fitFont(c, hint.value, W - 144, 1, [17, 15, 14, 13]);
        c.font = value.font;
        c.fillStyle = ctx.theme.text;
        c.fillText(value.lines[0] ?? '', 120, y);
      });
      if (round.hints.length === 0) {
        centerText(c, 'Po každém omylu přibude nápověda.', W / 2, 290, '500 15px system-ui, sans-serif', ctx.theme.textMuted);
      }

      // Pokusy.
      const dotsY = 404;
      for (let i = 0; i < round.maxAttempts; i++) {
        const used = i < round.wrong.length;
        c.fillStyle = used ? paleta.oranzova : i === round.wrong.length ? ctx.theme.text : withAlpha(ctx.theme.text, 0.15);
        c.beginPath();
        c.arc(W / 2 - 2 * 22 + i * 22, dotsY, 7, 0, Math.PI * 2);
        c.fill();
      }
      if (message) centerText(c, message, W / 2, 432, '600 15px system-ui, sans-serif', paleta.oranzova);

      drawButton(SEND, phase.kind === 'sending' ? '…' : 'Tipnout', true, phase.kind === 'play');
      suggestions.forEach((title, i) => {
        const r = suggestRect(i);
        c.fillStyle = withAlpha(ctx.theme.text, 0.06);
        roundRect(c, r.x, r.y, r.w, r.h, 8);
        c.fill();
        const fit = fitFont(c, title, r.w - 24, 1, [16, 14, 13], '600 {s}px system-ui, sans-serif');
        c.font = fit.font;
        c.textAlign = 'left';
        c.fillStyle = ctx.theme.text;
        c.fillText(fit.lines[0] ?? title, r.x + 12, r.y + r.h / 2 + 1);
      });
    }

    const note = rankedNote(session);
    if (note && phase.kind !== 'play') centerText(c, note, W / 2, 740, '500 13px system-ui, sans-serif', ctx.theme.textMuted);
  };

  // --- Vstup ---

  const onPointerUp = (e: PointerEvent): void => {
    if (phase.kind === 'error') {
      void begin();
      return;
    }
    const p = surface.toLogical(e.clientX, e.clientY);
    if (phase.kind === 'reveal') {
      if (hit(NEXT_BUTTON, p.x, p.y)) advance();
      return;
    }
    if (phase.kind !== 'play') return;
    if (hit(SEND, p.x, p.y)) return void submit();
    const index = suggestions.findIndex((_, i) => hit(suggestRect(i), p.x, p.y));
    if (index >= 0) {
      input.value = suggestions[index]!;
      suggestions = [];
      input.focus();
    }
  };
  surface.canvas.addEventListener('pointerup', onPointerUp);

  const onInput = (): void => {
    message = '';
    refreshSuggestions();
  };
  const onInputKey = (e: KeyboardEvent): void => {
    if (e.key === 'Enter') {
      e.preventDefault();
      void submit();
    }
  };
  input.addEventListener('input', onInput);
  input.addEventListener('keydown', onInputKey);

  const onKeyDown = (e: KeyboardEvent): void => {
    if (e.ctrlKey || e.metaKey || e.altKey || isEditableTarget(e.target)) return;
    if (e.key !== 'Enter') return;
    e.preventDefault();
    if (phase.kind === 'error') void begin();
    else if (phase.kind === 'reveal') advance();
    else if (phase.kind === 'play') input.focus();
  };
  window.addEventListener('keydown', onKeyDown);

  const loop = createLoop(
    { update, render() { surface.begin(); draw(); placeInput(); } },
    { onAutoPause: () => ctx.emit({ type: 'paused' }) },
  );
  loop.start();
  void begin();
  ctx.emit({ type: 'ready' });
  ctx.emit({ type: 'started' });

  return {
    pause() {
      loop.pause();
      // Pauza kryje plátno překryvem portálu; pole by koukalo skrz.
      input.style.display = 'none';
      layoutKey = '';
    },
    resume: () => loop.resume(),
    destroy() {
      destroyed = true;
      loop.stop();
      window.removeEventListener('keydown', onKeyDown);
      input.removeEventListener('input', onInput);
      input.removeEventListener('keydown', onInputKey);
      input.remove();
      surface.canvas.removeEventListener('pointerup', onPointerUp);
      surface.destroy();
    },
  };
}

export const module_: GameModule = { manifest, mount, renderAttract, controlHints };
