import { beforeEach, expect, it, vi } from "vitest";

const { getWorkspace, findOperationalEvents } = vi.hoisted(() => ({
  getWorkspace: vi.fn(),
  findOperationalEvents: vi.fn(),
}));

vi.mock("@/lib/auth", () => ({ getCurrentWorkspaceId: getWorkspace }));
vi.mock("@/lib/db/client", () => ({
  prisma: {
    dmLog: { findMany: async () => [] },
    webhookEvent: { findMany: async () => [] },
    operationalEvent: { findMany: findOperationalEvents },
  },
}));
vi.mock("@/lib/queue/client", () => ({
  getDMQueue: () => ({ getJobCounts: async () => ({ failed: 0 }) }),
}));
vi.mock("@/lib/ops/worker-health", () => ({
  getWorkerHealth: async () => ({ healthy: true }),
}));

import { GET } from "@/app/api/admin/diagnostics/route";

const createdAt = new Date("2026-12-24T10:00:00Z");
const message = "DM worker job job-1 failed: Zernio request failed (HTTP 429)";
const events = [
  {
    id: "new",
    workspaceId: "ours",
    message,
    createdAt,
    payload: {
      jobId: "job-1",
      commentId: "comment-1",
      instagramAccountId: "account-1",
      attemptsMade: 2,
      zernio: {
        status: 429,
        operation: "Send private reply",
        retryAfterSeconds: 60,
        headers: "discarded",
      },
      body: "discarded",
    },
  },
  { id: "old", workspaceId: "ours", message, createdAt, payload: { jobId: "job-1" } },
  {
    id: "partial",
    workspaceId: "ours",
    message: "DM worker job job-2 failed: Message delivery is unconfirmed.",
    createdAt,
    payload: { zernio: { status: 503, operation: "Unknown operation" } },
  },
  {
    id: "network",
    workspaceId: "ours",
    message: "DM worker job job-3 failed: Zernio request failed (HTTP 502)",
    createdAt,
    payload: null,
  },
  { id: "other", workspaceId: "theirs", message, createdAt, payload: null },
  { id: "unassigned", workspaceId: null, message, createdAt, payload: null },
];

beforeEach(() => {
  vi.clearAllMocks();
  getWorkspace.mockResolvedValue("ours");
  findOperationalEvents.mockImplementation(async ({ where }) => {
    if (where.source !== "WORKER") return [];
    return events.filter((event) =>
      event.workspaceId === where.workspaceId &&
      event.message.startsWith(where.message.startsWith)
    );
  });
});

it("serves new and legacy alerts only for the authorized workspace", async () => {
  const response = await GET();
  const { data } = await response.json();

  expect(data.workerAlerts).toEqual([
    {
      id: "new",
      level: "error",
      message: "Zernio request failed (HTTP 429)",
      createdAt: createdAt.toISOString(),
      jobId: "job-1",
      commentId: "comment-1",
      instagramAccountId: "account-1",
      attemptsMade: 2,
      zernio: { status: 429, operation: "Send private reply", retryAfterSeconds: 60 },
    },
    {
      id: "old",
      level: "error",
      message: "Zernio request failed (HTTP 429)",
      createdAt: createdAt.toISOString(),
      jobId: "job-1",
      commentId: null,
      instagramAccountId: null,
      attemptsMade: null,
      zernio: { status: 429, operation: null, retryAfterSeconds: null },
    },
    expect.objectContaining({
      id: "partial",
      zernio: { status: 503, operation: null, retryAfterSeconds: null },
    }),
    expect.objectContaining({ id: "network", zernio: null }),
  ]);
  expect(findOperationalEvents).toHaveBeenCalledWith(expect.objectContaining({
    where: {
      OR: [{ workspaceId: "ours" }, { workspaceId: null, source: { not: "WORKER" } }],
    },
  }));
});

it("rejects requests without a workspace before loading alerts", async () => {
  getWorkspace.mockResolvedValue(null);
  expect((await GET()).status).toBe(401);
  expect(findOperationalEvents).not.toHaveBeenCalled();
});
