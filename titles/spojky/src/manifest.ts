import type { GameManifest } from '@vevit-games/engine';

export const manifest: GameManifest = {
  slug: 'spojky',
  title: { cs: 'Spojky', en: 'Links' },
  tagline: {
    cs: 'Šestnáct slov, čtyři skupiny po čtyřech. Co je spojuje? Splést se smíš třikrát.',
    en: 'Sixteen words, four groups of four. What links them? You may slip three times.',
  },
  category: 'original',
  tags: ['slova', 'denní výzva', 'logika'],
  modes: [
    { id: 'denni', name: { cs: 'Denní výzva', en: 'Daily' }, ranked: true, scoring: 'high', unit: 'points' },
    { id: 'volny', name: { cs: 'Volná hra', en: 'Free play' }, ranked: false, scoring: 'high', unit: 'points' },
  ],
  players: { min: 1, max: 1, local: false, online: false },
  controls: { keyboard: true, touch: true, gamepad: false, mouse: true },
  aspect: { width: 480, height: 760 },
  orientation: 'portrait',
  avgSessionMin: 4,
  difficulty: 3,
  rulesVersion: 1,
};
