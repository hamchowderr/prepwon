import { hkdfSync } from 'node:crypto';

import { decryptToken, type EncryptedTokenData, encryptToken } from '@chat-adapter/shared';

/**
 * Keeps a company's own sign-in unreadable at rest (AES-256-GCM). The key is
 * made from the server's secret and the company's id, so what one company
 * saved never opens for another.
 */
const keyFor = (secret: string, orgId: string) => Buffer.from(hkdfSync('sha256', secret, '', `prepwon crm access ${orgId}`, 32));

export function sealAccess(text: string, secret: string, orgId: string): string {
  return JSON.stringify(encryptToken(text, keyFor(secret, orgId)));
}

/** Null when it was sealed for another company, under another secret, or changed since. */
export function openAccess(sealed: string, secret: string, orgId: string): string | null {
  try {
    return decryptToken(JSON.parse(sealed) as EncryptedTokenData, keyFor(secret, orgId));
  } catch {
    return null;
  }
}
