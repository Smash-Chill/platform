// Court claim validation (SECURITY.md section 3).
//
// These are the same limits the security rules enforce. They live here so the referee
// screen can refuse bad input before a round trip, and so a change to one has an obvious
// counterpart: if a limit moves, it moves in `firestore.rules`, `database.rules.json`
// and here, in one commit.

export const PIN_LENGTH = 6;
export const REFEREE_NAME_MIN = 1;
export const REFEREE_NAME_MAX = 40;

/** Exactly six digits, as the rules require. */
export function isValidPin(pin: string): boolean {
  // Spelled out rather than built from PIN_LENGTH: a dynamic pattern in a template
  // literal silently loses the backslash in \d and matches the letter d instead.
  return pin.length === PIN_LENGTH && /^[0-9]+$/.test(pin);
}

/** 1 to 40 characters once trimmed. The name goes in the audit log, so it must be real. */
export function isValidRefereeName(name: string): boolean {
  const trimmed = name.trim();
  return trimmed.length >= REFEREE_NAME_MIN && trimmed.length <= REFEREE_NAME_MAX;
}

export type ClaimProblem = 'pin' | 'name' | null;

/** The first problem with a claim attempt, for the screen to show inline. */
export function claimProblem(pin: string, name: string): ClaimProblem {
  if (!isValidPin(pin)) return 'pin';
  if (!isValidRefereeName(name)) return 'name';
  return null;
}

/**
 * Whether a claim record still belongs to this device.
 *
 * The newest valid claim replaces the old one (D-08), so a device that no longer appears
 * in the record has been taken over and must stop scoring.
 */
export function holdsClaim(
  claim: { readonly deviceId: string } | null | undefined,
  deviceId: string,
): boolean {
  return claim !== null && claim !== undefined && claim.deviceId === deviceId;
}
