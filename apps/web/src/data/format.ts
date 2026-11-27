// Saving a category's format, once the entries are known.
//
// The format is the group count, how many qualify, and the scoring rules per round. It is
// chosen after registration closes (see packages/engine/src/format.ts for why) and it is
// only ever written while the category is still open: after the draw is locked, every
// match already carries its own snapshot of the rules (non-negotiable 7) and changing the
// category would be a lie, because nothing would read it.

import { doc, runTransaction, serverTimestamp } from 'firebase/firestore';
import { docPaths, type StageConfig } from '@snc/engine';
import { db } from '../firebase/app.ts';

export class FormatLockedError extends Error {
  constructor() {
    super('category-locked');
    this.name = 'FormatLockedError';
  }
}

/**
 * Write the stages onto a category, with an audit entry in the same transaction.
 *
 * A transaction rather than a batch: the status check and the write have to happen
 * together, or two admins editing the format while a third locks the draw could write
 * stages onto a category that is no longer open.
 */
export async function saveFormat(options: {
  readonly tournamentId: string;
  readonly categoryId: string;
  readonly stages: readonly StageConfig[];
  readonly summary: string;
  readonly adminEmail: string;
}): Promise<void> {
  const categoryRef = doc(db, docPaths.category(options.tournamentId, options.categoryId));

  await runTransaction(db, async (transaction) => {
    const snapshot = await transaction.get(categoryRef);
    if (!snapshot.exists()) throw new Error('category-missing');
    if ((snapshot.data() as { status?: string }).status !== 'open') throw new FormatLockedError();

    transaction.update(categoryRef, {
      stages: options.stages,
      updatedAt: serverTimestamp(),
    });

    const auditId = `formatSet-${options.categoryId}-${String(Date.now())}`;
    transaction.set(doc(db, docPaths.auditEntry(options.tournamentId, auditId)), {
      at: serverTimestamp(),
      by: options.adminEmail,
      byName: options.adminEmail,
      role: 'admin',
      action: 'formatSet',
      targetId: options.categoryId,
      reason: options.summary,
    });
  });
}
