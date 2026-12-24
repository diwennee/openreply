import {
  MetaApiError,
  RateLimitError,
  TokenExpiredError,
} from "@/lib/meta/client";
import {
  describeZernioHttpFailure,
  type ZernioHttpFailure,
} from "@/lib/zernio/http-failure";

const httpFailures = new WeakMap<Error, ZernioHttpFailure>();

export function getZernioHttpFailure(error: unknown) {
  return error instanceof Error ? httpFailures.get(error) : undefined;
}

export function preserveZernioHttpFailure<T extends Error>(
  error: T,
  originalError: unknown
): T {
  const failure = getZernioHttpFailure(originalError);
  if (failure) httpFailures.set(error, failure);
  return error;
}

export class ZernioApiError extends MetaApiError {
  constructor(status: number) {
    super(
      status,
      undefined,
      undefined,
      `Zernio request failed (HTTP ${status})`
    );
    this.name = "ZernioApiError";
  }
}

export class ZernioDeliveryUnconfirmedError extends ZernioApiError {
  constructor(originalError?: ZernioApiError) {
    super(502);
    this.name = "ZernioDeliveryUnconfirmedError";
    this.message =
      "Message delivery is unconfirmed. Inspect the Instagram inbox before retrying.";
    preserveZernioHttpFailure(this, originalError);
  }
}

export async function zernioRequest<T>({
  apiKey,
  path,
  method = "GET",
  body,
  idempotencyKey,
}: {
  apiKey: string;
  path: string;
  method?: "GET" | "POST" | "PUT" | "DELETE";
  body?: unknown;
  idempotencyKey?: string;
}): Promise<T> {
  if (!path.startsWith("/") || path.startsWith("//"))
    throw new Error("Invalid Zernio API path");
  const response = await fetch(`https://zernio.com/api/v1${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
      ...(idempotencyKey ? { "Idempotency-Key": idempotencyKey } : {}),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    cache: "no-store",
    signal: AbortSignal.timeout(30_000),
  }).catch(() => {
    throw new ZernioApiError(502);
  });
  // Error bodies can contain platform credentials. Keep only normalized metadata.
  if (!response.ok) {
    const message = `Zernio request failed (HTTP ${response.status})`;
    let error: MetaApiError;
    if (response.status === 429) {
      error = new RateLimitError(message);
    } else if (response.status === 401) {
      error = new TokenExpiredError(message);
    } else {
      error = new ZernioApiError(response.status);
    }

    httpFailures.set(error, describeZernioHttpFailure(response, method, path));
    throw error;
  }
  if (response.status === 204) return undefined as T;
  return response.json().catch(() => {
    throw new ZernioApiError(502);
  }) as Promise<T>;
}
