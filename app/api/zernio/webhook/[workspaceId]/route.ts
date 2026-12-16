import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db/client';
import { decryptToken } from '@/lib/meta/oauth';
import { receiveZernioWebhook } from '@/lib/zernio/receive-webhook';

export async function POST(request: Request, segmentData: { params: Promise<{ workspaceId: string }> }) {
  const { workspaceId } = await segmentData.params;
  const connection = await prisma.zernioConnection.findUnique({ where: { workspaceId } });
  if (!connection?.webhookId) return NextResponse.json({ error: 'Unknown subscription' }, { status: 404 });
  return receiveZernioWebhook({
    request,
    secret: decryptToken(connection.webhookSecret),
    findAccounts: zernioAccountId => prisma.instagramAccount.findMany({ where: { workspaceId, provider: 'ZERNIO', zernioAccountId }, take: 1 }),
  });
}
