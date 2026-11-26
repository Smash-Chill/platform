import { Component, type ErrorInfo, type ReactNode } from 'react';
import { useT } from '../i18n/index.tsx';

function ErrorScreen() {
  const t = useT();
  return (
    <section role="alert" className="mx-auto w-full max-w-xl px-4 py-16 text-center">
      <h1 className="text-2xl font-semibold">{t('error.title')}</h1>
      <p className="mt-3 opacity-80">{t('error.body')}</p>
      <button
        type="button"
        onClick={() => {
          window.location.reload();
        }}
        className="mt-6 min-h-12 rounded-lg border border-current px-6 font-medium"
      >
        {t('error.reload')}
      </button>
    </section>
  );
}

interface State {
  readonly hasError: boolean;
}

/**
 * UI_SPEC.md requires designed error states rather than blank screens. A TV board or a
 * referee phone that white-screens mid-event is the worst failure mode we have, so the
 * whole app sits inside this.
 */
export class ErrorBoundary extends Component<{ children: ReactNode }, State> {
  override state: State = { hasError: false };

  static getDerivedStateFromError(): State {
    return { hasError: true };
  }

  override componentDidCatch(error: Error, info: ErrorInfo): void {
    // No logging service exists (and none is planned: zero cost, no backend), so the
    // console is the only place this can go for a developer with the phone in hand.
    console.error('Unhandled error in the React tree', error, info.componentStack);
  }

  override render(): ReactNode {
    return this.state.hasError ? <ErrorScreen /> : this.props.children;
  }
}
