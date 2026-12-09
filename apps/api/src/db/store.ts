/**
 * Úložiště.
 *
 * Rozhraní je záměrně úzké: API nesmí skládat SQL ad hoc po celém kódu.
 * `MemoryStore` slouží pro vývoj a testy; produkční implementace nad
 * Postgresem se připojí, jakmile budou přístupové údaje (viz PLAN.md §6).
 */

export interface UserRecord {
  id: string;
  nickname: string;
  role: 'player' | 'moderator' | 'admin';
}

export interface RunRecord {
  id: string;
  userId: string | null;
  gameSlug: string;
  mode: string;
  seed: string;
  score: number;
  durationMs: number;
  status: 'pending' | 'validated' | 'rejected' | 'flagged';
  rejectReason?: string;
  createdAt: number;
  /** Poslední známá aktivita hráče v běhu (ms od epochy). */
  lastSeenAt?: number;
}

export interface LeaderboardRow {
  rank: number;
  nickname: string;
  score: number;
  userId: string;
}

export type Period = 'dnes' | 'tyden' | 'navzdy';

/**
 * Jak dlouho smí hráč v hodnoceném běhu nic neudělat. Pak se běh bere jako
 * prohraný: server ho uzavře bez skóre a bez XP.
 */
export const RUN_IDLE_MS = 20 * 60_000;

/** Kdy naposledy o běhu víme, že hráč hraje. */
export const lastActivity = (run: Pick<RunRecord, 'createdAt' | 'lastSeenAt'>): number =>
  run.lastSeenAt ?? run.createdAt;

// --- XP (D-021) ------------------------------------------------------------

/** Stav hráče, který čte výpočet XP uvnitř zámku (viz `awardXp`). */
export interface XpState {
  totalXp: number;
  /** Do kdy už je hráči započítán čas hraní (ms od epochy). */
  creditedUntil: number | null;
  /** Už nárokované jednorázové odměny (`first-play:…`, `daily-mode:…`). */
  claimed: ReadonlySet<string>;
}

/** Co se má zapsat po výpočtu XP za jeden běh. */
export interface XpGrant {
  raw: number;
  awarded: number;
  /** Rozpis pro účetní knihu. */
  details: Record<string, unknown>;
  /** Nové `creditedUntil`. */
  creditedUntil: number;
  /** Jednorázové odměny, které tímhle během hráč spotřeboval. */
  claims: string[];
}

export interface XpScope {
  runId: string;
  gameSlug: string;
  /** Den v Praze, `YYYY-MM-DD`. */
  day: string;
  /** Odkazy jednorázových odměn, které výpočet může potřebovat. */
  claimRefs: string[];
}

/**
 * Stav účtu na vevit.cz (`public.users` + `public.level_thresholds`).
 * Hráč přihlášený přes vevit.cz má jeden účet: XP a level ukazujeme z webu.
 */
export interface WebXp {
  xp: number;
  level: number;
  /** XP, od kterého level začíná. */
  floorXp: number;
  /** XP potřebné k dalšímu levelu; `null` na nejvyšším levelu. */
  nextXp: number | null;
}

export interface XpOutcome {
  /** Běh už XP dostal dřív — nic se nezměnilo. */
  duplicate: boolean;
  totalBefore: number;
  totalAfter: number;
  /** Jen u hráče z vevit.cz: stav webového účtu před a po. */
  web?: { before: WebXp; after: WebXp };
}

export interface XpSummary {
  totalXp: number;
  /** Co hráč dnes celkem dostal. */
  todayAwarded: number;
  /** Jen u hráče z vevit.cz. */
  web?: WebXp;
}

/**
 * Rozehraný kvíz (odhadovací hry, D-024). Odpovědi jsou jen tady na serveru;
 * klient dostává zadání kola a po tipu jeho vyhodnocení.
 */
export interface QuizSession {
  id: string;
  userId: string | null;
  gameSlug: string;
  mode: string;
  /** Den v Praze, `YYYY-MM-DD`. */
  day: string;
  /** Počítá se do žebříčku: první denní pokus přihlášeného hráče. */
  ranked: boolean;
  /** Kolik tipů už server přijal. Zápis kontroluje, že se mezitím nezměnil. */
  step: number;
  score: number;
  done: boolean;
  /** Stav hry i se správnými odpověďmi. Nikdy se neposílá klientovi. */
  state: unknown;
  /** Běh pro XP; jen u přihlášeného hráče. */
  runId: string | null;
  createdAt: number;
}

/** Jak dlouho jde rozehraný kvíz dohrát. Starší se smažou. */
export const QUIZ_TTL_MS = 24 * 3_600_000;

