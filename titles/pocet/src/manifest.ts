import type { GameManifest } from '@vevit-games/engine';

export const manifest: GameManifest = {
  slug: 'pocet',
  title: { cs: 'Kolik jich je', en: 'How Many' },
  tagline: {
    cs: 'Obrázek plný tvarů na pět sekund. Kolik jich bylo? Pět kol, každé až za 100 bodů.',
    en: 'A picture full of shapes for five seconds. How many were there? Five rounds, up to 100 points each.',
  },
  category: 'original',
  tags: ['odhad', 'denní výzva', 'postřeh'],
  modes: [
    { id: 'denni', name: { cs: 'Denní výzva', en: 'Daily' }, ranked: true, scoring: 'high', unit: 'points' },
    { id: 'volny', name: { cs: 'Volná hra', en: 'Free play' }, ranked: false, scoring: 'high', unit: 'points' },
  ],
  players: { min: 1, max: 1, local: false, online: false },
  controls: { keyboard: true, touch: true, gamepad: false, mouse: true },
  aspect: { width: 480, height: 760 },
  orientation: 'portrait',
  avgSessionMin: 2,
  difficulty: 2,
  rulesVersion: 1,
};
