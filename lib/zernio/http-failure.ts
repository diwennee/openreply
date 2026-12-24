import { z } from "zod";

const operations = [
  [/^POST \/inbox\/conversations\/[^/]+\/messages$/, "Send direct message"],
  [/^POST \/inbox\/comments\/[^/]+\/[^/]+\/private-reply$/, "Send private reply"],
  [/^POST \/inbox\/comments\/[^/]+$/, "Reply to comment"],
  [/^GET \/inbox\/comments\/[^/]+$/, "Read comments"],
  [/^GET \/accounts\/[^/]+\/follow-status\/[^/]+$/, "Check follower status"],
  [/^GET \/accounts\/[^/]+\/posts$/, "Read posts"],
  [/^GET \/accounts$/, "Read accounts"],
  [/^GET \/inbox\/conversations$/, "Read conversations"],
  [/^GET \/inbox\/conversations\/[^/]+\/messages$/, "Read conversation messages"],
  [/^GET \/analytics$/, "Read analytics"],
  [/^GET \/analytics\/instagram\/follower-history$/, "Read follower history"],
  [/^GET \/profiles$/, "Read profiles"],
  [/^GET \/webhooks\/settings$/, "Read webhook settings"],
  [/^(POST|PUT) \/webhooks\/settings$/, "Update webhook settings"],
] as const;

function parseRetryAfter(header: string | null): number | null {
  const value = header?.trim();
  if (!value) return null;
  if (/^\d+$/.test(value)) {
    const seconds = Number(value);
    return Number.isSafeInteger(seconds) ? seconds : null;
  }
  if (!/^[A-Za-z]{3}.*\d{2}:\d{2}:\d{2}/.test(value)) return null;
  const date = Date.parse(value);
  return Number.isFinite(date)
    ? Math.max(0, Math.ceil((date - Date.now()) / 1000))
    : null;
}

export const zernioHttpFailureSchema = z.object({
  status: z.number().int().min(300).max(599),
  operation: z.enum(operations.map(([, operation]) => operation))
    .nullish()
    .catch(null)
    .transform((value) => value ?? null),
  retryAfterSeconds: z.number().int().nonnegative()
    .nullish()
    .catch(null)
    .transform((value) => value ?? null),
});

export type ZernioHttpFailure = z.infer<typeof zernioHttpFailureSchema>;

export function describeZernioHttpFailure(
  response: Response,
  method: string,
  path: string
): ZernioHttpFailure {
  const request = method + " " + path.split("?", 1)[0];
  return {
    status: response.status,
    operation: operations.find(([pattern]) => pattern.test(request))?.[1] ?? null,
    retryAfterSeconds: parseRetryAfter(response.headers.get("Retry-After")),
  };
}
