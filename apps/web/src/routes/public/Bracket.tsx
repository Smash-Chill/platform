import { useMemo } from 'react';
import { Link, useParams } from 'react-router';
import { usePublicTournament } from '../../hooks/usePublicTournament.ts';
import { useT } from '../../i18n/index.tsx';

/**
 * Knockout bracket (P5.3, UI_SPEC.md section 1).
 *
 * Rounds run left to right on a wide screen and stack by round on a phone, which is one
 * auto-fit grid rather than two layouts. Pending slots show their labels, so the bracket
 * is readable from draw lock onward instead of appearing empty until results arrive
 * (D-06).
 */
export function Bracket() {
  const t = useT();
  const { tid = '', cid = '' } = useParams();
  const data = usePublicTournament(tid);

  const rounds = useMemo(() => {
    const knockout = data.matches.filter(
      (match) => match.data.categoryId === cid && match.data.groupId === '',
    );
    // The third-place match plays in the same round as the final, so grouping by round
    // alone listed it under "Final" as if there were two finals. It is the one match whose
    // slots are "loser of" references, and it gets a column of its own after the final.
    const isThirdPlace = (match: (typeof knockout)[number]) =>
      match.data.slotA.type === 'loserOf' || match.data.slotB.type === 'loserOf';
    const thirdPlace = knockout.filter(isThirdPlace);
    const byRound = new Map<number, typeof knockout>();
    for (const match of knockout.filter((candidate) => !isThirdPlace(candidate))) {
      const list = byRound.get(match.data.round);
      if (list === undefined) byRound.set(match.data.round, [match]);
      else list.push(match);
    }
    const ordered = [...byRound.entries()]
      .sort(([a], [b]) => a - b)
      .map(([round, matches]) => ({
        key: String(round),
        name: matches[0]?.data.roundName ?? `Round ${String(round)}`,
        matches: [...matches].sort(
          (x, y) =>
            (x.data.bracketPosition ?? 0) - (y.data.bracketPosition ?? 0) ||
            x.data.number - y.data.number,
        ),
      }));
    return thirdPlace.length === 0
      ? ordered
      : [...ordered, { key: 'third', name: t('bracket.thirdPlace'), matches: thirdPlace }];
  }, [data.matches, cid, t]);

  const category = data.categories.find((candidate) => candidate.id === cid);

  return (
    <section className="tournament-board mx-auto w-full max-w-5xl px-4 py-6">
      <p className="text-sm">
        <Link to={`/t/${tid}`} className="underline text-muted">
          {data.tournament?.name ?? t('public.tournament.title')}
        </Link>
      </p>
      <h1 className="mt-1 text-[clamp(1.4rem,4.5vw,2rem)] font-semibold tracking-tight">
        {category?.data.name ?? t('public.bracket.title')}
      </h1>

      {rounds.length === 0 ? (
        <p className="mt-6 rounded-2xl border border-line bg-surface-2 p-4 text-muted">
          {t('bracket.none')}
        </p>
      ) : (
        <div className="mt-6 grid gap-4 md:grid-cols-[repeat(auto-fit,minmax(14rem,1fr))]">
          {rounds.map((round) => (
            <section key={round.key}>
              <h2 className="text-sm font-semibold uppercase tracking-[0.12em] text-muted">
                {round.name}
              </h2>
              <ul className="mt-3 flex flex-col gap-3">
                {round.matches.map((match) => {
                  const winner = match.data.result?.winner;
                  return (
                    <li
                      key={match.id}
                      className="rounded-lg bg-surface-2 px-3 py-2 text-[clamp(0.85rem,2.4vw,1rem)]"
                    >
                      <div className="flex items-baseline justify-between text-xs text-muted">
                        <span className="tabular">M{match.data.number}</span>
                        <span>{t(`public.status.${match.data.status}`)}</span>
                      </div>
                      {(['a', 'b'] as const).map((side) => (
                        <div
                          key={side}
                          className={`flex items-baseline justify-between gap-2 ${
                            winner === (side === 'a' ? 'A' : 'B')
                              ? 'font-semibold'
                              : 'opacity-80'
                          }`}
                        >
                          <span className="min-w-0 truncate">{data.nameOf(match.id, side)}</span>
                          <span className="tabular text-sm">
                            {(match.data.result?.games ?? [])
                              .map((game) => (side === 'a' ? game[0] : game[1]))
                              .join(' ')}
                          </span>
                        </div>
                      ))}
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
        </div>
      )}
    </section>
  );
}
