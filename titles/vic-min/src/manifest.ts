import type { GameManifest } from '@vevit-games/engine';

export const manifest: GameManifest = {
  slug: 'vic-min',
  title: { cs: 'Víc nebo míň', en: 'More or Less' },
  tagline: {
    cs: 'Dvě obce nebo dva státy. Která má víc obyvatel? Série končí první chybou.',
    en: 'Two towns or two countries. Which has more people? One mistake ends the streak.',
  },
  category: 'original',
  tags: ['odhad', 'denní výzva', 'zeměpis', 'série'],
  modes: [
    { id: 'denni', name: { cs: 'Denní výzva', en: 'Daily' }, ranked: true, scoring: 'high', unit: 'points' },
    { id: 'volny', name: { cs: 'Volná hra', en: 'Free play' }, ranked: false, scoring: 'high', unit: 'points' },
  ],
  players: { min: 1, max: 1, local: false, online: false },
  controls: { keyboard: true, touch: true, gamepad: false, mouse: true },
  aspect: { width: 480, height: 760 },
  orientation: 'portrait',
  avgSessionMin: 2,
  difficulty: 1,
  rulesVersion: 1,
};