export interface Store {
  getUserBySession(tokenHash: string): Promise<UserRecord | null>;
  /** Založí nebo aktualizuje hráče (přihlášení). */
  upsertUser(user: UserRecord): Promise<void>;
  createSession(tokenHash: string, userId: string, expiresAt: number): Promise<void>;
  createRun(run: Omit<RunRecord, 'createdAt'>): Promise<void>;
  getRun(id: string): Promise<RunRecord | null>;
  finishRun(id: string, patch: Pick<RunRecord, 'score' | 'durationMs' | 'status' | 'rejectReason'>): Promise<void>;
  /**
   * Počet čekajících běhů hráče v dané hře — brání hromadění seedů.
   * Běhy bez aktivity déle než `RUN_IDLE_MS` se nepočítají (prohrané).
   */
  countPendingRuns(userId: string, gameSlug: string, mode: string): Promise<number>;
  /** Hráč v běhu něco dělá — posune hranici nečinnosti. Cizí nebo uzavřený běh se nedotkne. */
  touchRun(id: string, userId: string, at: number): Promise<boolean>;
  /** Opuštěný běh uzavře, aby hráč mohl začít nový. Cizí běh se nedotkne. */
  abandonRun(id: string, userId: string): Promise<boolean>;
  leaderboard(gameSlug: string, mode: string, period: Period, limit: number): Promise<LeaderboardRow[]>;
  recordLeaderboardEntry(gameSlug: string, mode: string, userId: string, nickname: string, score: number, scoring: 'high' | 'low'): Promise<void>;
  /** Odpověď denní slovní hry. Nikdy se neposílá klientovi. */
  dailyAnswer(gameSlug: string, date: string): Promise<string | null>;
  setDailyAnswer(gameSlug: string, date: string, answer: string): Promise<void>;

  /**
   * Připíše XP za běh. Celé běží pod zámkem hráče (v Postgresu transakce
   * s `for update`), aby dva souběžné odeslání nemohly oba číst starý stav
   * denního stropu. `decide` vidí stav a vrátí, co zapsat (nebo `null`,
   * když běh XP nedává).
   */
  awardXp(userId: string, scope: XpScope, decide: (state: XpState) => XpGrant | null): Promise<XpOutcome>;
  xpSummary(userId: string, day: string): Promise<XpSummary>;

  /**
   * Založí kvíz. Vrátí `false`, když jde o hodnocený (`ranked`) pokus a hráč
   * už dnes v téhle hře hodnocený pokus má — pak ho volající založí jako
   * nehodnocený.
   */
  createQuizSession(session: QuizSession): Promise<boolean>;
  getQuizSession(id: string): Promise<QuizSession | null>;
  /**
   * Uloží nový stav, jen když je v úložišti pořád krok `expectedStep`.
   * Dva souběžné tipy na stejné kolo tak neprojdou oba.
   */
  saveQuizSession(session: QuizSession, expectedStep: number): Promise<boolean>;
}

interface BoardEntry {
  userId: string;
  nickname: string;
  score: number;
  at: number;
}

interface MemoryXp {
  totalXp: number;
  creditedUntil: number | null;
  /** `den:hra` → počitadla */
  daily: Map<string, { raw: number; awarded: number }>;
  claims: Set<string>;
  runs: Set<string>;
}

