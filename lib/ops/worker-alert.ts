import { z } from "zod";

import {
  zernioHttpFailureSchema,
  type ZernioHttpFailure,
} from "@/lib/zernio/http-failure";

export interface WorkerAlert {
  id: string;
  level: "warning" | "error";
  message: string;
  jobId: string | null;
  instagramAccountId: string | null;
  commentId: string | null;
  attemptsMade: number | null;
  createdAt: string;
  zernio: ZernioHttpFailure | null;
}

export const WORKER_JOB_MESSAGE_PREFIX = "DM worker job ";

const workerEventPayloadSchema = z.object({
  jobId: z.string().nullish().catch(null),
  instagramAccountId: z.string().nullish().catch(null),
  commentId: z.string().nullish().catch(null),
  attemptsMade: z.number().int().nonnegative().nullish().catch(null),
  zernio: zernioHttpFailureSchema.nullish().catch(null),
});

export function serializeWorkerAlert(event: {
  id: string;
  message: string;
  createdAt: Date;
  payload: unknown;
}): WorkerAlert {
  const payload = workerEventPayloadSchema.safeParse(event.payload).data;
  const message = event.message.replace(/^DM worker job .*? failed: /, "");
  const legacyStatus = Number(message.match(/^Zernio request failed \(HTTP ([345]\d\d)\)$/)?.[1]);
  // The client also used 502 for network failures and unreadable responses.
  const legacyZernio =
    Number.isInteger(legacyStatus) && legacyStatus !== 502
      ? { status: legacyStatus, operation: null, retryAfterSeconds: null }
      : null;

  return {
    id: event.id,
    level: "error",
    message,
    jobId: payload?.jobId ?? null,
    instagramAccountId: payload?.instagramAccountId ?? null,
    commentId: payload?.commentId ?? null,
    attemptsMade: payload?.attemptsMade ?? null,
    createdAt: event.createdAt.toISOString(),
    zernio: payload?.zernio ?? legacyZernio,
  };
}
