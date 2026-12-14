import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from 'react';
import { useT } from '../i18n/index.tsx';

/**
 * In-app replacements for the browser's `confirm`, `alert` and `prompt`.
 *
 * The browser's own boxes look different on every device, show the site's address as their
 * title, block the whole tab, and cannot say "Delete" on the button. These are one native
 * `<dialog>` (so focus is trapped, Escape closes it and the page behind is inert without
 * any extra code) styled to match the app, and each returns a promise so call sites read
 * the same as before: `if (!(await confirm({ ... }))) return;`.
 *
 * Deliberately self-contained colours rather than theme tokens: the dialog sits in the
 * browser's top layer outside any themed page, and it should look the same on admin,
 * referee and TV screens.
 */

type Tone = 'default' | 'danger';

export interface ConfirmOptions {
  readonly title?: string;
  readonly message: string;
  readonly confirmLabel?: string;
  readonly cancelLabel?: string;
  /** `danger` is for anything destructive or irreversible: red button, Cancel focused. */
  readonly tone?: Tone;
}

export interface AlertOptions {
  readonly title?: string;
  readonly message: string;
  readonly okLabel?: string;
}

export interface PromptOptions {
  readonly title?: string;
  readonly message: string;
  readonly defaultValue?: string;
  readonly placeholder?: string;
  readonly confirmLabel?: string;
}

interface Dialogs {
  readonly confirm: (options: ConfirmOptions) => Promise<boolean>;
  readonly alert: (options: AlertOptions | string) => Promise<void>;
  /** The typed text, or null if cancelled. */
  readonly prompt: (options: PromptOptions) => Promise<string | null>;
}

type Request =
  | { readonly id: number; readonly kind: 'confirm'; readonly options: ConfirmOptions; readonly resolve: (value: boolean) => void }
  | { readonly id: number; readonly kind: 'alert'; readonly options: AlertOptions; readonly resolve: () => void }
  | { readonly id: number; readonly kind: 'prompt'; readonly options: PromptOptions; readonly resolve: (value: string | null) => void };

const DialogContext = createContext<Dialogs | null>(null);

export function useDialogs(): Dialogs {
  const value = useContext(DialogContext);
  if (value === null) throw new Error('useDialogs must be used inside <DialogProvider>');
  return value;
}

export function DialogProvider({ children }: { readonly children: ReactNode }) {
  const [queue, setQueue] = useState<readonly Request[]>([]);
  const counter = useRef(0);

  const dialogs = useMemo<Dialogs>(() => {
    const enqueue = (make: (id: number) => Request) =>
      setQueue((current) => [...current, make((counter.current += 1))]);
    return {
      confirm: (options) => new Promise((resolve) => enqueue((id) => ({ id, kind: 'confirm', options, resolve }))),
      alert: (options) =>
        new Promise((resolve) =>
          enqueue((id) => ({
            id,
            kind: 'alert',
            options: typeof options === 'string' ? { message: options } : options,
            resolve,
          })),
        ),
      prompt: (options) => new Promise((resolve) => enqueue((id) => ({ id, kind: 'prompt', options, resolve }))),
    };
  }, []);

  const current = queue[0];
  const next = () => setQueue((rest) => rest.slice(1));

  return (
    <DialogContext.Provider value={dialogs}>
      {children}
      {current !== undefined && <DialogBox key={current.id} request={current} onDone={next} />}
    </DialogContext.Provider>
  );
}

function Icon({ kind }: { readonly kind: 'warning' | 'question' | 'info' }) {
  const paths = {
    warning: 'M12 9v4m0 4h.01M10.3 3.9 2.4 17.5A2 2 0 0 0 4.1 20.5h15.8a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z',
    question: 'M9.1 9a3 3 0 1 1 4.6 2.5c-.9.6-1.7 1.2-1.7 2.5M12 17h.01M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20Z',
    info: 'M12 8h.01M11 12h1v5h1M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20Z',
  } as const;
  const tint = kind === 'warning' ? 'bg-[#fdecec] text-[#d92d2d]' : 'bg-[#eef1f6] text-[#374151]';
  return (
    <span className={`grid size-11 shrink-0 place-items-center rounded-full ${tint}`} aria-hidden="true">
      <svg viewBox="0 0 24 24" className="size-6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d={paths[kind]} />
      </svg>
    </span>
  );
}

