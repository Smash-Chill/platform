import type { StandingsRow } from '@snc/engine';
import { useT } from '../i18n/index.tsx';

interface Props {
  readonly rows: readonly StandingsRow[];
  readonly entryNames: ReadonlyMap<string, string>;
  /** Entries that have qualified, marked only once the group is finalized. */
  readonly qualified?: ReadonlySet<string>;
  /** True before finalization, when a Q mark is a guess rather than a fact. */
  readonly provisional?: boolean;
  /** Entries on court right now, marked with the blinking red dot. */
  readonly playingNow?: ReadonlySet<string>;
}

/**
 * One group table (UI_SPEC.md section 1).
 *
 * Qualifier marks only become solid once the group is finalized; before that they are
 * styled as provisional, because group positions do not resolve until an admin finalizes
 * (FR-RES-4) and a spectator should not be told something the bracket does not yet
 * believe.
 */
export function StandingsTable({ rows, entryNames, qualified, provisional, playingNow }: Props) {
  const t = useT();

  return (
    <table className="w-full border-collapse text-[clamp(0.85rem,2.4vw,1rem)]">
      <thead>
        <tr className="border-b border-line text-left text-muted">
          <th scope="col" className="py-2 pr-2 font-medium">#</th>
          <th scope="col" className="py-2 pr-2 font-medium">{t('standings.entry')}</th>
          <th scope="col" className="py-2 px-1 text-right font-medium">{t('standings.won')}</th>
          <th scope="col" className="py-2 px-1 text-right font-medium">{t('standings.lost')}</th>
          <th scope="col" className="py-2 pl-1 text-right font-medium">{t('standings.diff')}</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => {
          const isQualified = qualified?.has(row.entryId) ?? false;
          const isPlaying = playingNow?.has(row.entryId) ?? false;
          return (
            <tr
              key={row.entryId}
              className={`border-b border-line ${isPlaying ? 'bg-live/5' : ''}`}
            >
              <td className="py-2 pr-2 tabular-nums text-muted">{row.rank}</td>
              <td className="py-2 pr-2">
                {/* The same blinking dot as the court card, so "who is on court" reads
                    the same way wherever it appears. */}
                {isPlaying && (
                  <span
                    className="live-dot mr-1.5 inline-block size-2 rounded-full align-middle"
                    title={t('standings.playingNow')}
                  />
                )}
                <span className="font-medium">
                  {entryNames.get(row.entryId) ?? row.entryId}
                </span>
                {isQualified && (
                  <span
                    className={`ml-2 rounded px-1.5 py-0.5 text-xs font-semibold ${
                      provisional === true
                        ? 'border border-line text-muted'
                        : 'bg-ok/15 text-ok'
                    }`}
                    title={provisional === true ? t('standings.provisional') : undefined}
                  >
                    Q
                  </span>
                )}
                {row.tied && (
                  <span className="ml-2 text-xs text-muted">{t('standings.tied')}</span>
                )}
              </td>
              <td className="py-2 px-1 text-right tabular-nums">{row.won}</td>
              <td className="py-2 px-1 text-right tabular-nums">{row.lost}</td>
              <td className="py-2 pl-1 text-right tabular-nums">
                {row.pointDifference > 0 ? `+${String(row.pointDifference)}` : row.pointDifference}
              </td>
            </tr>
          );
        })}
        {rows.length === 0 && (
          <tr>
            <td colSpan={5} className="py-4 text-center text-muted">
              {t('standings.empty')}
            </td>
          </tr>
        )}
      </tbody>
    </table>
  );
}
