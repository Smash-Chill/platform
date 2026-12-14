/**
 * What kind of match this is, from the fields every match already carries.
 *
 * Group matches have a group; knockout matches have none and a round name written when
 * the draw was locked: "R16", "QF", "SF", "Final", "3rd place" or "Round of 32".
 */
export type MatchKind = 'group' | 'knockout' | 'qf' | 'sf' | 'third' | 'final';

export function matchKind(match: { readonly groupId: string; readonly roundName: string }): MatchKind {
  if (match.groupId !== '') return 'group';
  switch (match.roundName) {
    case 'Final':
      return 'final';
    case 'SF':
      return 'sf';
    case 'QF':
      return 'qf';
    case '3rd place':
      return 'third';
    default:
      return 'knockout';
  }
}

/** The round of a plain knockout match as a reader would say it: "R16" becomes "Round of 16". */
export const knockoutRound = (roundName: string): string => (roundName === 'R16' ? 'Round of 16' : roundName);
