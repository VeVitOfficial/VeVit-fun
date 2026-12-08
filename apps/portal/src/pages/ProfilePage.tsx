import { useEffect, useMemo, useState } from 'react';
import { categoryColors } from '@vevit-games/ui';
import { badgeStates, unlockedCount, BADGES } from '../lib/badges.js';
import { currentStreak, bestStreak, progressToday } from '../lib/daily.js';
import { loadFavorites, loadRecent } from '../lib/settings.js';
import { bySlug } from '../lib/catalog.js';
import type { I18n } from '../lib/i18n.js';
import { devLogin, fetchXpMe, type XpMe } from '../lib/api.js';

/**
 * Profil hráče.
 *
 * Zatím čistě z lokálního stavu — přihlášení a serverový profil přijdou
 * s multiplayerem. Rozložení i výpočty zůstanou stejné, jen se stav načte
 * odjinud.
 */
function XpCard({ i18n }: { i18n: I18n }): JSX.Element {
  const [xp, setXp] = useState<XpMe | null | undefined>(undefined);
  const [nickname, setNickname] = useState('');

  const load = (): void => { void fetchXpMe().then(setXp); };
  useEffect(load, []);

  if (xp === undefined) return <section className="xp-karta" aria-busy="true" />;

  if (xp === null) {
    return (
      <section className="xp-karta">
        <p className="xp-karta__dnes">{i18n.t('xp.guest')}</p>
        {!import.meta.env.DEV && (
          <a className="tlacitko" href={'/api/auth/sso/start'}>
            {i18n.t('xp.login')}
          </a>
        )}
        {import.meta.env.DEV && (
          <form
            onSubmit={(event) => {
              event.preventDefault();
              void devLogin(nickname).then((ok) => { if (ok) load(); });
            }}
          >
            <input
              value={nickname}
              onChange={(event) => setNickname(event.target.value)}
              placeholder={i18n.t('xp.nickname')}
              aria-label={i18n.t('xp.nickname')}
            />
            <button type="submit" className="tlacitko">{i18n.t('xp.devLogin')}</button>
          </form>
        )}
      </section>
    );
  }

  const number = (value: number): string => value.toLocaleString(i18n.locale === 'cs' ? 'cs-CZ' : 'en-US');
  return (
    <section className="xp-karta">
      <div className="xp-karta__hlava">
        <span className="xp-karta__level tabular">{i18n.t('xp.level', { level: xp.level })}</span>
        <span className="profil__popisek tabular">{i18n.t('xp.total', { xp: number(xp.total) })}</span>
      </div>
      <div
        className="xp-karta__pruh"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(xp.fraction * 100)}
      >
        <div style={{ width: `${Math.round(xp.fraction * 100)}%` }} />
      </div>
      <p className="xp-karta__dnes tabular">
        {xp.maxed
          ? i18n.t('xp.maxed')
          : i18n.t('xp.toNext', { have: number(xp.xpIntoLevel), need: number(xp.xpForNext) })}
        {' · '}
        {i18n.t('xp.today', { awarded: number(xp.today.awarded) })}
      </p>
    </section>
  );
}

export function ProfilePage({ i18n }: { i18n: I18n }): JSX.Element {
  const badges = useMemo(() => badgeStates(), []);
  const unlocked = useMemo(() => unlockedCount(), []);
  const streak = useMemo(() => currentStreak(), []);
  const best = useMemo(() => bestStreak(), []);
  const progress = useMemo(() => progressToday(), []);
  const favorites = useMemo(() => loadFavorites(), []);
  const recent = useMemo(() => loadRecent(), []);

  const globalBadges = badges.filter((badge) => badge.scope === 'global');
  const gameBadges = badges.filter((badge) => badge.scope === 'game');

  return (
    <div className="profil">
      <h1>{i18n.t('profile.title')}</h1>
      <p className="profil__poznamka">{i18n.t('profile.localOnly')}</p>

      <XpCard i18n={i18n} />

      <section className="profil__prehled">
        <div>
          <span className="profil__cislo tabular">{streak}</span>
          <span className="profil__popisek">{i18n.t('home.streak')}</span>
        </div>
        <div>
          <span className="profil__cislo tabular">{best}</span>
          <span className="profil__popisek">{i18n.t('profile.bestStreak')}</span>
        </div>
        <div>
          <span className="profil__cislo tabular">{progress.done}/{progress.total}</span>
          <span className="profil__popisek">{i18n.t('profile.todayDone')}</span>
        </div>
        <div>
          <span className="profil__cislo tabular">{unlocked}/{BADGES.length}</span>
          <span className="profil__popisek">{i18n.t('profile.badges')}</span>
        </div>
      </section>

      {recent.length > 0 && (
        <section>
          <h2>{i18n.t('home.recent')}</h2>
          <ul className="profil__hry">
            {recent.map((slug) => {
              const entry = bySlug(slug);
              if (!entry) return null;
              return (
                <li key={slug} style={{ ['--akcent' as string]: categoryColors[entry.manifest.category] }}>
                  <a href={`/${i18n.locale}/${slug}`}>{entry.manifest.title[i18n.locale]}</a>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {favorites.length > 0 && (
        <section>
          <h2>{i18n.t('home.favorites')}</h2>
          <ul className="profil__hry">
            {favorites.map((slug) => {
              const entry = bySlug(slug);
              if (!entry) return null;
              return (
                <li key={slug} style={{ ['--akcent' as string]: categoryColors[entry.manifest.category] }}>
                  <a href={`/${i18n.locale}/${slug}`}>{entry.manifest.title[i18n.locale]}</a>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      <section>
        <h2>{i18n.t('profile.globalBadges')}</h2>
        <ul className="odznaky">
          {globalBadges.map((badge) => (
            <li key={badge.id} className={badge.unlocked ? 'je-ziskany' : ''}>
              <span className="odznaky__znak" aria-hidden="true">
                {badge.unlocked ? '★' : badge.hidden ? '?' : '☆'}
              </span>
              <span className="odznaky__text">
                <strong>
                  {badge.hidden && !badge.unlocked ? i18n.t('profile.hiddenBadge') : badge.title}
                </strong>
                <small>
                  {badge.hidden && !badge.unlocked
                    ? i18n.t('profile.hiddenBadgeHelp')
                    : badge.description}
                </small>
              </span>
            </li>
          ))}
        </ul>
      </section>

      <section>
        <h2>{i18n.t('profile.gameBadges')}</h2>
        <ul className="odznaky">
          {gameBadges.map((badge) => {
            const entry = badge.game ? bySlug(badge.game) : undefined;
            return (
              <li key={badge.id} className={badge.unlocked ? 'je-ziskany' : ''}>
                <span className="odznaky__znak" aria-hidden="true">{badge.unlocked ? '★' : '☆'}</span>
                <span className="odznaky__text">
                  <strong>{badge.title}</strong>
                  <small>
                    {entry ? `${entry.manifest.title[i18n.locale]} — ` : ''}
                    {badge.description}
                  </small>
                </span>
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
}
