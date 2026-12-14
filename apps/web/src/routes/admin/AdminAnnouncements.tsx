import { deleteDoc, onSnapshot, orderBy, query, serverTimestamp, setDoc } from 'firebase/firestore';
import { useEffect, useState } from 'react';
import type { Announcement } from '@snc/engine';
import { AdminGate } from '../../components/AdminGate.tsx';
import {
  Badge,
  Button,
  Card,
  Empty,
  Field,
  Input,
  PageHeader,
  SectionTitle,
} from '../../components/ui.tsx';
import { col, ref } from '../../data/firestore.ts';
import { useT } from '../../i18n/index.tsx';
import { useDialogs } from '../../components/Dialogs.tsx';

interface Row {
  readonly id: string;
  readonly data: Announcement;
}

/**
 * Club notices shown on the front page.
 *
 * Deliberately plain: a title, a few lines, an optional link, and a pin. There is no file
 * storage on the Spark plan, so a photo is a link to wherever it already lives (the
 * club's Instagram post, for example) rather than an upload.
 */
export function AdminAnnouncements() {
  return <AdminGate>{(session) => <Announcements email={session.email} />}</AdminGate>;
}

function Announcements({ email }: { readonly email: string }) {
  const t = useT();
  const { confirm: ask } = useDialogs();
  const [rows, setRows] = useState<readonly Row[]>([]);
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [link, setLink] = useState('');
  const [pinned, setPinned] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);

  useEffect(
    () =>
      onSnapshot(query(col.announcements(), orderBy('createdAt', 'desc')), (snapshot) =>
        setRows(snapshot.docs.map((d) => ({ id: d.id, data: d.data() }))),
      ),
    [],
  );

  async function post() {
    const trimmed = title.trim();
    if (trimmed === '') return;
    setBusy(true);
    setFailure(null);
    try {
      const id = `a-${String(Date.now())}`;
      await setDoc(ref.announcement(id), {
        title: trimmed,
        body: body.trim(),
        pinned,
        ...(link.trim() === '' ? {} : { link: link.trim() }),
        createdBy: email,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      } as never);
      setTitle('');
      setBody('');
      setLink('');
      setPinned(false);
    } catch {
      setFailure(t('announce.failed'));
    } finally {
      setBusy(false);
    }
  }

  async function remove(id: string, noticeTitle: string) {
    if (
      !(await ask({
        message: t('announce.confirmDelete', { title: noticeTitle }),
        confirmLabel: t('announce.delete'),
        tone: 'danger',
      }))
    ) {
      return;
    }
    try {
      await deleteDoc(ref.announcement(id));
    } catch {
      setFailure(t('announce.failed'));
    }
  }

  return (
    <section className="mx-auto w-full max-w-3xl px-4 py-6">
      <PageHeader title={t('admin.announcements.title')} sub={t('announce.intro')} />

      <Card className="mt-6">
        <SectionTitle>{t('announce.newTitle')}</SectionTitle>
        <div className="mt-3 flex flex-col gap-4">
          <Field label={t('announce.title')} hint={t('announce.titleHint')}>
            <Input
              value={title}
              maxLength={80}
              onChange={(event) => setTitle(event.target.value)}
              placeholder={t('announce.titlePlaceholder')}
            />
          </Field>
          <Field label={t('announce.body')}>
            <textarea
              value={body}
              maxLength={500}
              rows={3}
              onChange={(event) => setBody(event.target.value)}
              className="w-full rounded-xl border border-line bg-surface-2 p-3 text-text placeholder:text-muted"
              placeholder={t('announce.bodyPlaceholder')}
            />
          </Field>
          <Field label={t('announce.link')} hint={t('announce.linkHint')}>
            <Input
              value={link}
              type="url"
              inputMode="url"
              onChange={(event) => setLink(event.target.value)}
              placeholder="https://"
            />
          </Field>
          <label className="flex min-h-12 items-center gap-3">
            <input
              type="checkbox"
              checked={pinned}
              onChange={(event) => setPinned(event.target.checked)}
              className="size-5 accent-brand"
            />
            <span>{t('announce.pin')}</span>
          </label>
          <div className="flex flex-wrap items-center gap-3">
            <Button
              variant="primary"
              size="lg"
              disabled={busy || title.trim() === ''}
              onClick={() => void post()}
            >
              {busy ? t('announce.posting') : t('announce.post')}
            </Button>
            {failure !== null && (
              <span role="alert" className="text-danger">
                {failure}
              </span>
            )}
          </div>
        </div>
      </Card>

      <section className="mt-8">
        <SectionTitle>{t('announce.liveTitle')}</SectionTitle>
        {rows.length === 0 ? (
          <div className="mt-3">
            <Empty>{t('announce.none')}</Empty>
          </div>
        ) : (
          <ul className="mt-3 flex flex-col gap-2">
            {rows.map((row) => (
              <li
                key={row.id}
                className="flex flex-wrap items-start gap-3 rounded-2xl border border-line bg-surface-2 px-4 py-3"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold">{row.data.title}</span>
                    {row.data.pinned && <Badge tone="brand">{t('home.pinned')}</Badge>}
                  </div>
                  {row.data.body !== '' && (
                    <p className="mt-1 text-sm text-muted">{row.data.body}</p>
                  )}
                </div>
                <Button variant="danger" onClick={() => void remove(row.id, row.data.title)}>
                  {t('announce.delete')}
                </Button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </section>
  );
}
