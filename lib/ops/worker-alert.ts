import { z } from "zod";

const zernioOperations = [
  "Send direct message",
  "Send private reply",
  "Reply to comment",
  "Read comments",
  "Check follower status",
  "Read posts",
  "Read accounts",
  "Read conversations",
  "Read conversation messages",
  "Read analytics",
  "Read follower history",
  "Read profiles",
  "Read webhook settings",
  "Update webhook settings",
] as const;

const zernioHttpFailureSchema = z.object({
  status: z.number().int().min(300).max(599),
  operation: z.enum(zernioOperations).nullable(),
  retryAfterSeconds: z.number().int().nonnegative().nullable(),
});

export type ZernioHttpFailure = z.infer<typeof zernioHttpFailureSchema>;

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

  return {
    id: event.id,
    level: "error",
    message: event.message.replace(/^DM worker job .*? failed: /, ""),
    jobId: payload?.jobId ?? null,
    instagramAccountId: payload?.instagramAccountId ?? null,
    commentId: payload?.commentId ?? null,
    attemptsMade: payload?.attemptsMade ?? null,
    createdAt: event.createdAt.toISOString(),
    zernio: payload?.zernio ?? null,
  };
}
