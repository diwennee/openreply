"use client";

/* eslint-disable @next/next/no-img-element */

import { useI18n } from "@/lib/i18n/provider";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Popover } from "@base-ui/react/popover";
import {
  ArrowsDownUp,
  ArrowUp,
  ArrowDown,
  DotsThree,
  Pause,
  Play,
  Copy,
  Trash,
  LinkSimple,
  UploadSimple,
  Lightning,
  Pencil,
} from "@phosphor-icons/react";
import { useProfileScope } from "@/components/dashboard-shell";
import { DateFilter, NewCampaign, Pagination } from "@/components/workspace-controls";
import { allDates, inDates } from "@/lib/workspace-views";
import { readCache, writeCache } from "@/lib/client-cache";

interface Campaign {
  id: string;
  name: string;
  goal: string | null;
  postId: string | null;
  postUrl: string | null;
  pendingNextReel: boolean;
  matchAnyPost: boolean;
  keywords: string[];
  matchAnyWord: boolean;
  dmMessage: string;
  openingDmEnabled: boolean;
  openingDmMessage: string | null;
  openingDmButtonLabel: string | null;
  publicReplyEnabled: boolean;
  publicReplyMessage: string | null;
  publicReplyMessages: string[];
  requireFollow: boolean;
  followPromptMessage: string | null;
  followPromptButtonLabel: string | null;
  isActive: boolean;
  wholeWordMatch: boolean;
  instagramAccountId: string;
  instagramAccount: {
    username: string;
    instagramId: string;
  };
  reportShareSlug: string | null;
  reportShareEnabled: boolean;
  reportUrl: string | null;
  createdAt: string;
  _count: { dmLogs: number };
  trackedLinks: Array<{
    id: string;
    slug: string;
    label: string | null;
    destinationUrl: string;
    trackedUrl: string;
    _count: { clicks: number };
  }>;
  analytics: {
    sent: number;
    skipped: number;
    failed: number;
    clicks: number;
    ctr: number;
    topKeywords: { keyword: string; count: number }[];
  };
}

