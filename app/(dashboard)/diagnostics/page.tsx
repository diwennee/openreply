"use client";

import { useI18n } from "@/lib/i18n/provider";
import type { WorkerAlert } from "@/lib/ops/worker-alert";
import { useEffect, useRef, useState } from "react";
import StatusBadge from "@/components/status-badge";

interface DiagnosticsData {
  queueCounts: Record<string, number>;
  workerHealth: {
    healthy: boolean;
    ageMs: number | null;
    heartbeat: {
      checkedAt: string;
      hostname?: string;
      pid: number;
      startedAt?: string;
    } | null;
  };
  workerAlerts: WorkerAlert[];
  webhookFailures: Array<{
    id: string;
    object: string | null;
    errorMessage: string | null;
    createdAt: string;
  }>;
  dmFailures: Array<{
    id: string;
    status: string;
    commentId: string;
    commentText: string;
    errorMessage: string | null;
    updatedAt: string;
    automation: { name: string };
  }>;
  tokenRefreshFailures: Array<{
    id: string;
    message: string;
    createdAt: string;
  }>;
  operationalEvents: Array<{
    id: string;
    source: string;
    level: string;
    message: string;
    createdAt: string;
    resolvedAt: string | null;
  }>;
}

function formatDate(value: string, locale: string) {
  return new Date(value).toLocaleString(locale);
}

function EmptyState({ label }: { label: string }) {
  return <p className="py-5 text-center text-sm text-muted">{label}</p>;
}

function Section({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section className="panel rounded p-4 sm:p-6">
      <h2 className="text-base font-semibold text-foreground">{title}</h2>
      <div className="mt-4">{children}</div>
    </section>
  );
}

