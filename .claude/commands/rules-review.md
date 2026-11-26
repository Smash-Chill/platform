Review the security rules against docs/SECURITY.md.

1. Read both rules files and docs/SECURITY.md.
2. For each item in the rules test checklist (section 7), report whether a test exists
   and passes.
3. Check every path against the permission matrix (section 2). Report anything readable
   or writable beyond what the matrix allows.
4. Confirm phone numbers and PINs can never be read without admin rights.
5. Confirm referee writes always check the claim, the lock and the version.
6. List gaps with a suggested fix and test. Do not edit the rules until approved.
