"use client";

/**
 * Campaign Detail
 *
 * Clicking a campaign opens this read-only view: a summary of the automation
 * on the left, and Insights / Preview tabs on the right. Edit and Stop/Resume
 * live in the top bar.
 */

import { useI18n } from "@/lib/i18n/provider";
import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import {
  ArrowRight,
  PaperPlaneTilt,
  CursorClick,
  Percent,
  WarningCircle,
  ChatText,
  Lightning,
} from "@phosphor-icons/react";
import { useProfileScope } from "@/components/dashboard-shell";
import { MetricTile } from "@/components/workspace-controls";
import StatusBadge from "@/components/status-badge";
import CampaignPreview, { type PreviewTab } from "@/components/campaign-preview";

interface Campaign {
  id: string;
  name: string;
  postId: string | null;
  postUrl: string | null;
  pendingNextReel: boolean;
  matchAnyPost: boolean;
  keywords: string[];
  matchAnyWord: boolean;
  dmTriggerEnabled: boolean;
  dmMessage: string;
  openingDmEnabled: boolean;
  openingDmMessage: string | null;
  openingDmButtonLabel: string | null;
  linkButtonLabel: string | null;
  requireFollow: boolean;
  followPromptMessage: string | null;
  followPromptButtonLabel: string | null;
  followUpEnabled: boolean;
  followUpMessage: string | null;
  followUpDelayMinutes: number | null;
  publicReplyEnabled: boolean;
  publicReplyMessage: string | null;
  publicReplyMessages: string[];
  isActive: boolean;
  instagramAccountId: string;
  instagramAccount: { username: string };
  trackedLinks?: {
    destinationUrl: string;
    label?: string | null;
    trackedUrl?: string;
  }[];
  analytics: {
    sent: number;
    skipped: number;
    topKeywords: { keyword: string; count: number }[];
    failed: number;
    clicks: number;
    ctr: number;
  };
}

type Tab = "insights" | "preview";

