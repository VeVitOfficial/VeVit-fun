import type { GameManifest } from '@vevit-games/engine';

export const manifest: GameManifest = {
  slug: 'emojiflix',
  title: { cs: 'Emojiflix', en: 'Emojiflix' },
  tagline: {
    cs: 'Film, seriál nebo kniha v pár emoji. Pět pokusů, po každém omylu nápověda.',
    en: 'A film, series or book in a few emoji. Five tries, a hint after every miss.',
  },
  category: 'original',
  tags: ['filmy', 'knihy', 'denní výzva'],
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
