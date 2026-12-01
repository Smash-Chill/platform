// WhatsApp share text and court calls (P6.11, FR-RES/UI_SPEC section 4).
//
// Plain text, built here rather than in a screen, so the wording is consistent and
// testable. Never include a phone number (non-negotiable 8).

export interface ShareMatch {
  readonly number: number;
  readonly nameA: string;
  readonly nameB: string;
  readonly games: readonly (readonly [number, number])[];
  readonly winner: 'A' | 'B' | null;
  readonly roundName: string;
}

/** A results message for a WhatsApp group. */
export function resultsMessage(options: {
  readonly tournamentName: string;
  readonly matches: readonly ShareMatch[];
  readonly publicUrl: string;
}): string {
  const lines = [`*${options.tournamentName}* results`, ''];
  for (const match of options.matches) {
    const score = match.games.map(([a, b]) => `${String(a)}-${String(b)}`).join(', ');
    const winner = match.winner === 'A' ? match.nameA : match.winner === 'B' ? match.nameB : '';
    lines.push(
      `${match.roundName} M${String(match.number)}: ${match.nameA} v ${match.nameB}` +
        (score === '' ? '' : ` — ${score}`) +
        (winner === '' ? '' : ` (${winner})`),
    );
  }
  lines.push('', `Live scores: ${options.publicUrl}`);
  return lines.join('\n');
}

/** A standings message, one group per block. */
export function standingsMessage(options: {
  readonly tournamentName: string;
  readonly groups: readonly {
    readonly name: string;
    readonly rows: readonly { readonly name: string; readonly won: number; readonly lost: number; readonly diff: number }[];
  }[];
  readonly publicUrl: string;
}): string {
  const lines = [`*${options.tournamentName}* standings`, ''];
  for (const group of options.groups) {
    lines.push(`*${group.name}*`);
    group.rows.forEach((row, index) => {
      const diff = row.diff > 0 ? `+${String(row.diff)}` : String(row.diff);
      lines.push(
        `${String(index + 1)}. ${row.name} — ${String(row.won)}W ${String(row.lost)}L ${diff}`,
      );
    });
    lines.push('');
  }
  lines.push(`Full tables: ${options.publicUrl}`);
  return lines.join('\n');
}

/** A court call, for reading out or sending to the group. */
export function courtCallMessage(options: {
  readonly courtId: string;
  readonly nameA: string;
  readonly nameB: string;
  readonly matchNumber: number;
}): string {
  return (
    `*Court ${options.courtId}* — M${String(options.matchNumber)}\n` +
    `${options.nameA} v ${options.nameB}\n` +
    'Please come to court now.'
  );
}

/** Opens WhatsApp with the message prepared. Works on a phone and on desktop. */
export function shareToWhatsApp(message: string): void {
  window.open(`https://wa.me/?text=${encodeURIComponent(message)}`, '_blank', 'noopener');
}
