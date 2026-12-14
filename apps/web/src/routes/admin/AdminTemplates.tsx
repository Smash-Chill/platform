import { onSnapshot } from 'firebase/firestore';
import { useEffect, useRef, useState } from 'react';
import {
  exportTemplate,
  importTemplate,
  type Template,
  type ValidationError,
} from '@snc/engine';
import { AdminGate } from '../../components/AdminGate.tsx';
import { col } from '../../data/firestore.ts';
import {
  createTemplate,
  defaultTemplates,
  removeTemplate,
} from '../../data/templates.ts';
import { useT } from '../../i18n/index.tsx';
import { useDialogs } from '../../components/Dialogs.tsx';

interface Row {
  readonly id: string;
  readonly data: Template;
}

/**
 * Templates (P6.3, UI_SPEC.md section 4).
 *
 * Export produces a file that imports back to an identical template, and import shows
 * every validation error at once with its path, because an admin fixing a hand-edited
 * file should not have to submit it five times to find five problems (ENGINE.md
 * section 11).
 *
 * Editing stage options in a form is deliberately not here: the shapes are validated on
 * import and the two defaults cover what the club runs. An admin who needs something
 * different exports, edits the JSON, and imports it back — which the round trip
 * guarantees is lossless.
 */
export function AdminTemplates() {
  return <AdminGate>{(session) => <Templates email={session.email} />}</AdminGate>;
}

function Templates({ email }: { readonly email: string }) {
  const t = useT();
  const { confirm: ask } = useDialogs();
  const [rows, setRows] = useState<readonly Row[]>([]);
  const [errors, setErrors] = useState<readonly ValidationError[]>([]);
  const [message, setMessage] = useState<string | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  useEffect(
    () =>
      onSnapshot(col.templates(), (snapshot) =>
        setRows(snapshot.docs.map((d) => ({ id: d.id, data: d.data() }))),
      ),
    [],
  );

  function download(row: Row) {
    const json = exportTemplate(row.data);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `${row.data.name.replace(/[^a-z0-9]+/gi, '-').toLowerCase()}.json`;
    anchor.click();
    URL.revokeObjectURL(url);
  }

  async function upload(file: File) {
    setErrors([]);
    setMessage(null);
    const result = importTemplate(await file.text());
    if (!result.valid) {
      setErrors(result.errors);
      return;
    }
    await createTemplate({ ...result.template, updatedBy: email });
    setMessage(t('templates.imported', { name: result.template.name }));
  }

  /**
   * Add the ready-made templates, skipping any already here.
   *
   * Without the name check, pressing the button twice silently created a second copy of
   * each one — which is exactly what someone does when they are not sure the first press
   * worked. Adding nothing and saying so is better than adding duplicates.
   */
  async function addDefaults() {
    const existing = new Set(rows.map((row) => row.data.name));
    const missing = defaultTemplates(email).filter((template) => !existing.has(template.name));
    for (const template of missing) {
      await createTemplate(template);
    }
    setMessage(
      missing.length === 0
        ? t('templates.defaultsAlreadyThere')
        : t('templates.defaultsAdded', { count: missing.length }),
    );
  }

  return (
    <section className="mx-auto w-full max-w-3xl px-4 py-6">
      <h1 className="text-[clamp(1.5rem,5vw,2.25rem)] font-bold tracking-tight">
        {t('admin.templates.title')}
      </h1>
      <p className="mt-2 text-muted">{t('templates.intro')}</p>

      <div className="mt-5 flex flex-wrap gap-3">
        <button
          type="button"
          onClick={() => void addDefaults()}
          className="min-h-12 rounded-xl bg-brand px-5 font-semibold text-brand-ink"
        >
          {t('templates.addDefaults')}
        </button>
      </div>

      {/* Import and export are required (FR-SET-8) but they are not everyday work for a
          club volunteer, so they sit behind a closed panel that explains what the file
          is for instead of sitting next to the everyday button. */}
      <details className="mt-5 rounded-2xl border border-line bg-surface-2">
        <summary className="min-h-12 cursor-pointer list-none px-4 py-3 font-medium">
          {t('templates.advanced')}
        </summary>
        <div className="border-t border-line px-4 py-3">
          <p className="text-sm text-muted">{t('templates.advancedHelp')}</p>
          <button
            type="button"
            onClick={() => fileInput.current?.click()}
            className="mt-3 min-h-12 rounded-xl border border-line bg-surface-3 px-4 hover:bg-line"
          >
            {t('templates.import')}
          </button>
          <input
            ref={fileInput}
            type="file"
            accept="application/json,.json"
            className="hidden"
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file !== undefined) void upload(file);
              event.target.value = '';
            }}
          />
        </div>
      </details>

      {message !== null && (
        <p className="mt-4 rounded-lg border border-ok/40 bg-ok/10 p-3">
          {message}
        </p>
      )}

      {errors.length > 0 && (
        <div role="alert" className="mt-4 rounded-lg border border-red-500/50 bg-danger/15 p-4">
          <p className="font-medium">{t('templates.importFailed', { count: errors.length })}</p>
          <ul className="mt-2 flex flex-col gap-1 text-sm">
            {errors.map((error, index) => (
              <li key={index}>
                <span className="font-mono text-muted">{error.path || '(root)'}</span>{' '}
                {error.message}
              </li>
            ))}
          </ul>
        </div>
      )}

      <ul className="mt-7 flex flex-col gap-3">
        {rows.map((row) => (
          <li key={row.id} className="rounded-2xl border border-line bg-surface-2 p-4">
            <div className="flex flex-wrap items-baseline gap-x-3">
              <span className="font-medium">{row.data.name}</span>
              <span className="text-sm text-muted">
                {t('templates.version', { version: row.data.version })}
              </span>
            </div>
            <p className="mt-1 text-sm text-muted">{row.data.description}</p>
            <ul className="mt-2 flex flex-col gap-1 text-sm">
              {row.data.categories.map((category) => (
                <li key={category.name}>
                  {category.name} · {category.kind} ·{' '}
                  {t('templates.stages', { count: category.stages.length })}
                </li>
              ))}
            </ul>
            <div className="mt-3 flex flex-wrap gap-3 text-sm">
              <button type="button" onClick={() => download(row)} className="underline">
                {t('templates.export')}
              </button>
              <button
                type="button"
                onClick={() => void createTemplate({ ...row.data, name: `${row.data.name} (copy)`, updatedBy: email })}
                className="underline"
              >
                {t('templates.duplicate')}
              </button>
              <button
                type="button"
                onClick={() => {
                  void ask({
                    message: t('templates.confirmDelete', { name: row.data.name }),
                    confirmLabel: t('templates.delete'),
                    tone: 'danger',
                  }).then((yes) => {
                    if (yes) void removeTemplate(row.id);
                  });
                }}
                className="underline text-muted"
              >
                {t('templates.delete')}
              </button>
            </div>
          </li>
        ))}
        {rows.length === 0 && (
          <li className="rounded-2xl border border-line bg-surface-2 p-4 text-muted">
            {t('templates.none')}
          </li>
        )}
      </ul>
    </section>
  );
}
