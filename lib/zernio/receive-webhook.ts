import { NextResponse } from 'next/server';
import { z } from 'zod';
import type { InstagramAccount } from '@/app/generated/prisma/client';
import { normalizeZernioEvent, verifyZernioSignature } from '@/lib/zernio/normalize-event';
import { processInstagramWebhook } from '@/lib/queue/process-webhook';

const eventEnvelopeSchema = z.object({ account: z.object({ id: z.string().min(1), platform: z.literal('instagram') }) });

/**
 * Shared by the per-workspace and the instance-wide Zernio webhooks. Verifies the
 * signature over the exact body, then hands the event to every OpenReply account
 * `findAccounts` returns for its Zernio account id. Zernio subscriptions are
 * account-wide, so callers scope the lookup: other profiles are dropped here,
 * before any payload is persisted.
 */
export async function receiveZernioWebhook({ request, secret, findAccounts }: {
  request: Request;
  secret: string;
  findAccounts: (zernioAccountId: string) => Promise<InstagramAccount[]>;
}) {
  const rawBody = await request.text();
  if (!verifyZernioSignature({ rawBody, signature: request.headers.get('x-zernio-signature'), secret })) {
    return NextResponse.json({ error: 'Invalid signature' }, { status: 401 });
  }
  let payload: unknown;
  try { payload = JSON.parse(rawBody); } catch { return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 }); }
  const parsed = eventEnvelopeSchema.safeParse(payload);
  if (!parsed.success) return NextResponse.json({ success: true, ignored: true });
  const accounts = await findAccounts(parsed.data.account.id);
  let handled = false;
  for (const account of accounts) {
    const normalized = normalizeZernioEvent({ payload, account });
    if (!normalized) continue;
    try {
      await processInstagramWebhook({ payload: normalized, provider: 'ZERNIO', workspaceId: account.workspaceId });
      handled = true;
    } catch {
      return NextResponse.json({ error: 'Webhook processing failed; retry delivery.' }, { status: 500 });
    }
  }
  return NextResponse.json(handled ? { success: true } : { success: true, ignored: true });
}