export default function CampaignDetailPage() {
  const { t, locale } = useI18n();
  const { choose } = useProfileScope();
  const [actionFailed, setActionFailed] = useState(false);
  const [recent, setRecent] = useState<
    | {
        id: string;
        commenterName: string | null;
        commentText: string;
        createdAt: string;
        status: string;
      }[]
    | null
  >(null);
  const [logError, setLogError] = useState(false);
  const router = useRouter();
  const { id } = useParams<{ id: string }>();

  const [campaign, setCampaign] = useState<Campaign | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
  const [postThumb, setPostThumb] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>("insights");
  const [previewTab, setPreviewTab] = useState<PreviewTab>("dm");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    fetch("/api/automations", { cache: "no-store" })
      .then((r) => r.json())
      .then((payload) => {
        if (!payload.success) return setNotFound(true);
        const found = (payload.data as Campaign[]).find((c) => c.id === id);
        if (!found) return setNotFound(true);
        setCampaign(found);
      })
      .catch(() => setNotFound(true))
      .finally(() => setLoading(false));
  }, [id]);

  useEffect(() => {
    if (!campaign) return;
    const acct = campaign.instagramAccountId;
    fetch(`/api/instagram/profile?instagramAccountId=${acct}`)
      .then((r) => r.json())
      .then((d) => setAvatarUrl(d.success ? (d.data.profilePictureUrl ?? null) : null))
      .catch(() => setAvatarUrl(null));

    if (campaign.postId) {
      fetch(`/api/instagram/posts?instagramAccountId=${acct}&limit=50`)
        .then((r) => r.json())
        .then((payload) => {
          if (!payload.success) return;
          const hit = (
            payload.data as {
              id: string;
              thumbnail_url?: string;
              media_url?: string;
            }[]
          ).find((p) => p.id === campaign.postId);
          setPostThumb(hit?.thumbnail_url ?? hit?.media_url ?? null);
        })
        .catch(() => setPostThumb(null));
    }
  }, [campaign]);

  useEffect(() => {
    const ctrl = new AbortController();
    const params = new URLSearchParams({ campaign: id, limit: "5" });
    fetch("/api/logs?" + params, { signal: ctrl.signal })
      .then((r) => r.json())
      .then((payload) => {
        if (!ctrl.signal.aborted) {
          if (payload.success) setRecent(payload.data.logs);
          else setLogError(true);
        }
      })
      .catch(() => {
        if (!ctrl.signal.aborted) setLogError(true);
      });
    return () => ctrl.abort();
  }, [id]);

  async function toggleActive() {
    if (!campaign) return;
    setBusy(true);
    setActionFailed(false);
    try {
      const res = await fetch(`/api/automations?id=${campaign.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isActive: !campaign.isActive }),
      });
      if (!res.ok) throw new Error(res.statusText);
      setCampaign({ ...campaign, isActive: !campaign.isActive });
    } catch {
      setActionFailed(true);
    } finally {
      setBusy(false);
    }
  }

  if (loading) {
    return <div className="panel h-64 rounded" />;
  }
  if (notFound || !campaign) {
    return (
      <div className="panel rounded p-8 text-center">
        <p className="text-sm text-muted">{t("Campaign not found.")}</p>
        <button
          onClick={() => router.push("/campaigns")}
          className="mt-4 rounded border border-border px-4 py-2 text-sm text-muted hover:text-foreground"
        >
          {t("Back to campaigns")}
        </button>
      </div>
    );
  }

  const publicReplies =
    campaign.publicReplyMessages && campaign.publicReplyMessages.length > 0
      ? campaign.publicReplyMessages
      : campaign.publicReplyMessage
        ? [campaign.publicReplyMessage]
        : [];
  const hasLink = Boolean(campaign.trackedLinks?.[0]?.destinationUrl);
  const hasSecondLink = Boolean(campaign.trackedLinks?.[1]?.destinationUrl);

  const trigger = campaign.matchAnyPost
    ? t("Any post or reel")
    : campaign.pendingNextReel
      ? t("Your next reel")
      : t("A specific post or reel");
  const matchText = campaign.matchAnyWord
    ? t("Any comment")
    : campaign.keywords.join(", ") || t("No keywords");

  const metrics = [
    { icon: PaperPlaneTilt, label: t("Sends"), value: campaign.analytics.sent },
    { icon: CursorClick, label: t("Clicks"), value: campaign.analytics.clicks },
    { icon: Percent, label: t("CTR"), value: `${campaign.analytics.ctr}%` },
    { icon: WarningCircle, label: t("Failed"), value: campaign.analytics.failed },
  ];

  return (
    <div className="or-page">
      <div className="page-heading">
        <div className="min-w-0">
          <Link href="/campaigns" className="text-sm text-muted">
            {t("← Campaigns")}
          </Link>
          <div className="or-actions mt-2">
            <h1>{campaign.name}</h1>
            <span className="status-chip" data-status={campaign.isActive ? "SENT" : "PAUSED"}>
              {campaign.isActive ? t("Active") : t("Paused")}
            </span>
          </div>
        </div>
        <div className="or-actions">
          <button className="action" onClick={toggleActive} disabled={busy}>
            {campaign.isActive ? t("Stop") : t("Resume")}
          </button>
          <Link href={"/campaigns/" + campaign.id + "/edit"} className="action primary">
            {t("Edit")}
          </Link>
        </div>
      </div>
      {actionFailed && (
        <p role="alert" className="text-error">
          {t("Could not complete request")}
        </p>
      )}
      <div className="grid gap-5 lg:grid-cols-[minmax(290px,1fr)_minmax(0,2fr)] items-start">
        <div className="card padded-card space-y-6 break-words">
          <div className="or-actions border-b border-border pb-4">
            <i className="or-tile">
              <Lightning size={18} />
            </i>
            <strong>@{campaign.instagramAccount.username}</strong>
          </div>
          <Summary title={t("When someone comments on")}>
            <div className="flex items-center gap-3">
              {postThumb ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={postThumb} alt={t("Post")} className="h-14 w-14 rounded object-cover" />
              ) : (
                <div className="grid h-14 w-14 place-items-center rounded bg-surface-hover text-[10px] text-muted">
                  {campaign.matchAnyPost || campaign.pendingNextReel ? "Any" : t("Post")}
                </div>
              )}
              <span className="text-sm text-foreground">{trigger}</span>
            </div>
          </Summary>

          <Summary title={t("And this comment has")}>
            <FieldBox>{matchText}</FieldBox>
            {campaign.dmTriggerEnabled && (
              <p className="text-xs text-muted">
                {t("Also replies when someone DMs")}{" "}
                {campaign.matchAnyWord ? t("anything") : t("these words")}.
              </p>
            )}
            {publicReplies.length > 0 && (
              <div className="space-y-1.5">
                <p className="text-xs text-muted">{t("Public reply under the post")}</p>
                {publicReplies.map((m, i) => (
                  <FieldBox key={i}>{m}</FieldBox>
                ))}
              </div>
            )}
          </Summary>

          {campaign.openingDmEnabled && (
            <Summary title={t("They will get an opening DM")}>
              <FieldBox>{campaign.openingDmMessage || t("Opening message")}</FieldBox>
              <FieldBox>{campaign.openingDmButtonLabel || t("Button")}</FieldBox>
            </Summary>
          )}

          {campaign.requireFollow && (
            <Summary title={t("They must follow first")}>
              <FieldBox>
                {campaign.followPromptMessage ||
                  "quick favor before i send your link. i don't make any money from this, it's free. if you want to support me, just don't unfollow after, and star the repo on github if it helps you. tap the button once you're following and i'll send it over"}
              </FieldBox>
              <FieldBox>{campaign.followPromptButtonLabel || "i'm following"}</FieldBox>
            </Summary>
          )}

          <Summary title={t("And then, they will get a DM")}>
            <FieldBox>{campaign.dmMessage}</FieldBox>
            {hasLink && <FieldBox>{campaign.linkButtonLabel || "Open link"}</FieldBox>}
            {hasSecondLink && <FieldBox>{campaign.trackedLinks?.[1]?.label || "Open link"}</FieldBox>}
          </Summary>

          {hasLink && (
            <Summary title={t("The exact link sent")}>
              {campaign.trackedLinks
                ?.filter((link) => link.destinationUrl)
                .map((link, i) => (
                  <div key={i} className="space-y-1">
                    <div className="rounded border border-border bg-surface px-3 py-2">
                      <p className="select-all break-all font-mono text-xs text-foreground">
                        {link.trackedUrl ?? link.destinationUrl}
                      </p>
                    </div>
                    <p className="text-xs text-muted">
                      {link.label ? `${link.label} · ` : ""}
                      {t("redirects to")} <span className="break-all">{link.destinationUrl}</span>
                    </p>
                  </div>
                ))}
            </Summary>
          )}

          {campaign.followUpEnabled && campaign.followUpMessage && (
            <Summary title={t("Then a follow-up message")}>
              <FieldBox>{campaign.followUpMessage}</FieldBox>
              <p className="text-xs text-muted">
                {campaign.followUpDelayMinutes && campaign.followUpDelayMinutes > 0
                  ? t("Sent {minutes} min after the link.", { minutes: campaign.followUpDelayMinutes })
                  : t("Sent right after the link.")}
              </p>
            </Summary>
          )}
        </div>

        {/* Right: top bar + tabs */}
        <div className="space-y-4">
          <div className="segmented">
            <button aria-pressed={tab === "insights"} onClick={() => setTab("insights")}>
              {t("Insights")}
            </button>
            <button aria-pressed={tab === "preview"} onClick={() => setTab("preview")}>
              {t("Preview")}
            </button>
          </div>
          {tab === "insights" && (
            <>
              <div className="or-metrics campaign-metrics">
                {metrics.map((m) => (
                  <MetricTile key={m.label} {...m} />
                ))}
              </div>
              <section className="card padded-card">
                <div className="card-title">
                  <h2>{t("Recent Activity")}</h2>
                  <Link
                    className="action"
                    href={{
                      pathname: "/logs",
                      query: { campaign: campaign.id, account: campaign.instagramAccountId },
                    }}
                    onClick={() => choose(campaign.instagramAccountId)}
                  >
                    {t("DM Logs")}
                    <ArrowRight size={15} />
                  </Link>
                </div>
                {logError ? (
                  <p className="or-empty">{t("Could not load data")}</p>
                ) : !recent ? (
                  <p className="or-empty">{t("Loading…")}</p>
                ) : !recent.length ? (
                  <p className="or-empty">{t("No activity yet")}</p>
                ) : (
                  recent.map((row) => (
                    <div className="rank-row" key={row.id}>
                      <i className="or-tile">
                        <ChatText size={17} />
                      </i>
                      <div className="min-w-0 flex-1">
                        <strong>@{row.commenterName || "—"}</strong>
                        <span className="or-truncate block text-muted">{row.commentText}</span>
                      </div>
                      <StatusBadge status={row.status} />
                      <time className="hidden sm:block text-muted">
                        {new Date(row.createdAt).toLocaleDateString(locale)}
                      </time>
                    </div>
                  ))
                )}
              </section>
              <div className="card padded-card">
                <div className="card-title">
                  <h2>{t("Top Keywords")}</h2>
                  <span className="text-muted">
                    {t("Skipped")} · {campaign.analytics.skipped}
                  </span>
                </div>
                {campaign.analytics.topKeywords.length ? (
                  campaign.analytics.topKeywords.map((k) => (
                    <div className="pair" key={k.keyword}>
                      <span>{k.keyword}</span>
                      <strong>{k.count}</strong>
                    </div>
                  ))
                ) : (
                  <p>{t("No keyword matches yet")}</p>
                )}
              </div>
            </>
          )}
          {tab === "preview" && (
            <div className="card padded-card flex justify-center">
              <CampaignPreview
                tab={previewTab}
                onTabChange={setPreviewTab}
                username={campaign.instagramAccount.username}
                avatarUrl={avatarUrl}
                postThumb={postThumb}
                caption=""
                sampleComment={campaign.matchAnyWord ? t("nice!") : (campaign.keywords[0] ?? "LINK")}
                dmTriggerEnabled={campaign.dmTriggerEnabled}
                publicReplyEnabled={campaign.publicReplyEnabled}
                publicReplyMessage={publicReplies[0] ?? ""}
                openingDmEnabled={campaign.openingDmEnabled}
                openingDmMessage={campaign.openingDmMessage ?? ""}
                openingDmButtonLabel={campaign.openingDmButtonLabel ?? ""}
                revealMessage={campaign.dmMessage}
                hasLink={hasLink}
                linkButtonLabel={campaign.linkButtonLabel ?? "Open link"}
                linkUrl={
                  campaign.trackedLinks?.[0]?.trackedUrl ?? campaign.trackedLinks?.[0]?.destinationUrl
                }
                hasSecondLink={hasSecondLink}
                secondLinkButtonLabel={campaign.trackedLinks?.[1]?.label ?? "Open link"}
                requireFollow={campaign.requireFollow}
                followPromptMessage={campaign.followPromptMessage ?? ""}
                followPromptButtonLabel={campaign.followPromptButtonLabel ?? "i'm following"}
                followUpEnabled={campaign.followUpEnabled ?? false}
                followUpMessage={campaign.followUpMessage ?? ""}
                followUpDelayMinutes={campaign.followUpDelayMinutes ?? 0}
              />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function Summary({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="space-y-2">
      <h2 className="text-sm font-semibold text-foreground">{title}</h2>
      {children}
    </div>
  );
}

function FieldBox({ children }: { children: React.ReactNode }) {
  return (
    <div className="rounded border border-border bg-surface px-3 py-2 text-sm text-foreground">
      {children}
    </div>
  );
}
