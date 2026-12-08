/** Konfigurace API. Tajemství jen z prostředí, nikdy z repa. */

function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Chybí povinná proměnná prostředí ${name}.`);
  return value;
}

const isProduction = process.env.NODE_ENV === 'production';

export const config = {
  port: Number(process.env.PORT ?? 3001),
  isProduction,

  // V produkci musí databáze být: paměťové úložiště by tiše zahazovalo
  // hráče i XP při každém restartu funkce.
  databaseUrl: isProduction ? required('DATABASE_URL') : (process.env.DATABASE_URL ?? ''),
  /** Velikost poolu. Na Vercelu má každá instance funkce vlastní, proto malá. */
  databasePoolMax: Number(process.env.DATABASE_POOL_MAX ?? (process.env.VERCEL ? 2 : 10)),
  schema: process.env.DATABASE_SCHEMA ?? 'games',
  redisUrl: process.env.REDIS_URL ?? '',

  authProvider: (process.env.AUTH_PROVIDER ?? 'local') as 'local' | 'vevit-sso',
  // V produkci se na výchozí hodnotu nespoléháme — chybějící tajemství
  // musí shodit start, ne tiše oslabit podpisy.
  sessionSecret: isProduction ? required('SESSION_SECRET') : (process.env.SESSION_SECRET ?? 'vyvojove-tajemstvi'),
  sessionCookie: process.env.SESSION_COOKIE ?? '__Host-vvfsession',
  ssoStateCookie: '__Host-vvfstate',
  /** Sdílené tajemství s vevit.cz: jím se podepisují přihlašovací tickety. */
  ssoSecret: process.env.GAMES_SSO_SECRET ?? '',
  /** Kde vevit.cz vydává tickety. */
  ssoIssuerUrl: process.env.GAMES_SSO_ISSUER_URL ?? 'https://www.vevit.cz/account/api/games-sso',
  /** Kam se hráč vrátí po přihlášení. */
  portalUrl: process.env.PORTAL_URL ?? '/',
  sessionTtlDays: Number(process.env.SESSION_TTL_DAYS ?? 30),

  rtTicketSecret: isProduction ? required('RT_TICKET_SECRET') : (process.env.RT_TICKET_SECRET ?? 'vyvojovy-ticket'),
  rtTicketTtlSeconds: 60,
  rtAllowedOrigins: (process.env.RT_ALLOWED_ORIGINS ?? 'http://localhost:5173').split(','),

  /** Sdílené tajemství, když portál běží za cizím reverse proxy (D-002). */
  originKey: process.env.ORIGIN_KEY ?? '',

  timezone: 'Europe/Prague',
} as const;
