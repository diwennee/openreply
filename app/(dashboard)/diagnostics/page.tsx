"use client";

import Link from "next/link";
import {
  ArrowClockwise,
  ArrowRight,
  Pulse,
  Stack,
  Timer,
  WarningCircle,
  Lightning,
} from "@phosphor-icons/react";
import { useI18n } from "@/lib/i18n/provider";
import { useEffect, useState } from "react";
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
  workerAlerts: Array<{
    level: string;
    message: string;
    jobId?: string;
    commentId?: string;
    createdAt: string;
  }>;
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

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="panel rounded p-4 sm:p-6">
      <h2 className="text-base font-semibold text-foreground">{title}</h2>
      <div className="mt-4">{children}</div>
    </section>
  );
}

export default function DiagnosticsPage() {
  const { t, label, locale } = useI18n();
  const [data, setData] = useState<DiagnosticsData | null>(null);
  const [loading, setLoading] = useState(true);

  const [revision, setRevision] = useState(0);
  useEffect(() => {
    const ctrl = new AbortController();
    fetch("/api/admin/diagnostics", { signal: ctrl.signal })
      .then((r) => r.json())
      .then((payload) => {
        if (!ctrl.signal.aborted) setData(payload.success ? payload.data : null);
      })
      .catch(() => {
        if (!ctrl.signal.aborted) setData(null);
      })
      .finally(() => {
        if (!ctrl.signal.aborted) setLoading(false);
      });
    return () => ctrl.abort();
  }, [revision]);
  function refreshDiagnostics() {
    setLoading(true);
    setRevision((n) => n + 1);
  }
  if (loading && !data) return <div className="card or-empty">{t("Loading…")}</div>;
  if (!data)
    return (
      <div className="card or-empty" role="alert">
        {t("Could not load data")}{" "}
        <button className="action" onClick={refreshDiagnostics}>
          {t("Refresh")}
        </button>
      </div>
    );
  const queueIcons = { waiting: Stack, active: Lightning, delayed: Timer, failed: WarningCircle };
  const workerAgeSeconds =
    data?.workerHealth.ageMs == null ? null : Math.round(data.workerHealth.ageMs / 1000);

  return (
    <div className="or-page">
      <div className="page-heading">
        <div>
          <h1 className="text-2xl font-bold text-foreground">{t("Production Diagnostics")}</h1>
          <p className="mt-1 text-sm text-muted">
            {t("Health, queues, webhook failures, billing events, and worker alerts.")}
          </p>
        </div>
        <div className="or-actions">
          <Link className="action" href="/logs?status=FAILED">
            {t("Failed")} · {t("DM Logs")}
            <ArrowRight size={16} />
          </Link>
          <button className="action" onClick={refreshDiagnostics} disabled={loading}>
            <ArrowClockwise size={16} className={loading ? "animate-spin" : ""} />
            {t("Refresh")}
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-4 xl:grid-cols-6">
        <div className="panel col-span-2 rounded p-4 sm:p-5">
          <p className="text-xs font-semibold uppercase text-muted">
            <span className="or-label">
              <i className="or-tile">
                <Pulse size={19} />
              </i>
              {t("Worker health")}
            </span>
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
        {(Object.keys(queueIcons) as Array<keyof typeof queueIcons>).map((key) => {
          const Icon = queueIcons[key];
          return (
            <div key={key} className="panel rounded p-4 sm:p-5">
              <p className="text-xs font-semibold uppercase text-muted">
                <span className="or-label">
                  <i className="or-tile">
                    <Icon size={18} />
                  </i>
                  {t("Queue")} {label(key)}
                </span>
              </p>
              <p className="mt-3 text-2xl font-bold text-foreground">{data?.queueCounts[key] ?? 0}</p>
            </div>
          );
        })}
      </div>

      <Section title={t("Recent Worker Alerts")}>
        {data?.workerAlerts.length ? (
          <div className="space-y-3">
            {data.workerAlerts.map((alert) => (
              <div
                key={`${alert.createdAt}-${alert.jobId ?? alert.message}`}
                className="rounded border border-border bg-surface/50 p-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1">
                  <p className="min-w-0 flex-1 break-words text-sm font-semibold text-foreground">
                    {alert.message}
                  </p>
                  <span className="shrink-0 rounded-full bg-error/10 px-2 py-1 text-xs font-semibold text-error">
                    {alert.level}
                  </span>
                </div>
                <p className="mt-2 text-xs text-muted">
                  {formatDate(alert.createdAt, locale)}
                  {alert.commentId ? ` · ${alert.commentId}` : ""}
                </p>
              </div>
            ))}
          </div>
        ) : (
          <EmptyState label={t("No worker alerts recorded.")} />
        )}
      </Section>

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
                  <p className="mt-1 truncate text-xs text-muted">{item.commentText}</p>
                  {item.errorMessage && <p className="mt-1 text-xs text-error">{item.errorMessage}</p>}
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
                  <p className="mt-1 text-xs text-error">{event.errorMessage ?? t("Unknown error")}</p>
                  <p className="mt-1 text-xs text-muted">{formatDate(event.createdAt, locale)}</p>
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
                  <p className="text-sm font-semibold text-foreground">{event.message}</p>
                  <p className="mt-1 text-xs text-muted">{formatDate(event.createdAt, locale)}</p>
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
              <div
                key={event.id}
                className="grid gap-2 border-b border-border pb-3 last:border-0 sm:grid-cols-[140px_1fr_auto]"
              >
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
