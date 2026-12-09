import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import { claimCourt, type ClaimFailure } from '../../data/claims.ts';
import { ensureDevice } from '../../firebase/auth.ts';
import { useOnline } from '../../hooks/useOnline.ts';
import { useRememberedName } from '../../hooks/useRememberedName.ts';
import { useRunningTournaments } from '../../hooks/useRunningTournaments.ts';
import { useT } from '../../i18n/index.tsx';

/**
 * Referee claim screen (P4.1, UI_SPEC.md section 3).
 *
 * Opened from a court QR code it arrives with `?t=<tournament>&court=<court>` and goes
 * straight to the PIN. Opened cold it asks for the tournament and court first.
 *
 * Sizing is in viewport units rather than fixed pixels, and every control is at least
 * 64 px tall (CLAUDE.md conventions), because this is used one-handed, at arm's length,
 * sometimes in sunlight, by somebody who is also watching a rally.
 */
export function RefClaim() {
  const t = useT();
  const navigate = useNavigate();
  const online = useOnline();
  const [params] = useSearchParams();
  const { options, loading } = useRunningTournaments();

  const [pickedTournament, setPickedTournament] = useState(() => params.get('t') ?? '');
  const [courtId, setCourtId] = useState(() => params.get('court') ?? '');
  const [pin, setPin] = useState('');
  const [name, rememberName] = useRememberedName();
  const [failure, setFailure] = useState<ClaimFailure | null>(null);
  const [busy, setBusy] = useState(false);

  // Sign in before the referee touches anything, so the first tap is not waiting on it.
  useEffect(() => {
    ensureDevice().catch((error: unknown) => {
      console.error('Could not sign in this device', error);
    });
  }, []);

  // One running tournament is the common case at a club event, so it needs no choosing.
  // Derived rather than stored: writing it back into state from an effect would mean two
  // renders and a brief wrong value, and the hooks lint rule is right to refuse it.
  const tournamentId =
    pickedTournament !== '' ? pickedTournament : options.length === 1 ? (options[0]?.id ?? '') : '';

  const chosen = options.find((option) => option.id === tournamentId);
  const courts = chosen?.tournament.courts ?? [];

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setFailure(null);
    setBusy(true);
    const outcome = await claimCourt({ tournamentId, courtId, pin, refereeName: name });
    setBusy(false);

    if (outcome.ok) {
      void navigate(`/ref/${tournamentId}/${courtId}`);
      return;
    }
    setFailure(outcome.failure);
    if (outcome.failure === 'wrongPin') setPin('');
  }

  const ready = tournamentId !== '' && courtId !== '' && pin !== '' && name.trim() !== '';

  return (
    <div className="tournament-board">
      <header className="bg-brand text-brand-ink">
        <div className="mx-auto flex w-full max-w-xl items-center justify-between gap-3 px-4 py-4">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.18em] opacity-85">
              Smash &amp; Chill · Referee
            </p>
            <h1 className="mt-0.5 text-[clamp(1.5rem,5vw,2.25rem)] font-extrabold tracking-tight">
              {t('ref.claim.title')}
            </h1>
          </div>
          <span
            className={`rounded-full px-3 py-1 text-xs font-bold ${
              online ? 'bg-white text-ok' : 'bg-black/30 text-white'
            }`}
          >
            {online ? t('ref.court.online') : t('ref.court.offlineBadge')}
          </span>
        </div>
      </header>

      <section className="mx-auto w-full max-w-xl px-4 py-6">
      {!online && (
        <p
          role="status"
          className="mt-4 rounded-lg border border-amber-500/60 bg-amber-500/10 p-4 text-[clamp(0.95rem,2.6vw,1.1rem)]"
        >
          {t('ref.claim.offline')}
        </p>
      )}

      <form onSubmit={submit} className="mt-6 flex flex-col gap-6">
        {/* Tournament: hidden when a QR code or a single running event settles it. */}
        {options.length > 1 && (
          <label className="flex flex-col gap-2">
            <span className="text-sm font-semibold uppercase tracking-[0.12em] text-muted">
              {t('ref.claim.tournament')}
            </span>
            <select
              value={tournamentId}
              onChange={(event) => {
                setPickedTournament(event.target.value);
                setCourtId('');
              }}
              className="min-h-tap rounded-lg border border-line bg-surface-2 px-4 text-[clamp(1rem,3vw,1.25rem)]"
            >
              <option value="">{t('ref.claim.chooseTournament')}</option>
              {options.map((option) => (
                <option key={option.id} value={option.id}>
                  {option.tournament.name}
                </option>
              ))}
            </select>
          </label>
        )}

        {!loading && options.length === 0 && (
          <p className="rounded-2xl border border-line bg-surface-2 p-4">
            {t('ref.claim.noTournaments')}
          </p>
        )}

        {/* Court: big buttons, because this is the tap that happens court-side. */}
        {courts.length > 0 && (
          <fieldset className="flex flex-col gap-2">
            <legend className="text-sm font-semibold uppercase tracking-[0.12em] text-muted">
              {t('ref.claim.court')}
            </legend>
            <div className="mt-2 grid grid-cols-[repeat(auto-fit,minmax(5rem,1fr))] gap-3">
              {courts.map((court) => (
                <button
                  key={court}
                  type="button"
                  onClick={() => setCourtId(court)}
                  aria-pressed={courtId === court}
                  className={`min-h-tap rounded-lg border text-[clamp(1.25rem,4vw,1.75rem)] font-semibold ${
                    courtId === court
                      ? 'border-brand bg-brand text-brand-ink'
                      : 'border-line bg-surface hover:border-brand'
                  }`}
                >
                  {court}
                </button>
              ))}
            </div>
          </fieldset>
        )}

        <label className="flex flex-col gap-2">
          <span className="text-sm font-semibold uppercase tracking-[0.12em] text-muted">
            {t('ref.claim.pin')}
          </span>
          <input
            value={pin}
            onChange={(event) => setPin(event.target.value.replace(/[^0-9]/g, '').slice(0, 6))}
            // A numeric keypad, not a full keyboard, and never autofilled or remembered.
            inputMode="numeric"
            autoComplete="off"
            placeholder="······"
            className="min-h-tap rounded-lg border border-line bg-surface-2 px-4 text-center text-[clamp(1.75rem,8vw,2.5rem)] tracking-[0.4em]"
          />
        </label>

        <label className="flex flex-col gap-2">
          <span className="text-sm font-semibold uppercase tracking-[0.12em] text-muted">
            {t('ref.claim.name')}
          </span>
          <input
            value={name}
            onChange={(event) => rememberName(event.target.value.slice(0, 40))}
            autoComplete="name"
            className="min-h-tap rounded-lg border border-line bg-surface-2 px-4 text-[clamp(1rem,3vw,1.25rem)]"
          />
          <span className="text-sm text-muted">{t('ref.claim.nameWhy')}</span>
        </label>

        {failure !== null && (
          <p
            role="alert"
            className="rounded-lg border border-red-500/60 bg-danger/15 p-4 text-[clamp(0.95rem,2.6vw,1.1rem)]"
          >
            {t(
              failure === 'wrongPin'
                ? 'ref.claim.wrongPin'
                : failure === 'unreachable'
                  ? 'ref.claim.unreachable'
                  : failure === 'offline'
                    ? 'ref.claim.offline'
                  : failure === 'invalidPin'
                    ? 'ref.claim.pinFormat'
                    : failure === 'invalidName'
                      ? 'ref.claim.nameRequired'
                      : 'ref.claim.failed',
            )}
          </p>
        )}

        <button
          type="submit"
          disabled={!ready || busy}
          className="min-h-tap rounded-lg bg-brand text-[clamp(1.1rem,4vw,1.5rem)] font-bold text-brand-ink disabled:opacity-40"
        >
          {busy ? t('ref.claim.claiming') : t('ref.claim.claim')}
        </button>
      </form>
    </section>
    </div>
  );
}
