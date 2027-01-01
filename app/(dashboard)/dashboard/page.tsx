"use client";

/**
 * Dashboard Home Page
 *
 * Monthly totals, delivery trends, popular keywords and recent activity.
 */

import { useI18n } from "@/lib/i18n/provider";
import { useEffect, useState } from "react";
import { type AccountOption } from "@/components/account-select";
import { useProfileScope } from "@/components/dashboard-shell";
import { DeliveryChart } from "@/components/follower-chart";
import { MetricTile, NewCampaign } from "@/components/workspace-controls";
import Link from "next/link";
import {
  ArrowRight,
  Clock,
  CursorClick,
  Lightning,
  PaperPlaneTilt,
  Percent,
  WarningCircle,
  ChatCircle,
} from "@phosphor-icons/react";
import StatusBadge from "@/components/status-badge";

interface DashboardStats {
  userName: string | null;
  contactsCount: number;
  totalAutomations: number;
  activeAutomations: number;
  dmsSentToday: number;
  dmsSentWeek: number;
  dmsSentMonth: number;
  dmsSkippedMonth: number;
  dmsFailedMonth: number;
  totalDMs: number;
  clicksThisMonth: number;
  totalClicks: number;
  ctrThisMonth: number;
  instagramAccounts: AccountOption[];
  selectedInstagramAccountId: string | null;
  topKeywords: { keyword: string; count: number }[];
  trend: { date: string; count: number }[];
  recentLogs: Array<{
    id: string;
    commenterName: string | null;
    commentText: string;
    status: string;
    createdAt: string;
    automation: { name: string };
    instagramAccount?: { username: string };
  }>;
}

export default function DashboardPage() {
  const { t, locale } = useI18n();
  const { accountId } = useProfileScope();
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const ctrl = new AbortController();
    const params = new URLSearchParams({ history: "30", instagramAccountId: accountId });
    fetch("/api/dashboard/stats?" + params, { signal: ctrl.signal })
      .then((r) => r.json())
      .then((res) => {
        if (!ctrl.signal.aborted) {
          if (res.success) setStats(res.data);
          else setFailed(true);
        }
      })
      .catch(() => {
        if (!ctrl.signal.aborted) setFailed(true);
      });
    return () => ctrl.abort();
  }, [accountId]);
  if (failed)
    return (
      <div className="card or-empty" role="alert">
        {t("Could not load data")}{" "}
        <button onClick={() => location.reload()} className="action">
          {t("Refresh")}
        </button>
      </div>
    );
  if (!stats) return <div className="card or-empty">{t("Loading…")}</div>;
  return (
    <div className="or-page">
      <div className="page-heading">
        <div>
          <h1>{t("Dashboard")}</h1>
          <p>
            {t(stats.contactsCount === 1 ? "{count} contact" : "{count} contacts", {
              count: stats.contactsCount,
            })}{" "}
            · {t("This month")}
          </p>
        </div>
        <NewCampaign />
      </div>
      <div className="or-metrics">
        <MetricTile label={t("Active Campaigns")} value={stats.activeAutomations} icon={Lightning} />
        <MetricTile
          label={t("DMs Sent")}
          value={stats.dmsSentMonth.toLocaleString(locale)}
          icon={PaperPlaneTilt}
        />
        <MetricTile
          label={t("Clicks")}
          value={stats.clicksThisMonth.toLocaleString(locale)}
          icon={CursorClick}
        />
        <MetricTile label={t("CTR")} value={stats.ctrThisMonth + "%"} icon={Percent} />
        <MetricTile
          label={t("Skipped")}
          value={stats.dmsSkippedMonth.toLocaleString(locale)}
          icon={Clock}
        />
        <MetricTile
          label={t("Failed")}
          value={stats.dmsFailedMonth.toLocaleString(locale)}
          icon={WarningCircle}
        />
      </div>
      <div className="insights-row">
        <DeliveryChart history={stats.trend} />
        <section className="card">
          <div className="card-title">
            <h2>{t("Top Keywords")}</h2>
            <Link href="/campaigns" aria-label={t("Campaigns")} className="icon-btn">
              <ArrowRight size={17} />
            </Link>
          </div>
          {!stats.topKeywords.length && <p className="or-empty">{t("No keyword matches yet")}</p>}
          <div className="max-h-[201px] overflow-auto">
            {stats.topKeywords.map((k) => (
              <div key={k.keyword} className="rank-row">
                <i className="or-tile">
                  <Lightning size={19} />
                </i>
                <strong className="min-w-0 flex-1">{k.keyword}</strong>
                <b>{k.count.toLocaleString(locale)}</b>
              </div>
            ))}
          </div>
        </section>
      </div>
      <section className="card padded-card">
        <div className="card-title">
          <h2>{t("Recent Activity")}</h2>
          <Link className="action" href="/logs">
            {t("DM Logs")}
            <ArrowRight size={15} />
          </Link>
        </div>
        {!stats.recentLogs.length && <p className="or-empty">{t("No activity yet")}</p>}
        {stats.recentLogs.map((l) => (
          <Link href={"/logs?status=" + encodeURIComponent(l.status)} className="rank-row" key={l.id}>
            <i className="or-tile">
              <ChatCircle size={18} />
            </i>
            <div className="min-w-0 flex-1">
              <strong>{l.automation.name}</strong>
              <span className="or-truncate block text-muted">
                @{l.commenterName || "—"} · {l.commentText}
              </span>
            </div>
            <span className="hidden text-muted sm:block">
              {l.instagramAccount && "@" + l.instagramAccount.username}
            </span>
            <StatusBadge status={l.status} />
            <time className="hidden w-32 text-right text-muted md:block">
              {new Date(l.createdAt).toLocaleString(locale, {
                month: "short",
                day: "numeric",
                hour: "2-digit",
                minute: "2-digit",
              })}
            </time>
          </Link>
        ))}
      </section>
    </div>
  );
}