export default function CampaignsPage() {
  const { t, label, locale } = useI18n();
  const { accountId: selectedAccountId } = useProfileScope();
  type SortKey = "createdAt" | "name" | "sent" | "clicks" | "ctr";
  const [sort, setSort] = useState<SortKey>("createdAt");
  const [desc, setDesc] = useState(true);
  const [dates, setDates] = useState(allDates);
  const [page, setPage] = useState(1);
  const [failed, setFailed] = useState(false);
  const [automations, setAutomations] = useState<Campaign[]>([]);
  const [loading, setLoading] = useState(true);
  // postId -> current thumbnail URL, fetched live (Instagram URLs expire, so
  // they are never stored on the campaign).
  const [thumbnails, setThumbnails] = useState<Record<string, string>>({});
  // postId -> video URL for reels, so a campaign thumbnail can play on click.
  const [videos, setVideos] = useState<Record<string, string>>({});
  // The reel currently playing in the lightbox (null when closed).
  const [playingVideo, setPlayingVideo] = useState<{
    url: string;
    postUrl: string | null;
  } | null>(null);
  const [menuOpenId, setMenuOpenId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | "active" | "paused">("all");

  const fetchAutomations = useCallback(async () => {
    try {
      const params = new URLSearchParams();
      if (selectedAccountId && selectedAccountId !== "all") {
        params.set("instagramAccountId", selectedAccountId);
      }
      const res = await fetch(`/api/automations${params.size ? `?${params}` : ""}`, {
        cache: "no-store",
      });
      const data = await res.json();
      if (data.success) {
        setAutomations(data.data);
        setFailed(false);
      } else setFailed(true);
    } catch (err) {
      setFailed(true);
      console.error("Failed to fetch campaigns:", err);
    } finally {
      setLoading(false);
    }
  }, [selectedAccountId]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void fetchAutomations();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [fetchAutomations]);

  // Fetch fresh post thumbnails (and reel video URLs) for the accounts in view
  // and map them by postId. Cache-first so they show instantly on a return
  // visit. Instagram URLs expire, so they are never stored on the campaign.
  useEffect(() => {
    if (automations.length === 0) return;
    let cancelled = false;
    const accountIds = Array.from(new Set(automations.map((a) => a.instagramAccountId))).sort();
    const cacheKey = `ig-media:${accountIds.join(",")}`;

    const cached = readCache<{
      thumbs: Record<string, string>;
      videos: Record<string, string>;
    }>(cacheKey, 15 * 60 * 1000);
    // Hydrating state from cache is a legitimate effect use here.
    /* eslint-disable react-hooks/set-state-in-effect */
    if (cached.data) {
      setThumbnails(cached.data.thumbs);
      setVideos(cached.data.videos);
    }
    /* eslint-enable react-hooks/set-state-in-effect */

    Promise.all(
      accountIds.map((accountId) =>
        fetch(`/api/instagram/posts?instagramAccountId=${accountId}&limit=50`)
          .then((res) => res.json())
          .then((payload) =>
            payload.success
              ? (payload.data as {
                  id: string;
                  media_type?: string;
                  media_url?: string;
                  thumbnail_url?: string;
                }[])
              : []
          )
          .catch(() => [])
      )
    ).then((lists) => {
      if (cancelled) return;
      const thumbs: Record<string, string> = {};
      const vids: Record<string, string> = {};
      for (const list of lists) {
        for (const media of list) {
          const url = media.thumbnail_url ?? media.media_url;
          if (url) thumbs[media.id] = url;
          if (media.media_type === "VIDEO" && media.media_url) {
            vids[media.id] = media.media_url;
          }
        }
      }
      setThumbnails(thumbs);
      setVideos(vids);
      writeCache(cacheKey, { thumbs, videos: vids });
    });

    return () => {
      cancelled = true;
    };
  }, [automations]);

  // Close the reel lightbox on Escape.
  useEffect(() => {
    if (!playingVideo) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setPlayingVideo(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [playingVideo]);

  async function toggleActive(id: string, isActive: boolean) {
    try {
      const res = await fetch(`/api/automations?id=${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isActive: !isActive }),
      });
      if (!res.ok) throw new Error(res.statusText);
      setAutomations((prev) => prev.map((a) => (a.id === id ? { ...a, isActive: !isActive } : a)));
    } catch (err) {
      setFailed(true);
      console.error("Failed to toggle:", err);
    }
  }

  async function copyReelUrl(auto: Campaign) {
    setMenuOpenId(null);
    if (!auto.postUrl) return;
    try {
      await navigator.clipboard.writeText(auto.postUrl);
      setCopiedId(auto.id);
      window.setTimeout(() => setCopiedId((cur) => (cur === auto.id ? null : cur)), 1500);
    } catch (err) {
      setFailed(true);
      console.error("Failed to copy reel URL:", err);
    }
  }

  async function deleteAutomation(id: string) {
    if (!confirm(t("Delete this campaign? This cannot be undone."))) return;
    try {
      const res = await fetch(`/api/automations?id=${id}`, { method: "DELETE" });
      if (!res.ok) throw new Error(res.statusText);
      setAutomations((prev) => prev.filter((a) => a.id !== id));
    } catch (err) {
      setFailed(true);
      console.error("Failed to delete:", err);
    }
  }

  // The copy is made server-side from the stored campaign, so settings this
  // list never loads (the DM trigger, the follow-up, the link button label)
  // still come along.
  async function duplicateAutomation(id: string) {
    setMenuOpenId(null);
    try {
      const res = await fetch(`/api/automations/duplicate?id=${id}`, {
        method: "POST",
      });
      const data = await res.json();
      if (data.success) void fetchAutomations();
      else setFailed(true);
    } catch (err) {
      setFailed(true);
      console.error("Failed to duplicate:", err);
    }
  }

  if (loading) {
    return (
      <div className="space-y-4">
        {[...Array(3)].map((_, i) => (
          <div key={i} className="panel rounded p-6 h-36" />
        ))}
      </div>
    );
  }

  const query = search.trim().toLowerCase();
  const filtered = automations
    .filter(
      (a) =>
        (statusFilter === "all" || a.isActive === (statusFilter === "active")) &&
        inDates(a.createdAt, dates) &&
        (!query ||
          [a.name, ...a.keywords, a.dmMessage, a.instagramAccount.username].some((s) =>
            s.toLowerCase().includes(query)
          ))
    )
    .sort((a, b) => {
      const order =
        sort === "name"
          ? a.name.localeCompare(b.name, locale)
          : sort === "createdAt"
            ? Date.parse(a.createdAt) - Date.parse(b.createdAt)
            : a.analytics[sort] - b.analytics[sort];
      return desc ? -order : order;
    });
  const pages = Math.max(1, Math.ceil(filtered.length / 12));
  const current = Math.min(page, pages);
  function column(key: SortKey, title: string) {
    const Direction = sort !== key ? ArrowsDownUp : desc ? ArrowDown : ArrowUp;
    return (
      <th aria-sort={sort === key ? (desc ? "descending" : "ascending") : "none"}>
        <button
          onClick={() => {
            setSort(key);
            setDesc(sort === key ? !desc : key !== "name");
            setPage(1);
          }}
        >
          {title}
          <Direction size={13} />
        </button>
      </th>
    );
  }
  return (
    <div className="or-page">
      <div className="page-heading">
        <div>
          <h1>{t("Campaigns")}</h1>
          <p>
            {t("{count} of {total} campaigns", { count: filtered.length, total: automations.length })}
          </p>
        </div>
        <div className="or-actions">
          <Link className="action" href="/campaigns/import">
            <UploadSimple size={16} />
            {t("Import")}
          </Link>
          <NewCampaign />
        </div>
      </div>
      {failed && (
        <div className="or-actions" role="alert">
          {t("Could not complete request")}
          <button className="action" onClick={() => void fetchAutomations()}>
            {t("Refresh")}
          </button>
        </div>
      )}
      <section className="card">
        <div className="row-tools">
          <div className="segmented">
            {(["all", "active", "paused"] as const).map((s) => (
              <button
                key={s}
                className="capitalize"
                aria-pressed={s === statusFilter}
                onClick={() => {
                  setStatusFilter(s);
                  setPage(1);
                }}
              >
                {label(s)}
              </button>
            ))}
          </div>
          <div className="or-actions">
            <input
              type="search"
              className="control w-60"
              value={search}
              aria-label={t("Search")}
              title={t("Search campaigns by name, keyword, or message…")}
              placeholder={t("Search campaigns")}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
            />
            <DateFilter
              label={t("Date created")}
              value={dates}
              change={(v) => {
                setDates(v);
                setPage(1);
              }}
            />
          </div>
        </div>
        {!filtered.length ? (
          <div className="or-empty">
            {automations.length ? (
              <>
                <p>{t("No results")}</p>
                <button
                  className="action mt-3"
                  onClick={() => {
                    setSearch("");
                    setStatusFilter("all");
                    setDates(allDates);
                    setPage(1);
                  }}
                >
                  {t("Reset filters")}
                </button>
              </>
            ) : (
              t("No campaigns yet")
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="or-table">
              <thead>
                <tr>
                  {column("name", t("Campaign"))}
                  <th>{t("Status")}</th>
                  <th>{t("Keywords")}</th>
                  {column("createdAt", t("Date created"))}
                  {column("sent", t("Sent"))}
                  {column("clicks", t("Clicks"))}
                  {column("ctr", t("CTR"))}
                  <th aria-label={t("More actions")} />
                </tr>
              </thead>
              <tbody>
                {filtered.slice((current - 1) * 12, current * 12).map((auto) => {
                  const url = "/campaigns/" + auto.id;
                  const thumb = auto.postId && thumbnails[auto.postId],
                    video = auto.postId && videos[auto.postId];
                  const cover = thumb ? (
                    <img src={thumb} alt="" />
                  ) : (
                    <Lightning size={19} weight="duotone" />
                  );
                  return (
                    <tr key={auto.id}>
                      <td>
                        <div className="post-title">
                          {video ? (
                            <button
                              className="post-cover"
                              aria-label={t("Preview")}
                              onClick={() => setPlayingVideo({ url: video, postUrl: auto.postUrl })}
                            >
                              {cover}
                              <Play weight="fill" color="white" className="absolute drop-shadow" />
                            </button>
                          ) : auto.postUrl ? (
                            <a
                              className="post-cover"
                              href={auto.postUrl}
                              aria-label={t("Open on Instagram")}
                              target="_blank"
                              rel="noreferrer"
                            >
                              {cover}
                            </a>
                          ) : (
                            <span className="post-cover">{cover}</span>
                          )}
                          <Link
                            href={url}
                            className="min-w-0"
                            title={auto.name + " · " + auto.dmMessage}
                          >
                            <strong>{auto.name}</strong>
                            <small>
                              @{auto.instagramAccount.username}{" "}
                              {auto.pendingNextReel
                                ? " · " + t("next post or reel")
                                : auto.matchAnyPost
                                  ? " · " + t("any post or reel")
                                  : ""}
                            </small>
                          </Link>
                        </div>
                      </td>
                      <td>
                        <span className="status-chip" data-status={auto.isActive ? "SENT" : "PAUSED"}>
                          {auto.isActive ? t("Active") : t("Paused")}
                        </span>
                      </td>
                      <td className="max-w-40 truncate" title={auto.keywords.join(", ")}>
                        {auto.matchAnyWord ? t("any word") : auto.keywords.join(", ")}
                      </td>
                      <td>
                        {new Date(auto.createdAt).toLocaleDateString(locale, {
                          month: "short",
                          day: "numeric",
                          year: "numeric",
                        })}
                      </td>
                      <td>{auto.analytics.sent.toLocaleString(locale)}</td>
                      <td>{auto.analytics.clicks.toLocaleString(locale)}</td>
                      <td>{auto.analytics.ctr}%</td>
                      <td>
                        {copiedId === auto.id && <span role="status">{t("Copied!")}</span>}
                        <Popover.Root
                          open={menuOpenId === auto.id}
                          onOpenChange={(visible) => setMenuOpenId(visible ? auto.id : null)}
                        >
                          <Popover.Trigger className="icon-btn" aria-label={t("More actions")}>
                            <DotsThree size={23} weight="bold" />
                          </Popover.Trigger>
                          <Popover.Portal>
                            <Popover.Positioner align="end" sideOffset={5} className="z-50">
                              <Popover.Popup className="or-menu">
                                <Link href={url + "/edit"}>
                                  <Pencil />
                                  {t("Edit")}
                                </Link>
                                <button
                                  onClick={() => {
                                    setMenuOpenId(null);
                                    void toggleActive(auto.id, auto.isActive);
                                  }}
                                >
                                  {auto.isActive ? (
                                    <>
                                      <Pause />
                                      {t("Pause")}
                                    </>
                                  ) : (
                                    <>
                                      <Play />
                                      {t("Go Live")}
                                    </>
                                  )}
                                </button>
                                {auto.postUrl && (
                                  <button onClick={() => void copyReelUrl(auto)}>
                                    <LinkSimple />
                                    {t("Copy URL")}
                                  </button>
                                )}
                                <button onClick={() => void duplicateAutomation(auto.id)}>
                                  <Copy />
                                  {t("Duplicate")}
                                </button>
                                <button
                                  className="text-error"
                                  onClick={() => {
                                    setMenuOpenId(null);
                                    void deleteAutomation(auto.id);
                                  }}
                                >
                                  <Trash />
                                  {t("Delete")}
                                </button>
                              </Popover.Popup>
                            </Popover.Positioner>
                          </Popover.Portal>
                        </Popover.Root>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        {pages > 1 && (
          <div className="table-footer justify-end">
            <Pagination total={pages} page={current} change={setPage} />
          </div>
        )}
      </section>
      {/* Reel lightbox */}
      {playingVideo && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
          onClick={() => setPlayingVideo(null)}
        >
          <div
            className="relative flex max-w-full flex-col items-end gap-2"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-4 text-sm">
              {playingVideo.postUrl && (
                <a
                  href={playingVideo.postUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="text-zinc-300 hover:text-white"
                >
                  {t("Open on Instagram")}
                </a>
              )}
              <button
                type="button"
                onClick={() => setPlayingVideo(null)}
                className="text-zinc-300 hover:text-white"
              >
                {t("Close")}
              </button>
            </div>
            <video
              src={playingVideo.url}
              controls
              autoPlay
              loop
              playsInline
              className="max-h-[80vh] max-w-full rounded-lg"
            />
          </div>
        </div>
      )}
    </div>
  );
}
