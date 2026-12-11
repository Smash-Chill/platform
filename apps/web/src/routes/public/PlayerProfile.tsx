import { onSnapshot } from 'firebase/firestore';
import { useEffect, useState } from 'react';
import { useParams } from 'react-router';
import type { Player } from '@snc/engine';
import { ref } from '../../data/firestore.ts';
import { useT } from '../../i18n/index.tsx';

/**
 * Player profile (P5.4, UI_SPEC.md section 1, D-11).
 *
 * Names and results are public; the profile *page* has an opt-out. A player who opted
 * out gets the same message whether or not they exist, so the page cannot be used to
 * check whether somebody is a member.
 *
 * A merged player's record points at the one they were merged into, and this follows the
 * pointer (D-10) rather than showing an empty profile.
 *
 * Phone numbers are never read here: they live in playerPrivate, which the rules make
 * admin-only (non-negotiable 8).
 */
export function PlayerProfile() {
  const t = useT();
  const { pid = '' } = useParams();
  const [player, setPlayer] = useState<Player | null>(null);
  const [state, setState] = useState<'loading' | 'ready' | 'missing' | 'denied'>('loading');

  /**
   * A merged player redirects to the one they were merged into. The redirect records
   * which route parameter it belongs to, so navigating to a different player resets it
   * without an effect writing state back — the hooks lint rule refuses that, rightly:
   * it renders twice and briefly shows the wrong player.
   */
  const [redirect, setRedirect] = useState<{ readonly from: string; readonly to: string } | null>(
    null,
  );
  const playerId = redirect?.from === pid ? redirect.to : pid;

  useEffect(() => {
    if (playerId === '') return;
    return onSnapshot(
      ref.player(playerId),
      (snapshot) => {
        const data = snapshot.data();
        if (data === undefined) {
          setState('missing');
          return;
        }
        // Follow a merge rather than showing a dead record.
        if (data.mergedInto !== undefined && data.mergedInto !== playerId) {
          setRedirect({ from: pid, to: data.mergedInto });
          return;
        }
        setPlayer(data);
        setState(data.publicProfile ? 'ready' : 'denied');
      },
      (error) => {
        console.error('Could not load the player', error);
        setState('missing');
      },
    );
  }, [playerId, pid]);

  if (state === 'loading') {
    return (
      <section className="tournament-board mx-auto w-full max-w-xl px-4 py-8">
        <p className="text-muted">{t('player.loading')}</p>
      </section>
    );
  }

  // The same wording for opted out and not found, deliberately.
  if (state !== 'ready' || player === null) {
    return (
      <section className="tournament-board mx-auto w-full max-w-xl px-4 py-8">
        <h1 className="text-[clamp(1.3rem,4.5vw,1.9rem)] font-semibold">
          {t('player.hiddenTitle')}
        </h1>
        <p className="mt-3">{t('player.hidden')}</p>
      </section>
    );
  }

  const stats = player.stats;
  const winRate =
    stats.played === 0 ? null : Math.round((stats.won / stats.played) * 100);

  return (
    <section className="tournament-board mx-auto w-full max-w-xl px-4 py-8">
      <h1 className="text-[clamp(1.5rem,5vw,2.25rem)] font-bold tracking-tight">
        {player.displayName}
      </h1>
      <p className="mt-1 text-muted">
        {t('player.level')} {player.level}
        {player.side !== undefined && player.side !== '' ? ` · ${player.side}` : ''}
      </p>

      <dl className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {([
          ['player.tournaments', stats.tournaments],
          ['player.played', stats.played],
          ['player.won', stats.won],
          ['player.titles', stats.titles],
        ] as const).map(([key, value]) => (
          <div key={key} className="rounded-xl border border-line p-3">
            <dt className="text-sm text-muted">{t(key)}</dt>
            <dd className="mt-1 text-[clamp(1.25rem,5vw,1.75rem)] font-semibold tabular-nums">
              {value}
            </dd>
          </div>
        ))}
      </dl>

      {winRate !== null && (
        <p className="mt-4">
          {t('player.winRate', { rate: winRate, won: stats.won, played: stats.played })}
        </p>
      )}

      <p className="mt-8 text-sm text-muted">{t('player.statsWhen')}</p>
    </section>
  );
}
