import { knockoutRound, matchKind, type MatchKind } from '../data/matchKind.ts';
import { useT } from '../i18n/index.tsx';

/**
 * A pill saying what kind of match this is, one look per kind so it reads at a glance and
 * from across a hall: grey for group stage, blue for earlier knockout rounds, teal for
 * quarter-finals, violet for semi-finals, bronze for the third-place match and a gold
 * trophy for the final. Solid colours, so it is legible on both the white pages and the
 * black TV cards. Sized from the surrounding text (em), so the caller sets the size.
 */
const LOOK: Record<MatchKind, string> = {
  group: 'bg-[#6b7280] text-white',
  knockout: 'bg-[#2563eb] text-white',
  qf: 'bg-[#0d9488] text-white',
  sf: 'bg-[#7c3aed] text-white',
  third: 'bg-[#b45309] text-white',
  final: 'bg-gradient-to-r from-[#fde68a] via-[#fbbf24] to-[#f59e0b] text-[#3b2a00] shadow-[0_0_0.9em_rgba(245,158,11,0.55)]',
};

const ICON: Record<MatchKind, string | null> = {
  group: null,
  knockout: 'M4 6h5v5H4zM4 15h5v5H4zM9 8.5h4v9h-4M13 13h6',
  qf: 'M4 6h5v5H4zM4 15h5v5H4zM9 8.5h4v9h-4M13 13h6',
  sf: 'M4 6h5v5H4zM4 15h5v5H4zM9 8.5h4v9h-4M13 13h6',
  third: 'M12 15a5 5 0 1 0 0-10 5 5 0 0 0 0 10ZM9 14l-2 6 5-2 5 2-2-6',
  final: 'M7 4h10v4a5 5 0 0 1-10 0V4ZM7 6H4v1a3 3 0 0 0 3 3M17 6h3v1a3 3 0 0 1-3 3M12 13v4M8 20h8M10 17h4',
};

export function MatchKindTag({
  groupId,
  roundName,
  className = '',
}: {
  readonly groupId: string;
  readonly roundName: string;
  readonly className?: string;
}) {
  const t = useT();
  const kind = matchKind({ groupId, roundName });
  const label = kind === 'knockout' ? knockoutRound(roundName) : t(`kind.${kind}`);
  const icon = ICON[kind];

  return (
    <span
      className={`inline-flex shrink-0 items-center gap-[0.35em] whitespace-nowrap rounded-full px-[0.75em] py-[0.18em] font-extrabold uppercase leading-none tracking-[0.08em] ${LOOK[kind]} ${className}`}
    >
      {icon !== null && (
        <svg viewBox="0 0 24 24" className="size-[1.15em]" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d={icon} />
        </svg>
      )}
      {label}
    </span>
  );
}
