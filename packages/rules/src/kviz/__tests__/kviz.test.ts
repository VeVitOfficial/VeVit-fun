import { describe, it, expect } from 'vitest';
import { foldText, missRatio, ratioScore, ratioSquare, shareText } from '../index.js';

describe('bodování podle poměru', () => {
  it('je souměrné: dvakrát víc i dvakrát míň je stejná chyba', () => {
    expect(missRatio(50, 100)).toBe(2);
    expect(missRatio(200, 100)).toBe(2);
    expect(ratioScore(50, 100)).toBe(ratioScore(200, 100));
  });

  it('dává 100 do 10 % a 0 od dvojnásobku', () => {
    expect(ratioScore(100, 100)).toBe(100);
    expect(ratioScore(109, 100)).toBe(100);
    expect(ratioScore(200, 100)).toBe(0);
    expect(ratioScore(1000, 100)).toBe(0);
  });

  it('mezi tím klesá', () => {
    const a = ratioScore(120, 100);
    const b = ratioScore(150, 100);
    expect(a).toBeGreaterThan(b);
    expect(a).toBeLessThan(100);
    expect(b).toBeGreaterThan(0);
  });

  it('nesmyslný tip nemá body', () => {
    expect(ratioScore(0, 100)).toBe(0);
    expect(ratioScore(Number.NaN, 100)).toBe(0);
    expect(ratioScore(-5, 100)).toBe(0);
  });

  it('barví čtverečky podle hranic', () => {
    expect(ratioSquare(105, 100)).toBe('🟩');
    expect(ratioSquare(120, 100)).toBe('🟨');
    expect(ratioSquare(140, 100)).toBe('🟧');
    expect(ratioSquare(300, 100)).toBe('⬛');
  });
});

describe('sdílení a text', () => {
  it('skládá řádek s číslem dne a odkazem', () => {
    expect(shareText({ title: 'Víc nebo míň', day: 12, result: '14 v řadě', slug: 'vic-min' }))
      .toBe('Víc nebo míň #12 · 14 v řadě\nvevit.fun/cs/vic-min');
  });

  it('volný režim nemá číslo dne', () => {
    expect(shareText({ title: 'Spojky', day: null, result: 'vyřešeno', squares: '🟩', slug: 'spojky' }))
      .toBe('Spojky · vyřešeno\n🟩\nvevit.fun/cs/spojky');
  });

  it('srovnává text bez diakritiky a interpunkce', () => {
    expect(foldText('Pelíšky')).toBe('pelisky');
    expect(foldText('  Pán prstenů: Společenstvo  ')).toBe('pan prstenu spolecenstvo');
    expect(foldText('Tom & Jerry')).toBe('tom a jerry');
  });
});
