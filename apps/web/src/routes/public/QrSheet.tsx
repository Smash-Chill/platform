import { useParams } from 'react-router';
import { usePublicTournament } from '../../hooks/usePublicTournament.ts';
import { useT } from '../../i18n/index.tsx';

/**
 * Printable QR sheet (P5.6, UI_SPEC.md section 1).
 *
 * One large public code for the entrance, and one per court for referees. PINs are
 * deliberately not printed: a sheet taped to a wall would hand every court away, and
 * SECURITY.md section 3 keeps PIN cards separate.
 *
 * The codes themselves are rendered by `QrCode`, which needs an encoder dependency that
 * has not been approved yet; until it is, each tile shows its URL as text, which is
 * still usable — somebody can type it — and the layout is final.
 */
function QrPlaceholder({ url, label }: { readonly url: string; readonly label: string }) {
  return (
    <div className="flex flex-col items-center gap-2">
      <div className="grid aspect-square w-full place-items-center rounded-lg border-2 border-dashed border-current/40 p-3">
        <span className="break-all text-center font-mono text-[0.65rem] leading-tight opacity-70">
          {url}
        </span>
      </div>
      <span className="text-center text-sm font-medium">{label}</span>
    </div>
  );
}

export function QrSheet() {
  const t = useT();
  const { tid = '' } = useParams();
  const data = usePublicTournament(tid);

  const origin = typeof window === 'undefined' ? '' : window.location.origin;
  const publicUrl = `${origin}/t/${tid}`;
  const courts = data.tournament?.courts ?? [];

  return (
    <section className="mx-auto w-full max-w-3xl px-4 py-6 print:max-w-none print:px-0">
      {/* A4 portrait, black on white, no decoration that costs ink. */}
      <style>{`
        @media print {
          @page { size: A4 portrait; margin: 12mm; }
          .no-print { display: none !important; }
          body { background: #fff !important; color: #000 !important; }
        }
      `}</style>

      <div className="no-print mb-6 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-[clamp(1.3rem,4.5vw,1.9rem)] font-semibold">
          {t('public.qr.title')}
        </h1>
        <button
          type="button"
          onClick={() => window.print()}
          className="min-h-12 rounded-lg border border-current/30 px-5 font-medium"
        >
          {t('qr.print')}
        </button>
      </div>

      <header className="text-center">
        <h2 className="text-[clamp(1.1rem,4vw,1.6rem)] font-semibold">
          {data.tournament?.name ?? ''}
        </h2>
        <p className="mt-1 opacity-70">{t('qr.publicHeading')}</p>
      </header>

      <div className="mx-auto mt-4 w-full max-w-sm">
        <QrPlaceholder url={publicUrl} label={publicUrl} />
      </div>

      <hr className="my-8 border-current/20" />

      <h2 className="text-center text-[clamp(1rem,3.5vw,1.3rem)] font-semibold">
        {t('qr.refereeNote')}
      </h2>

      {courts.length === 0 ? (
        <p className="mt-4 text-center opacity-70">{t('qr.noCourts')}</p>
      ) : (
        <div className="mt-5 grid grid-cols-2 gap-6 sm:grid-cols-3">
          {courts.map((courtId) => {
            const url = `${origin}/ref?t=${tid}&court=${courtId}`;
            return (
              <div key={courtId} className="break-inside-avoid">
                <p className="mb-2 text-center text-[clamp(1rem,3vw,1.25rem)] font-bold">
                  {t('qr.courtHeading', { court: courtId })}
                </p>
                <QrPlaceholder url={url} label={`${t('public.court')} ${courtId}`} />
              </div>
            );
          })}
        </div>
      )}

      <p className="mt-8 text-center text-sm opacity-60">{t('qr.pinNote')}</p>
    </section>
  );
}
