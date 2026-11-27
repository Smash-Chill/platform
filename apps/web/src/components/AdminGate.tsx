import type { ReactNode } from 'react';
import { useAdmin, type AdminRole } from '../hooks/useAdmin.ts';
import { useT } from '../i18n/index.tsx';

interface Props {
  readonly children: (session: { readonly role: AdminRole; readonly email: string }) => ReactNode;
  /** Set when only owners may see the screen, for example the Team page (D-09). */
  readonly ownerOnly?: boolean;
}

/**
 * Admin sign-in and the "Not an admin" state (P6.1, UI_SPEC.md section 4).
 *
 * Every admin screen renders inside this, so there is one place that decides what a
 * signed-out visitor, a signed-in stranger and a deactivated admin each see. The rules
 * enforce the same thing on every write; this only chooses the screen.
 */
export function AdminGate({ children, ownerOnly }: Props) {
  const t = useT();
  const session = useAdmin();

  if (session.loading) {
    return (
      <section className="mx-auto w-full max-w-xl px-4 py-10">
        <p className="opacity-60">{t('admin.checking')}</p>
      </section>
    );
  }

  /**
   * An anonymous referee session is not an account.
   *
   * The club shares one phone: a volunteer claims a court, and later an admin opens
   * /admin on the same device. Treating that anonymous user as "signed in but not an
   * admin" showed a dead end whose only button was Sign out — found by actually opening
   * the page after using the referee screen. An anonymous user is offered sign-in
   * instead, and signing in with Google replaces the session.
   */
  const anonymous =
    session.user !== null &&
    (session.user.isAnonymous || (session.user.email ?? '') === '');

  if (session.user === null || anonymous) {
    return (
      <section className="mx-auto w-full max-w-xl px-4 py-10">
        <h1 className="text-[clamp(1.4rem,4.5vw,2rem)] font-semibold">{t('admin.signInTitle')}</h1>
        <p className="mt-3 opacity-80">{t('admin.signInWhy')}</p>
        <button
          type="button"
          onClick={() => void session.signIn()}
          className="mt-6 min-h-tap rounded-lg border border-current/30 px-6 font-semibold"
        >
          {t('admin.signInWithGoogle')}
        </button>
        {anonymous && (
          <p className="mt-4 text-sm opacity-70">{t('admin.refereeSession')}</p>
        )}
        {session.error !== null && (
          <p role="alert" className="mt-4 text-sm opacity-70">
            {t('admin.signInFailed')} ({session.error})
          </p>
        )}
      </section>
    );
  }

  const email = session.user.email ?? '';
  const allowed = ownerOnly === true ? session.role === 'owner' : session.role !== 'none';

  if (!allowed) {
    return (
      <section className="mx-auto w-full max-w-xl px-4 py-10">
        <h1 className="text-[clamp(1.4rem,4.5vw,2rem)] font-semibold">
          {ownerOnly === true ? t('admin.ownersOnlyTitle') : t('admin.notAdminTitle')}
        </h1>
        <p className="mt-3 opacity-80">
          {ownerOnly === true ? t('admin.ownersOnly') : t('admin.notAdmin', { email })}
        </p>
        <button
          type="button"
          onClick={() => void session.signOutNow()}
          className="mt-6 min-h-12 rounded-lg border border-current/30 px-5"
        >
          {t('admin.signOut')}
        </button>
      </section>
    );
  }

  return (
    <>
      <div className="mx-auto flex w-full max-w-5xl items-center justify-between gap-3 px-4 pt-3 text-sm">
        <span className="opacity-60">
          {email} · {t(`admin.role.${session.role}`)}
        </span>
        <button
          type="button"
          onClick={() => void session.signOutNow()}
          className="min-h-9 rounded border border-current/25 px-3"
        >
          {t('admin.signOut')}
        </button>
      </div>
      {children({ role: session.role, email })}
    </>
  );
}
