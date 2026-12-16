import { createHmac } from 'node:crypto';
import { beforeEach, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ findMany: vi.fn(), process: vi.fn() }));
vi.mock('@/lib/db/client', () => ({ prisma: { instagramAccount: { findMany: mocks.findMany } } }));
vi.mock('@/lib/queue/process-webhook', () => ({ processInstagramWebhook: mocks.process }));
import { POST } from '@/app/api/zernio/webhook/route';

const SECRET = 's'.repeat(40);
const comment = {
  id: 'evt1', event: 'comment.received', account: { id: 'za1', platform: 'instagram' },
  comment: { id: 'c1', platformPostId: 'p1', text: 'LINK', author: { id: 'fan', username: 'fan' } },
};
const account = { id: 'acc', workspaceId: 'ws-a', provider: 'ZERNIO', zernioAccountId: 'za1', instagramId: 'ig1' };

function delivery(body: unknown, secret = SECRET) {
  const rawBody = JSON.stringify(body);
  return new Request('https://open.example/api/zernio/webhook', {
    method: 'POST', body: rawBody,
    headers: { 'x-zernio-signature': createHmac('sha256', secret).update(rawBody).digest('hex') },
  });
}

beforeEach(() => {
  vi.resetAllMocks();
  vi.unstubAllEnvs();
  vi.stubEnv('ZERNIO_WEBHOOK_SECRET', SECRET);
  mocks.findMany.mockResolvedValue([account]);
});

it('routes the event to the workspace that imported the account', async () => {
  const response = await POST(delivery(comment));
  expect(await response.json()).toEqual({ success: true });
  expect(mocks.findMany).toHaveBeenCalledWith({ where: { provider: 'ZERNIO', zernioAccountId: 'za1' } });
  expect(mocks.process).toHaveBeenCalledWith(expect.objectContaining({ provider: 'ZERNIO', workspaceId: 'ws-a' }));
});

it('drops events for accounts no workspace imported', async () => {
  mocks.findMany.mockResolvedValue([]);
  expect(await (await POST(delivery(comment))).json()).toEqual({ success: true, ignored: true });
  expect(mocks.process).not.toHaveBeenCalled();
});

it('rejects a body signed with any other secret', async () => {
  const response = await POST(delivery(comment, 'w'.repeat(40)));
  expect(response.status).toBe(401);
  expect(mocks.findMany).not.toHaveBeenCalled();
});

it('does not exist unless the instance opted in', async () => {
  vi.stubEnv('ZERNIO_WEBHOOK_SECRET', '');
  expect((await POST(delivery(comment))).status).toBe(404);
  expect(mocks.findMany).not.toHaveBeenCalled();
});

it('asks Zernio to retry when processing fails', async () => {
  mocks.process.mockRejectedValue(new Error('redis down'));
  expect((await POST(delivery(comment))).status).toBe(500);
});
