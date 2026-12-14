import { useMemo } from 'react';
import { Link, useParams } from 'react-router';
import { BracketView } from '../../components/BracketView.tsx';
import { ChampionShowcase } from '../../components/ChampionShowcase.tsx';
import { buildBracketModel } from '../../data/bracketView.ts';
import { usePublicTournament } from '../../hooks/usePublicTournament.ts';
import { useT } from '../../i18n/index.tsx';

/**
 * Knockout bracket (P5.3, UI_SPEC.md section 1).
 *
 * Drawn as a bracket: a column per round, connectors from each match to the one its winner
 * plays in, red once a match is decided, flowing into a match being played now. A phone
 * scrolls it sideways. Pending slots show their labels, so the bracket is readable from
 * draw lock onward instead of appearing empty until results arrive (D-06).
 */
export function Bracket() {
  const t = useT();
  const { tid = '', cid = '' } = useParams();
  const data = usePublicTournament(tid);

  const model = useMemo(() => buildBracketModel(data, cid), [data, cid]);
  const category = data.categories.find((candidate) => candidate.id === cid);
  const categoryName = category?.data.name ?? t('public.bracket.title');

  return (
    <section className="tournament-board mx-auto w-full max-w-6xl px-4 py-6 lg:px-6">
      <p className="text-sm">
        <Link to={`/t/${tid}`} className="underline text-muted">
          {data.tournament?.name ?? t('public.tournament.title')}
        </Link>
      </p>
      <h1 className="mt-1 text-[clamp(1.5rem,5vw,2.25rem)] font-bold tracking-tight">{categoryName}</h1>

      {model.champion !== null && (
        <div className="mt-5">
          <ChampionShowcase champion={model.champion} category={categoryName} variant="banner" />
        </div>
      )}

      {model.layout.nodes.length === 0 ? (
        <p className="mt-6 rounded-2xl border border-line bg-surface-2 p-4 text-muted">{t('bracket.none')}</p>
      ) : (
        <>
          <p className="mt-5 text-xs text-muted lg:hidden">{t('bracket.hint')}</p>
          <div className="mt-3 rounded-3xl border border-line bg-surface-3/60 p-4 sm:p-6">
            <BracketView model={model} />
          </div>
        </>
      )}
    </section>
  );
}
