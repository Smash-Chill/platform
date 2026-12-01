// The owner list (D-09, SECURITY.md section 1).
//
// Owners are hard-coded in both rules files and changed only by a reviewed pull request
// and a deploy. This copy exists so the app can show the right screen without a read;
// it is NOT a security boundary. The rules decide, and they have their own copy.
//
// Changing an owner means editing: firebase/firestore.rules, firebase/database.rules.json,
// this file, and OPERATIONS.md section 1 — in one pull request.

export const OWNER_EMAILS: readonly string[] = [
  'smashandchill26@gmail.com',
  'darshansadashiva@gmail.com',
];

export function isOwnerEmail(email: string | null | undefined): boolean {
  return email !== null && email !== undefined && OWNER_EMAILS.includes(email.toLowerCase());
}
