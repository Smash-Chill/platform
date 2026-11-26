import { useParams } from 'react-router';
import { useT, type TranslationKey } from '../i18n/index.tsx';

/**
 * Placeholder body for a route that exists but is not built yet (P1.2).
 *
 * It echoes the route parameters so that routing is genuinely verifiable: opening
 * /t/abc/standings/g1 should show tid=abc and gid=g1, not just a heading that would
 * look identical if the router were misconfigured.
 *
 * Later tasks replace the whole route file; this component disappears with the last one.
 */
export function Shell({ titleKey, task }: { titleKey: TranslationKey; task: string }) {
  const t = useT();
  const params = useParams();
  const entries = Object.entries(params);

  return (
    <section className="mx-auto w-full max-w-3xl px-4 py-8">
      <h1 className="text-2xl font-semibold tracking-tight">{t(titleKey)}</h1>
      <p className="mt-3 opacity-80">{t('shell.placeholder')}</p>
      <p className="mt-1 text-sm opacity-60">{t('shell.plannedIn', { task })}</p>

      <h2 className="mt-8 text-sm font-medium uppercase tracking-wide opacity-60">
        {t('shell.routeParams')}
      </h2>
      {entries.length === 0 ? (
        <p className="mt-2 text-sm opacity-60">{t('shell.noRouteParams')}</p>
      ) : (
        <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 font-mono text-sm">
          {entries.map(([name, value]) => (
            <div key={name} className="contents">
              <dt className="opacity-60">{name}</dt>
              <dd>{value ?? ''}</dd>
            </div>
          ))}
        </dl>
      )}
    </section>
  );
}
