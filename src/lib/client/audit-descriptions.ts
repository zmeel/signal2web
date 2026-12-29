import type { AuditEvent } from '#lib/server/accounts/audit-log.ts';

const descriptions: Record<AuditEvent, string> = {
  invite_created: 'Invite created',
  invite_revoked: 'Invite revoked',
  account_created: 'Account created',
  account_reset: 'Account reset',
  account_enrolled_again: 'Account set up again after a reset',
  account_recovered: 'Account recovered with the recovery code',
  account_disabled: 'Account disabled',
  account_enabled: 'Account enabled',
  account_deleted: 'Account deleted',
  signed_in: 'Signed in',
  signed_out: 'Signed out',
  sign_in_failed: 'Sign-in failed',
  recovery_failed: 'Recovery failed',
  session_revoked: 'Signed out another session',
  passkey_added: 'Passkey added',
  passkey_removed: 'Passkey removed',
  recovery_code_replaced: 'Recovery code replaced',
  passphrase_changed: 'Passphrase changed',
  pin_set: 'PIN set for a device',
  pin_removed: 'PIN of a device removed',
  pin_blocked: 'PIN of a device removed after too many wrong attempts',
  signal_linked: 'Signal account linked',
  signal_linked_again: 'Signal account linked again',
  signal_linking_failed: 'Linking a Signal account failed',
  signal_unlinked: 'Signal account unlinked'
};

export function describeEvent(event: AuditEvent): string {
  return descriptions[event];
}
