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
  /**
   * One line per row, names truncated, tight padding, and the font taken from the parent.
   * For the TV board, where a table has a fixed slice of the screen and a row that wraps
   * onto two lines pushes the last entry out of sight.
   */
  readonly compact?: boolean;
}

/**
 * One group table (UI_SPEC.md section 1).
 *
 * Qualifier marks only become solid once the group is finalized; before that they are
 * styled as provisional, because group positions do not resolve until an admin finalizes
 * (FR-RES-4) and a spectator should not be told something the bracket does not yet
 * believe.
 */
export function StandingsTable({ rows, entryNames, qualified, provisional, playingNow, compact }: Props) {
  const t = useT();
  const dense = compact === true;
  const headPad = dense ? 'py-[0.4em]' : 'py-2';

  return (
    <table
      className={`w-full border-separate border-spacing-0 ${
        dense ? 'table-fixed text-[1em]' : 'text-[clamp(0.8rem,2.1vw,1rem)]'
      }`}
    >
      <thead>
        <tr className="text-left text-[0.7em] uppercase tracking-[0.12em] text-muted">
          <th scope="col" className={`border-b border-line px-2 ${headPad} font-semibold ${dense ? 'w-[2.4em]' : ''}`}>#</th>
          <th scope="col" className={`border-b border-line px-2 ${headPad} font-semibold`}>{t('standings.entry')}</th>
          <th scope="col" className={`border-b border-line px-1 ${headPad} text-right font-semibold ${dense ? 'w-[2em]' : ''}`}>{t('standings.won')}</th>
          <th scope="col" className={`border-b border-line px-1 ${headPad} text-right font-semibold ${dense ? 'w-[2em]' : ''}`}>{t('standings.lost')}</th>
          <th scope="col" className={`border-b border-line ${headPad} pl-1 pr-2 text-right font-semibold ${dense ? 'w-[3.4em]' : ''}`}>{t('standings.diff')}</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => {
          const isQualified = qualified?.has(row.entryId) ?? false;
          const isPlaying = playingNow?.has(row.entryId) ?? false;
          // Borders go on the cells: a table using border-separate ignores row borders.
          const cell = dense ? 'border-b border-line py-[0.45em]' : 'border-b border-line py-2.5';
          return (
            <tr
              key={row.entryId}
              className={`transition-colors ${
                isPlaying ? 'bg-live/10' : isQualified ? 'bg-ok/10' : 'hover:bg-surface/70'
              }`}
            >
              <td
                className={`${cell} border-l-4 px-2 tabular-nums ${
                  isQualified ? 'border-l-ok font-extrabold text-ok' : 'border-l-transparent text-muted'
                }`}
              >
                {row.rank}
              </td>
              <td className={`${cell} px-2 ${dense ? 'truncate' : ''}`}>
                {/* The same blinking dot as the court card, so "who is on court" reads
                    the same way wherever it appears. */}
                {isPlaying && (
                  <span
                    className="live-dot mr-1.5 inline-block size-2 rounded-full align-middle"
                    title={t('standings.playingNow')}
                  />
                )}
                <span className="font-semibold">
                  {entryNames.get(row.entryId) ?? row.entryId}
                </span>
                {isQualified && (
                  <span
                    className={`ml-2 rounded border px-1.5 py-0.5 text-[0.65rem] font-extrabold tracking-wide ${
                      provisional === true
                        ? 'border-line text-muted'
                        : 'border-ok/60 bg-ok/15 text-ok'
                    }`}
                    title={provisional === true ? t('standings.provisional') : undefined}
                  >
                    Q
                  </span>
                )}
                {row.tied && !dense && (
                  <span className="ml-2 text-xs text-muted">{t('standings.tied')}</span>
                )}
              </td>
              <td className={`${cell} px-1 text-right tabular-nums`}>{row.won}</td>
              <td className={`${cell} px-1 text-right tabular-nums`}>{row.lost}</td>
              <td className={`${cell} pl-1 pr-2 text-right font-semibold tabular-nums ${
                row.pointDifference > 0
                  ? 'text-ok'
                  : row.pointDifference < 0
                    ? 'text-danger'
                    : 'text-muted'
              }`}>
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
