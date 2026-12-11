import { Link } from 'react-router';
import { useT } from '../i18n/index.tsx';

export function NotFound() {
  const t = useT();
  return (
    <section className="tournament-board mx-auto w-full max-w-xl px-4 py-16 text-center">
      <h1 className="text-2xl font-semibold">{t('notFound.title')}</h1>
      <p className="mt-3">{t('notFound.body')}</p>
      <Link to="/" className="mt-6 inline-block underline">
        {t('notFound.home')}
      </Link>
    </section>
  );
}
