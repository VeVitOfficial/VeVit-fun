import type { SubmitResponse } from '@vevit-games/engine';

export interface ResultScreenProps {
  open: boolean;
  title: string;
  score: number;
  /** Jednotka určuje formátování — čas se ukazuje jako mm:ss.ms. */
  unit?: 'points' | 'ms' | 'moves' | 'lines';
  personalBest: number | null;
  isNewBest: boolean;
  submission?: SubmitResponse | null;
  /** Sdílený text (u denních her emoji mřížka bez spoilerů). */
  shareText?: string;
  stats?: { label: string; value: string }[];
  onRestart(): void;
  onLeave(): void;
}

export function formatScore(value: number, unit: ResultScreenProps['unit'] = 'points'): string {
  if (unit === 'ms') {
    const minutes = Math.floor(value / 60000);
    const seconds = Math.floor((value % 60000) / 1000);
    const millis = Math.floor((value % 1000) / 10);
    return `${minutes}:${String(seconds).padStart(2, '0')}.${String(millis).padStart(2, '0')}`;
  }
  return value.toLocaleString('cs-CZ');
}

function XpBlock({ xp }: { xp: NonNullable<SubmitResponse['xp']> }): JSX.Element {
  const percent = Math.round(xp.fraction * 100);
  return (
    <div className="vysledek__xp" aria-label="Zkušenosti">
      <p className="vysledek__xp-hlavni tabular">
        {xp.awarded > 0 ? `+${xp.awarded.toLocaleString('cs-CZ')} XP` : '0 XP'}
        <span> · Level {xp.level}</span>
      </p>
      {xp.leveledUp && <p className="vysledek__xp-level">Nový level: {xp.level}!</p>}
      <div className="vysledek__xp-pruh" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent}>
        <div style={{ width: `${percent}%` }} />
      </div>
      <p className="vysledek__xp-pod tabular">
        {xp.maxed
          ? 'Nejvyšší level'
          : `${xp.xpIntoLevel.toLocaleString('cs-CZ')} / ${xp.xpForNext.toLocaleString('cs-CZ')} XP do dalšího levelu`}
      </p>
      {(xp.bonuses.firstPlay > 0 || xp.bonuses.dailyMode > 0) && (
        <p className="vysledek__xp-pod">
          {xp.bonuses.firstPlay > 0 && `První hra: +${xp.bonuses.firstPlay} XP `}
          {xp.bonuses.dailyMode > 0 && `Denní výzva: +${xp.bonuses.dailyMode} XP`}
        </p>
      )}
      {xp.awarded === 0 && xp.reason === 'kratky-beh' && (
        <p className="vysledek__xp-pod">Krátká partie XP nedává.</p>
      )}
    </div>
  );
}

export function ResultScreen({
  open, title, score, unit = 'points', personalBest, isNewBest,
  submission, shareText, stats = [], onRestart, onLeave,
}: ResultScreenProps): JSX.Element | null {
  if (!open) return null;

  const share = async (): Promise<void> => {
    if (!shareText) return;
    // Web Share API má jen část prohlížečů; jinde zkopírujeme do schránky.
    if (navigator.share) {
      try {
        await navigator.share({ text: shareText });
        return;
      } catch {
        // Hráč sdílení zrušil — schránka je pořád v pořádku jako záloha.
      }
    }
    await navigator.clipboard?.writeText(shareText);
  };

  return (
    <div className="prekryv" role="dialog" aria-modal="true" aria-label={title}>
      <div className="prekryv__panel vysledek">
        <h2 className="prekryv__nazev">{title}</h2>

        <p className="vysledek__skore tabular">{formatScore(score, unit)}</p>

        {isNewBest ? (
          <p className="vysledek__rekord">Nový osobní rekord</p>
        ) : personalBest != null ? (
          <p className="vysledek__rekord vysledek__rekord--tichy tabular">
            Tvůj rekord: {formatScore(personalBest, unit)}
          </p>
        ) : null}

        {submission?.accepted && submission.rank != null && (
          <p className="vysledek__poradi tabular">
            {submission.rank}. místo v dnešním žebříčku
          </p>
        )}
        {submission && !submission.accepted && (
          <p className="vysledek__chyba">
            Skóre se nepodařilo zapsat. {submission.reason ?? 'Zkus to znovu.'}
          </p>
        )}

        {submission?.xp && <XpBlock xp={submission.xp} />}

        {stats.length > 0 && (
          <dl className="vysledek__statistiky">
            {stats.map((stat) => (
              <div key={stat.label}>
                <dt>{stat.label}</dt>
                <dd className="tabular">{stat.value}</dd>
              </div>
            ))}
          </dl>
        )}

        <div className="prekryv__akce">
          <button type="button" className="tlacitko tlacitko--hlavni" onClick={onRestart}>
            Hrát znovu
          </button>
          {shareText && (
            <button type="button" className="tlacitko" onClick={() => void share()}>
              Sdílet výsledek
            </button>
          )}
          <button type="button" className="tlacitko tlacitko--tiche" onClick={onLeave}>
            Zpátky na hry
          </button>
        </div>
      </div>
    </div>
  );
}