export function createMemoryStore(): Store {
  const sessions = new Map<string, UserRecord>();
  const users = new Map<string, UserRecord>();
  const xp = new Map<string, MemoryXp>();
  const runs = new Map<string, RunRecord>();
  const boards = new Map<string, BoardEntry[]>();
  const answers = new Map<string, string>();
  const quizzes = new Map<string, QuizSession>();
  const rankedQuizzes = new Set<string>();

  const boardKey = (slug: string, mode: string): string => `${slug}:${mode}`;

  const withinPeriod = (at: number, period: Period): boolean => {
    if (period === 'navzdy') return true;
    const day = 86_400_000;
    const age = Date.now() - at;
    return period === 'dnes' ? age < day : age < 7 * day;
  };

  return {
    async getUserBySession(tokenHash) {
      return sessions.get(tokenHash) ?? null;
    },

    async upsertUser(user) {
      users.set(user.id, user);
    },

    async createSession(tokenHash, userId, expiresAt) {
      const user = users.get(userId);
      if (!user || expiresAt <= Date.now()) return;
      sessions.set(tokenHash, user);
    },

    async createRun(run) {
      runs.set(run.id, { ...run, createdAt: Date.now() });
    },

    async getRun(id) {
      return runs.get(id) ?? null;
    },

    async finishRun(id, patch) {
      const run = runs.get(id);
      if (run) Object.assign(run, patch);
    },

    async countPendingRuns(userId, gameSlug, mode) {
      let count = 0;
      for (const run of runs.values()) {
        if (
          run.userId === userId && run.gameSlug === gameSlug && run.mode === mode
          && run.status === 'pending' && Date.now() - lastActivity(run) < RUN_IDLE_MS
        ) {
          count++;
        }
      }
      return count;
    },

    async touchRun(id, userId, at) {
      const run = runs.get(id);
      if (!run || run.userId !== userId || run.status !== 'pending') return false;
      run.lastSeenAt = Math.max(run.lastSeenAt ?? 0, at);
      return true;
    },

    async abandonRun(id, userId) {
      const run = runs.get(id);
      if (!run || run.userId !== userId || run.status !== 'pending') return false;
      run.status = 'rejected';
      run.rejectReason = 'Opuštěný běh.';
      return true;
    },

    async leaderboard(gameSlug, mode, period, limit) {
      const entries = (boards.get(boardKey(gameSlug, mode)) ?? [])
        .filter((entry) => withinPeriod(entry.at, period));

      // Jeden zápis na hráče — v žebříčku se neopakuje.
      const best = new Map<string, BoardEntry>();
      for (const entry of entries) {
        const current = best.get(entry.userId);
        if (!current || entry.score > current.score) best.set(entry.userId, entry);
      }

      return [...best.values()]
        .sort((a, b) => b.score - a.score)
        .slice(0, limit)
        .map((entry, index) => ({
          rank: index + 1,
          nickname: entry.nickname,
          score: entry.score,
          userId: entry.userId,
        }));
    },

    async recordLeaderboardEntry(gameSlug, mode, userId, nickname, score) {
      const key = boardKey(gameSlug, mode);
      const list = boards.get(key) ?? [];
      list.push({ userId, nickname, score, at: Date.now() });
      boards.set(key, list);
    },

    async dailyAnswer(gameSlug, date) {
      return answers.get(`${gameSlug}:${date}`) ?? null;
    },

    async setDailyAnswer(gameSlug, date, answer) {
      answers.set(`${gameSlug}:${date}`, answer);
    },

    async awardXp(userId, scope, decide) {
      const account = xp.get(userId) ?? {
        totalXp: 0, creditedUntil: null, daily: new Map(), claims: new Set(), runs: new Set(),
      };
      xp.set(userId, account);
      if (account.runs.has(scope.runId)) {
        return { duplicate: true, totalBefore: account.totalXp, totalAfter: account.totalXp };
      }

      const gameKey = `${scope.day}:${scope.gameSlug}`;
      const today = account.daily.get(gameKey) ?? { raw: 0, awarded: 0 };

      const grant = decide({
        totalXp: account.totalXp,
        creditedUntil: account.creditedUntil,
        claimed: new Set(scope.claimRefs.filter((ref) => account.claims.has(ref))),
      });
      const before = account.totalXp;
      if (!grant) return { duplicate: false, totalBefore: before, totalAfter: before };

      today.raw += grant.raw;
      today.awarded += grant.awarded;
      account.daily.set(gameKey, today);
      account.totalXp += grant.awarded;
      account.creditedUntil = Math.max(account.creditedUntil ?? 0, grant.creditedUntil);
      for (const claim of grant.claims) account.claims.add(claim);
      account.runs.add(scope.runId);
      return { duplicate: false, totalBefore: before, totalAfter: account.totalXp };
    },

    async xpSummary(userId, day) {
      const account = xp.get(userId);
      if (!account) return { totalXp: 0, todayAwarded: 0 };
      let awarded = 0;
      for (const [key, row] of account.daily) {
        if (key.startsWith(`${day}:`)) awarded += row.awarded;
      }
      return { totalXp: account.totalXp, todayAwarded: awarded };
    },

    async createQuizSession(session) {
      if (session.ranked) {
        const key = `${session.userId}:${session.gameSlug}:${session.day}`;
        if (rankedQuizzes.has(key)) return false;
        rankedQuizzes.add(key);
      }
      // Kopie: volající si objekt dál mění a nesmí tím obejít `saveQuizSession`.
      quizzes.set(session.id, structuredClone(session));
      for (const [id, old] of quizzes) {
        if (Date.now() - old.createdAt > QUIZ_TTL_MS) quizzes.delete(id);
      }
      return true;
    },

    async getQuizSession(id) {
      const session = quizzes.get(id);
      return session ? structuredClone(session) : null;
    },

    async saveQuizSession(session, expectedStep) {
      const current = quizzes.get(session.id);
      if (!current || current.step !== expectedStep) return false;
      quizzes.set(session.id, structuredClone(session));
      return true;
    },
  };
}