function DialogBox({ request, onDone }: { readonly request: Request; readonly onDone: () => void }) {
  const t = useT();
  const ref = useRef<HTMLDialogElement>(null);
  const [text, setText] = useState(request.kind === 'prompt' ? (request.options.defaultValue ?? '') : '');

  useEffect(() => {
    const element = ref.current;
    if (element !== null && !element.open) element.showModal();
  }, []);

  /** Resolves the caller's promise with the right "no" answer, then moves to the next dialog. */
  const finish = (accepted: boolean) => {
    if (request.kind === 'confirm') request.resolve(accepted);
    else if (request.kind === 'alert') request.resolve();
    else request.resolve(accepted ? text : null);
    onDone();
  };

  const danger = request.kind === 'confirm' && request.options.tone === 'danger';
  const title =
    request.options.title ??
    (request.kind === 'alert'
      ? t('dialog.errorTitle')
      : request.kind === 'prompt'
        ? t('dialog.promptTitle')
        : t('dialog.confirmTitle'));
  const confirmLabel =
    request.kind === 'alert'
      ? (request.options.okLabel ?? t('dialog.ok'))
      : (request.options.confirmLabel ?? t('dialog.ok'));

  const submit = (event: FormEvent) => {
    event.preventDefault();
    finish(true);
  };

  return (
    <dialog
      ref={ref}
      aria-labelledby={`dialog-title-${String(request.id)}`}
      className="snc-dialog m-auto w-[min(27rem,calc(100%-2rem))] rounded-3xl border-0 bg-white p-0 text-[#1b1b1b] shadow-[0_24px_60px_-12px_rgba(15,23,42,0.45)]"
      onCancel={(event) => {
        // Escape: treat as "no", through our own path so the promise always settles.
        event.preventDefault();
        finish(false);
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) finish(false);
      }}
    >
      <form onSubmit={submit} className="p-6">
        <div className="flex items-start gap-4">
          <Icon kind={danger || request.kind === 'alert' ? 'warning' : request.kind === 'prompt' ? 'info' : 'question'} />
          <div className="min-w-0 flex-1">
            <h2 id={`dialog-title-${String(request.id)}`} className="text-lg font-bold leading-snug tracking-tight">
              {title}
            </h2>
            <p className="mt-1.5 text-[0.95rem] leading-relaxed text-[#4b5563]">{request.options.message}</p>
            {request.kind === 'prompt' && (
              <input
                autoFocus
                value={text}
                onChange={(event) => setText(event.target.value)}
                onFocus={(event) => event.currentTarget.select()}
                placeholder={request.options.placeholder}
                className="mt-4 min-h-12 w-full rounded-xl border border-[#d1d5db] bg-white px-3 text-base text-[#1b1b1b] outline-none focus:border-[#d92d2d] focus:ring-2 focus:ring-[#d92d2d]/25"
              />
            )}
          </div>
        </div>

        <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          {request.kind !== 'alert' && (
            <button
              type="button"
              autoFocus={danger}
              onClick={() => finish(false)}
              className="min-h-11 rounded-xl border border-[#d1d5db] bg-white px-5 font-semibold text-[#374151] hover:bg-[#f3f4f6]"
            >
              {(request.kind === 'confirm' ? request.options.cancelLabel : undefined) ?? t('dialog.cancel')}
            </button>
          )}
          <button
            type="submit"
            autoFocus={request.kind === 'alert' || (request.kind === 'confirm' && !danger)}
            className={`min-h-11 rounded-xl px-5 font-semibold text-white ${
              danger ? 'bg-[#d92d2d] hover:bg-[#b82222]' : 'bg-[#1b1b1b] hover:bg-black'
            }`}
          >
            {confirmLabel}
          </button>
        </div>
      </form>
    </dialog>
  );
}
