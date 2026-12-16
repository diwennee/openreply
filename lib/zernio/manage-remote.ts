import { z } from 'zod';
import { zernioInstagramId } from './account-id';
import { zernioRequest } from './client';

const profilesSchema = z.object({ profiles: z.array(z.object({ _id: z.string(), name: z.string() })) });
const accountsSchema = z.object({ accounts: z.array(z.object({
  _id: z.string(), platform: z.string(), profileId: z.union([z.string(), z.object({ _id: z.string() })]),
  platformUserId: z.string().optional(), username: z.string(), displayName: z.string().nullish(), isActive: z.boolean().optional(),
  metadata: z.object({ instagramScopedId: z.string().optional() }).nullish(),
})) });
const webhooksSchema = z.object({ webhooks: z.array(z.object({ _id: z.string(), url: z.string() })) });
const EVENTS = ['comment.received', 'message.received', 'message.read'];

export async function listProfiles(apiKey: string) {
  const data = profilesSchema.parse(await zernioRequest({ apiKey, path: '/profiles' }));
  return data.profiles.map(p => ({ id: p._id, name: p.name }));
}

export async function listInstagramAccounts({ apiKey, profileId }: { apiKey: string; profileId: string }) {
  const data = accountsSchema.parse(await zernioRequest({ apiKey, path: `/accounts?profileId=${encodeURIComponent(profileId)}&platform=instagram` }));
  return data.accounts.filter(a => a.platform === 'instagram' && a.isActive !== false && a.platformUserId && (typeof a.profileId === 'string' ? a.profileId : a.profileId._id) === profileId)
    .map(a => ({ id: a._id, instagramId: zernioInstagramId(a)!, username: a.username, name: a.displayName ?? null }));
}

export async function listWebhooks(apiKey: string) {
  return webhooksSchema.parse(await zernioRequest({ apiKey, path: '/webhooks/settings' })).webhooks;
}

export function webhookUrl({ baseUrl, workspaceId }: { baseUrl: string; workspaceId: string }) {
  return new URL(`/api/zernio/webhook/${encodeURIComponent(workspaceId)}`, baseUrl).toString();
}

const SHARED_WEBHOOK_PATH = '/api/zernio/webhook';

export function sharedWebhookUrl(baseUrl: string) {
  return new URL(SHARED_WEBHOOK_PATH, baseUrl).toString();
}

/** True for the instance-wide subscription, whatever public URL it was saved under. */
export function isSharedWebhookUrl(url: string) {
  try {
    return new URL(url).pathname.replace(/\/+$/, '') === SHARED_WEBHOOK_PATH;
  } catch {
    return false;
  }
}

function isWorkspaceWebhookUrl(url: string, workspaceId: string) {
  try {
    return new URL(url).pathname === `${SHARED_WEBHOOK_PATH}/${encodeURIComponent(workspaceId)}`;
  } catch {
    return false;
  }
}

async function saveWebhook({ apiKey, url, secret, existingId }: { apiKey: string; url: string; secret: string; existingId?: string }) {
  const body = { name: 'OpenReply', url, secret, events: EVENTS, isActive: true };
  if (existingId) {
    await zernioRequest({ apiKey, path: '/webhooks/settings', method: 'PUT', body: { ...body, _id: existingId } });
    return existingId;
  }
  const result = z.object({ webhook: z.object({ _id: z.string() }) }).parse(
    await zernioRequest({ apiKey, path: '/webhooks/settings', method: 'POST', body }),
  );
  return result.webhook._id;
}

export async function ensureWebhook({ apiKey, workspaceId, secret, baseUrl, webhookId }: {
  apiKey: string; workspaceId: string; secret: string; baseUrl: string; webhookId?: string | null;
}) {
  const url = webhookUrl({ baseUrl, workspaceId });
  const webhooks = await listWebhooks(apiKey);
  // Never repoint the instance-wide subscription at one workspace: other workspaces still rely on it.
  const existing = webhooks.find(w => w._id === webhookId && !isSharedWebhookUrl(w.url)) ?? webhooks.find(w => w.url === url);
  return saveWebhook({ apiKey, url, secret, existingId: existing?._id });
}

/**
 * The instance-wide subscription for this Zernio account (see getZernioSharedWebhookSecret).
 * Every workspace on the same account reuses it. A workspace moving from its own webhook
 * drops that webhook, so events are not delivered twice.
 */
export async function ensureSharedWebhook({ apiKey, workspaceId, secret, baseUrl, webhookId }: {
  apiKey: string; workspaceId: string; secret: string; baseUrl: string; webhookId?: string | null;
}) {
  const url = sharedWebhookUrl(baseUrl);
  const webhooks = await listWebhooks(apiKey);
  const existing = webhooks.find(w => w.url === url) ?? webhooks.find(w => w._id === webhookId && isSharedWebhookUrl(w.url));
  const id = await saveWebhook({ apiKey, url, secret, existingId: existing?._id });
  const previous = webhooks.find(w => w._id === webhookId && w._id !== id && isWorkspaceWebhookUrl(w.url, workspaceId));
  if (previous) await zernioRequest({ apiKey, path: `/webhooks/settings?id=${encodeURIComponent(previous._id)}`, method: 'DELETE' });
  return id;
}
