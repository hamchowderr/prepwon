import { Webhook } from 'standardwebhooks'

export type WebhookHeaders = Record<string, string | undefined>

/**
 * Verifies a request signed by Recall. Recall signs with Svix's scheme, which is the
 * Standard Webhooks spec: `webhook-*` headers for the workspace verification secret,
 * `svix-*` headers for a dashboard endpoint secret (both `whsec_...`).
 * https://docs.recall.ai/docs/authenticating-requests-from-recallai
 * `standardwebhooks` does the HMAC, the constant-time compare, multi-signature rotation
 * and the five-minute replay window. Returns false instead of throwing.
 * Header names must be lower case. `payload` is the raw request body.
 */
export function verifyRecallWebhook(secret: string, headers: WebhookHeaders, payload: string | null): boolean {
  if (!secret?.startsWith('whsec_')) return false
  const id = headers['webhook-id'] ?? headers['svix-id']
  const ts = headers['webhook-timestamp'] ?? headers['svix-timestamp']
  const sig = headers['webhook-signature'] ?? headers['svix-signature']
  if (!id || !ts || !sig) return false
  try {
    new Webhook(secret).verify(payload ?? '', { 'webhook-id': id, 'webhook-timestamp': ts, 'webhook-signature': sig }, { jsonParse: false })
    return true
  } catch {
    return false
  }
}

/** Signs a payload the way Recall does. For tests and local webhook replays. */
export function signRecallWebhook(secret: string, id: string, timestampSeconds: number, payload: string): string {
  return new Webhook(secret).sign(id, new Date(timestampSeconds * 1000), payload)
}
