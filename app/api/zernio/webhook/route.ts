import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db/client';
import { getZernioSharedWebhookSecret } from '@/lib/env';
import { receiveZernioWebhook } from '@/lib/zernio/receive-webhook';

// The instance-wide subscription (ZERNIO_WEBHOOK_SECRET). One webhook per Zernio
// account serves every workspace: the event goes to the workspace that imported
// the account it names, and is dropped when no workspace did.
export async function POST(request: Request) {
  const secret = getZernioSharedWebhookSecret();
  if (!secret) return NextResponse.json({ error: 'Unknown subscription' }, { status: 404 });
  return receiveZernioWebhook({
    request,
    secret,
    findAccounts: zernioAccountId => prisma.instagramAccount.findMany({ where: { provider: 'ZERNIO', zernioAccountId } }),
  });
}