function WorkerAlerts({ alerts }: { alerts: WorkerAlert[] }) {
  const { t, locale } = useI18n();
  const [selected, setSelected] = useState<WorkerAlert | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const opener = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (selected && dialog.current && !dialog.current.open) {
      dialog.current.showModal();
    }
  }, [selected]);

  function closeAlert() {
    dialog.current?.close();
    opener.current?.focus();
    opener.current = null;
    setSelected(null);
  }

  const legacyStatus = selected?.message.match(
    /^Zernio request failed \(HTTP ([345]\d\d)\)$/
  )?.[1];
  const httpStatus = selected?.zernio?.status ?? (legacyStatus ? Number(legacyStatus) : null);
  const rateLimited = httpStatus === 429;
  const retryDelay = selected?.zernio?.retryAfterSeconds;
  const fields = selected
    ? [
        [t("Occurred at"), formatDate(selected.createdAt, locale)],
        [t("Severity"), t(selected.level === "warning" ? "Warning" : "Error")],
        [t("Instagram account ID"), selected.instagramAccountId],
        [t("Comment ID"), selected.commentId],
        [t("Job ID"), selected.jobId],
        [t("Attempt"), selected.attemptsMade],
        ...(httpStatus === null
          ? []
          : [
              [t("HTTP status"), httpStatus],
              [t("Operation"), selected.zernio?.operation ? t(selected.zernio.operation) : null],
              [
                t("Provider retry delay"),
                retryDelay == null
                  ? null
                  : new Intl.NumberFormat(locale, { style: "unit", unit: "second" }).format(retryDelay),
              ],
            ]),
      ]
    : [];

  return (
    <Section title={t("Recent Worker Alerts")}>
      {alerts.length ? (
        <div className="space-y-3">
          {alerts.map((alert) => (
            <div key={alert.id} className="rounded border border-border bg-surface/50 p-4">
              <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1">
                <p id={`worker-alert-${alert.id}`} className="min-w-0 flex-1 wrap-break-word text-sm font-semibold text-foreground">
                  {alert.message}
                </p>
                <span className="shrink-0 rounded-full bg-error/10 px-2 py-1 text-xs font-semibold text-error">
                  {t(alert.level === "warning" ? "Warning" : "Error")}
                </span>
              </div>
              <div className="mt-2 flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
                <p className="text-xs text-muted">
                  {formatDate(alert.createdAt, locale)}
                  {alert.commentId ? ` · ${alert.commentId}` : ""}
                </p>
                <button
                  type="button"
                  aria-haspopup="dialog"
                  aria-describedby={`worker-alert-${alert.id}`}
                  className="min-h-8 rounded px-1 text-xs font-semibold text-foreground underline underline-offset-4 hover:text-accent-hover"
                  onClick={(event) => {
                    opener.current = event.currentTarget;
                    setSelected(alert);
                  }}
                >
                  {t("Learn more")}
                </button>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <EmptyState label={t("No worker alerts recorded.")} />
      )}

      <dialog
        ref={dialog}
        aria-labelledby="worker-alert-title"
        aria-describedby="worker-alert-description"
        onCancel={(event) => {
          event.preventDefault();
          closeAlert();
        }}
        className="inset-0 m-auto max-h-[calc(100dvh_-_2rem)] w-[calc(100%_-_2rem)] max-w-lg overflow-y-auto rounded border border-border bg-background p-5 text-foreground shadow-lg backdrop:bg-black/50 sm:p-6"
      >
        <div className="flex items-start justify-between gap-3">
          <h3 id="worker-alert-title" className="text-lg font-semibold">
            {t(rateLimited ? "Zernio rate limit" : "Worker alert details")}
          </h3>
          <button
            type="button"
            onClick={closeAlert}
            className="shrink-0 rounded border border-border px-3 py-1.5 text-sm font-semibold hover:bg-surface"
          >
            {t("Close")}
          </button>
        </div>
        <p id="worker-alert-description" className="mt-2 wrap-break-word text-sm text-muted">
          {rateLimited
            ? t("Zernio rejected the request because a request limit was reached.")
            : selected?.message}
        </p>
        <dl className="mt-4 divide-y divide-border border-y border-border text-sm">
          {fields.map(([name, value]) => (
            <div key={name} className="grid gap-1 py-2 sm:grid-cols-2 sm:gap-4">
              <dt className="font-medium">{name}</dt>
              <dd className="min-w-0 wrap-break-word text-muted">{value ?? t("Not recorded")}</dd>
            </div>
          ))}
        </dl>
      </dialog>
    </Section>
  );
}

export default function DiagnosticsPage() {
  const { t, label, locale } = useI18n();
  const [data, setData] = useState<DiagnosticsData | null>(null);
  const [loading, setLoading] = useState(true);

  async function refreshDiagnostics() {
    setLoading(true);
    const response = await fetch("/api/admin/diagnostics");
    const payload = await response.json();
    if (payload.success) {
      setData(payload.data);
    }
    setLoading(false);
  }

  useEffect(() => {
    let active = true;

    async function loadInitialDiagnostics() {
      const response = await fetch("/api/admin/diagnostics");
      const payload = await response.json();
      if (active && payload.success) {
        setData(payload.data);
      }
      if (active) {
        setLoading(false);
      }
    }

    void loadInitialDiagnostics();

    return () => {
      active = false;
    };
  }, []);

  if (loading && !data) {
    return <div className="panel rounded p-8 h-64" />;
  }

  const workerAgeSeconds =
    data?.workerHealth.ageMs == null
      ? null
      : Math.round(data.workerHealth.ageMs / 1000);

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold text-foreground">
            {t("Production Diagnostics")}
          </h1>
          <p className="mt-1 text-sm text-muted">
            {t("Health, queues, webhook failures, billing events, and worker alerts.")}
          </p>
        </div>
        <button
          onClick={() => void refreshDiagnostics()}
          className="rounded border border-border bg-surface px-4 py-2 text-sm font-semibold text-foreground transition hover:border-border-hover"
        >
          {t("Refresh")}
        </button>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3">
        <div className="panel rounded p-4 sm:p-5">
          <p className="text-xs font-semibold uppercase text-muted">
            {t("Worker health")}
          </p>
          <p
            className={`mt-3 text-2xl font-bold ${
              data?.workerHealth.healthy ? "text-success" : "text-warning"
            }`}
          >
            {data?.workerHealth.healthy ? t("Healthy") : t("Needs attention")}
          </p>
          <p className="mt-2 text-xs text-muted">
            {workerAgeSeconds == null
              ? t("No heartbeat found")
              : t("Last heartbeat {seconds}s ago", { seconds: workerAgeSeconds })}
          </p>
        </div>
        {["waiting", "active", "delayed", "failed"].map((key) => (
          <div key={key} className="panel rounded p-4 sm:p-5">
            <p className="text-xs font-semibold uppercase text-muted">
              {t("Queue")} {label(key)}
            </p>
            <p className="mt-3 text-2xl font-bold text-foreground">
              {data?.queueCounts[key] ?? 0}
            </p>
          </div>
        ))}
      </div>

      <WorkerAlerts alerts={data?.workerAlerts ?? []} />

      <div className="grid gap-6 lg:grid-cols-2">
        <Section title={t("Campaign DM Failures And Skips")}>
          {data?.dmFailures.length ? (
            <div className="space-y-3">
              {data.dmFailures.map((item) => (
                <div key={item.id} className="border-b border-border pb-3 last:border-0">
                  <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1">
                    <p className="min-w-0 flex-1 truncate text-sm font-semibold text-foreground">
                      {item.automation.name}
                    </p>
                    <StatusBadge status={item.status} />
                  </div>
                  <p className="mt-1 truncate text-xs text-muted">
                    {item.commentText}
                  </p>
                  {item.errorMessage && (
                    <p className="mt-1 text-xs text-error">{item.errorMessage}</p>
                  )}
                </div>
              ))}
            </div>
          ) : (
            <EmptyState label={t("No DM failures or skips.")} />
          )}
        </Section>

        <Section title={t("Webhook Failures")}>
          {data?.webhookFailures.length ? (
            <div className="space-y-3">
              {data.webhookFailures.map((event) => (
                <div key={event.id} className="border-b border-border pb-3 last:border-0">
                  <p className="text-sm font-semibold text-foreground">
                    {event.object ?? t("Instagram webhook")}
                  </p>
                  <p className="mt-1 text-xs text-error">
                    {event.errorMessage ?? t("Unknown error")}
                  </p>
                  <p className="mt-1 text-xs text-muted">
                    {formatDate(event.createdAt, locale)}
                  </p>
                </div>
              ))}
            </div>
          ) : (
            <EmptyState label={t("No failed webhook events.")} />
          )}
        </Section>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Section title={t("Token Refresh Failures")}>
          {data?.tokenRefreshFailures.length ? (
            <div className="space-y-3">
              {data.tokenRefreshFailures.map((event) => (
                <div key={event.id} className="border-b border-border pb-3 last:border-0">
                  <p className="text-sm font-semibold text-foreground">
                    {event.message}
                  </p>
                  <p className="mt-1 text-xs text-muted">
                    {formatDate(event.createdAt, locale)}
                  </p>
                </div>
              ))}
            </div>
          ) : (
            <EmptyState label={t("No token refresh failures.")} />
          )}
        </Section>

      </div>

      <Section title={t("Operational Event Timeline")}>
        {data?.operationalEvents.length ? (
          <div className="space-y-3">
            {data.operationalEvents.map((event) => (
              <div key={event.id} className="grid gap-2 border-b border-border pb-3 last:border-0 sm:grid-cols-[140px_1fr_auto]">
                <p className="text-xs font-semibold text-muted">{event.source}</p>
                <p className="text-sm text-foreground">{event.message}</p>
                <p className="text-xs text-muted">{formatDate(event.createdAt, locale)}</p>
              </div>
            ))}
          </div>
        ) : (
          <EmptyState label={t("No operational events recorded.")} />
        )}
      </Section>
    </div>
  );
}
