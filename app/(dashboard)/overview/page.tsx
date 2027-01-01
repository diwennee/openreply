"use client";
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  tableFeatures,
  createSortedRowModel,
  sortFns,
  rowSortingFeature,
  useTable,
  type SortingState,
} from "@tanstack/react-table";
import {
  ArrowDown,
  ArrowUp,
  ArrowsDownUp,
  BookmarkSimple,
  ChartBar,
  ChatCircle,
  Eye,
  FilmSlate,
  GridFour,
  Heart,
  ImageSquare,
  PaperPlaneTilt,
  Plus,
  Rows,
  Stack,
} from "@phosphor-icons/react";
import { useI18n } from "@/lib/i18n/provider";
import { useProfileScope } from "@/components/dashboard-shell";
import {
  DateFilter,
  Details,
  ExportCsv,
  MetricTile,
  NewCampaign,
  Pagination,
} from "@/components/workspace-controls";
import FollowerChart from "@/components/follower-chart";
import {
  allDates,
  formats,
  inDates,
  mediaFormat,
  metrics,
  rankPosts,
  type Format,
  type Metric,
} from "@/lib/workspace-views";
import type { OverviewPost, OverviewResponse } from "@/app/api/instagram/overview/route";

const names = {
  views: "Views",
  reach: "Reach",
  likes: "Likes",
  comments: "Comments",
  saved: "Saved",
  shares: "Shares",
} as const;
const icons = {
  views: Eye,
  reach: ChartBar,
  likes: Heart,
  comments: ChatCircle,
  saved: BookmarkSimple,
  shares: PaperPlaneTilt,
};
const formatIcons = {
  "All posts": Rows,
  Reels: FilmSlate,
  Photos: ImageSquare,
  Carousels: Stack,
  Post: ImageSquare,
};
const sortKeys = { caption: "Post", timestamp: "Published", ...names } as const;
const features = tableFeatures({ sortFns, rowSortingFeature, sortedRowModel: createSortedRowModel() });
const columns = Object.keys(sortKeys).map((id) => ({
  id,
  sortUndefined: "last" as const,
  accessorFn: (row: OverviewPost) =>
    id === "timestamp" ? Date.parse(row.timestamp) : (row[id as keyof typeof sortKeys] ?? undefined),
}));
const limits = [
  ["25", "Last 25"],
  ["50", "Last 50"],
  ["100", "Last 100"],
  ["all", "All time"],
] as const;
const kind = (p: OverviewPost) => mediaFormat(p.mediaType, p.rawMediaType);

function Cover({ post, large = false }: { post: OverviewPost; large?: boolean }) {
  const [failed, hide] = useState(false);
  const Icon = formatIcons[kind(post)];
  return (
    <span className={"post-cover" + (large ? " large" : "")}>
      {post.thumbnailUrl && !failed ? (
        // Instagram signs each thumbnail URL with an expiry.
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={post.thumbnailUrl}
          alt=""
          loading="lazy"
          onError={() => hide(true)}
          referrerPolicy="no-referrer"
        />
      ) : (
        <Icon size={24} />
      )}
    </span>
  );
}

function Content({ data, range }: { data: OverviewResponse; range: React.ReactNode }) {
  const { t, locale } = useI18n();
  const [format, setFormat] = useState<Format>("All posts");
  const [dates, setDates] = useState(allDates);
  const [query, setQuery] = useState("");
  const [grid, setGrid] = useState(false);
  const [page, setPage] = useState(1);
  const [focus, setFocus] = useState<OverviewPost | null>(null);
  const [rank, setRank] = useState<Metric>("views");
  const [sorting, setSorting] = useState<SortingState>([{ id: "timestamp", desc: true }]);
  const rows = useMemo(
    () =>
      data.posts.filter(
        (p) =>
          (format === "All posts" || format === kind(p)) &&
          inDates(p.timestamp, dates) &&
          (p.caption ?? "").toLowerCase().includes(query.trim().toLowerCase())
      ),
    [data.posts, dates, format, query]
  );
  const table = useTable({
    features,
    columns,
    data: rows,
    state: { sorting },
    onSortingChange: setSorting,
  });
  const ordered = table.getRowModel().rows.map((r) => r.original);
  const pageSize = grid ? 8 : 6;
  const subset = ordered.slice((page - 1) * pageSize, page * pageSize);
  const best = rankPosts(data.posts, rank);
  const fmt = new Intl.NumberFormat(locale, { notation: "compact", maximumFractionDigits: 1 });
  const show = (v: number | null) => (v == null ? "—" : fmt.format(v));
  const date = (p: OverviewPost) =>
    new Date(p.timestamp).toLocaleDateString(locale, {
      month: "short",
      day: "numeric",
      year: "numeric",
    });
  const title = (p: OverviewPost) => p.caption || t("{type} post", { type: p.mediaType });
  function sort(key: string, reverse = false) {
    setPage(1);
    setSorting([{ id: key, desc: reverse ? !sorting[0].desc : key !== "caption" }]);
  }
  function reset() {
    setFormat("All posts");
    setQuery("");
    setDates(allDates);
    setPage(1);
  }
  return (
    <div className="or-page">
      <div className="page-heading">
        <div>
          <h1>{t("Overview")}</h1>
          <p>
            {t(data.totals.posts === 1 ? "{count} post" : "{count} posts", { count: data.totals.posts })}{" "}
            · @{data.account.username}
            {data.truncated && t(" (capped at {count})", { count: data.totals.posts })}
          </p>
        </div>
        <div className="or-actions">
          {range}
          <ExportCsv
            file="posts"
            rows={[
              [t("Post"), t("Format"), t("Published"), ...metrics.map((k) => t(names[k]))],
              ...ordered.map((p) => [title(p), t(kind(p)), p.timestamp, ...metrics.map((k) => p[k])]),
            ]}
          />
          <NewCampaign />
        </div>
      </div>
      {data.limitations?.map((note) => (
        <p key={note} className="text-sm text-muted">
          {note}
        </p>
      ))}
      {!data.insightsAvailable && (
        <div className="card p-4 text-sm">
          {t("Views, reach, saved and shares need the insights permission.")}{" "}
          {data.provider !== "ZERNIO" && (
            <a className="text-accent underline" href="/api/instagram/connect">
              {t("Reconnect Instagram")}
            </a>
          )}
        </div>
      )}
      <div className="or-metrics">
        {metrics.map((k) => (
          <MetricTile
            key={k}
            icon={icons[k]}
            label={t(names[k])}
            value={data.posts.some((p) => p[k] !== null) ? show(data.totals[k]) : "—"}
            onClick={() => sort(k)}
          />
        ))}
      </div>
      <div className="insights-row">
        <FollowerChart data={data.followerHistory} followers={data.followers} />
        <section className="card">
          <div className="card-title">
            <h2>{t("Top posts")}</h2>
            <select
              className="control !min-h-8"
              aria-label={t("Rank posts by")}
              value={rank}
              onChange={(e) => setRank(e.target.value as Metric)}
            >
              {metrics.map((k) => (
                <option key={k} value={k}>
                  {t(names[k])}
                </option>
              ))}
            </select>
          </div>
          {best.map((p) => {
            const Type = formatIcons[kind(p)];
            return (
              <button key={p.id} className="rank-row" onClick={() => setFocus(p)}>
                <Cover post={p} />
                <div className="min-w-0 flex-1">
                  <strong>{title(p)}</strong>
                  <small>
                    <Type size={14} />
                    {t(kind(p))} · {date(p)}
                  </small>
                </div>
                <b>{show(p[rank])}</b>
              </button>
            );
          })}
          {!best.length && <div className="or-empty">{t("No results")}</div>}
        </section>
      </div>
      <section className="card">
        <div className="row-tools">
          <h2>
            {t("Posts")} <small className="ml-2 text-muted">{rows.length}</small>
          </h2>
          <div className="or-actions">
            <input
              type="search"
              className="control w-48"
              value={query}
              aria-label={t("Search")}
              title={t("Search your posts by caption…")}
              placeholder={t("Search captions")}
              onChange={(e) => {
                setQuery(e.target.value);
                setPage(1);
              }}
            />
            <DateFilter
              label={t("Published")}
              value={dates}
              change={(r) => {
                setDates(r);
                setPage(1);
              }}
            />
            <div className="segmented">
              <button
                aria-pressed={!grid}
                aria-label={t("List")}
                onClick={() => {
                  setGrid(false);
                  setPage(1);
                }}
              >
                <Rows size={17} />
              </button>
              <button
                aria-pressed={grid}
                aria-label={t("Grid")}
                onClick={() => {
                  setGrid(true);
                  setPage(1);
                }}
              >
                <GridFour size={17} />
              </button>
            </div>
          </div>
        </div>
        <div className="row-tools !pt-0 !pb-0">
          <div className="or-tabs">
            {formats.map((f) => {
              const Type = formatIcons[f];
              return (
                <button
                  key={f}
                  onClick={() => {
                    setFormat(f);
                    setPage(1);
                  }}
                  aria-pressed={f === format}
                >
                  {f !== "All posts" && <Type size={16} />}
                  {t(f)}
                </button>
              );
            })}
          </div>
          <div className="or-actions pb-2">
            <select
              value={sorting[0].id}
              className="control !min-h-8"
              aria-label={t("Sort by")}
              onChange={(e) => sort(e.target.value)}
            >
              {Object.entries(sortKeys).map(([id, k]) => (
                <option key={id} value={id}>
                  {t(k)}
                </option>
              ))}
            </select>
            <button
              className="icon-btn"
              aria-label={t("Reverse order")}
              onClick={() => sort(sorting[0].id, true)}
            >
              {sorting[0].desc ? <ArrowDown size={17} /> : <ArrowUp size={17} />}
            </button>
          </div>
        </div>
        {!ordered.length ? (
          <div className="or-empty">
            {t("No posts found")}{" "}
            <button className="action" onClick={reset}>
              {t("Reset filters")}
            </button>
          </div>
        ) : grid ? (
          <div className="post-grid">
            {subset.map((p) => (
              <button key={p.id} onClick={() => setFocus(p)}>
                <Cover large post={p} />
                <strong className="or-truncate">{title(p)}</strong>
                <small>
                  <Eye />
                  {show(p.views)} <Heart />
                  {show(p.likes)} <BookmarkSimple />
                  {show(p.saved)}
                </small>
              </button>
            ))}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="or-table">
              <thead>
                <tr>
                  {Object.entries(sortKeys).map(([key, name]) => {
                    const active = sorting[0].id === key,
                      Arrow = active ? (sorting[0].desc ? ArrowDown : ArrowUp) : ArrowsDownUp;
                    const Icon = icons[key as Metric];
                    return (
                      <th
                        key={key}
                        aria-sort={!active ? "none" : sorting[0].desc ? "descending" : "ascending"}
                      >
                        <button onClick={() => sort(key, active)}>
                          {Icon && <Icon size={15} />}
                          {t(name)}
                          <Arrow size={13} />
                        </button>
                      </th>
                    );
                  })}
                </tr>
              </thead>
              <tbody>
                {subset.map((p) => {
                  const Type = formatIcons[kind(p)];
                  return (
                    <tr key={p.id}>
                      <td>
                        <button onClick={() => setFocus(p)} className="post-title">
                          <Cover post={p} />
                          <div className="min-w-0">
                            <strong>{title(p)}</strong>
                            <small>
                              <Type size={14} />
                              {t(kind(p))}
                            </small>
                          </div>
                        </button>
                      </td>
                      <td>{date(p)}</td>
                      {metrics.map((k) => (
                        <td key={k} title={p[k]?.toLocaleString(locale)}>
                          {show(p[k])}
                        </td>
                      ))}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        {ordered.length > 0 && (
          <div className="table-footer">
            <span>
              {(page - 1) * pageSize + 1}–{Math.min(page * pageSize, ordered.length)} / {ordered.length}
            </span>
            <Pagination page={page} total={Math.ceil(ordered.length / pageSize)} change={setPage} />
          </div>
        )}
      </section>
      {focus && (
        <Details close={() => setFocus(null)} title={t("Post insights")}>
          <Cover key={focus.id} post={focus} large />
          <h3 className="mt-4 font-semibold">{title(focus)}</h3>
          <p className="or-sub">{date(focus)}</p>
          {metrics.map((k) => {
            const Icon = icons[k];
            return (
              <div className="pair" key={k}>
                <span>
                  <Icon size={18} />
                  {t(names[k])}
                </span>
                <strong>{focus[k]?.toLocaleString(locale) ?? "—"}</strong>
              </div>
            );
          })}
          <Link
            href={{ pathname: "/campaigns/new", query: { post: focus.id, account: data.account.id } }}
            className="action primary mt-6 w-full"
          >
            <Plus size={16} />
            {t("Create campaign for this post")}
          </Link>
          {focus.permalink && (
            <a
              href={focus.permalink}
              target="_blank"
              rel="noopener noreferrer"
              className="action mt-3 w-full"
            >
              {t("Open on Instagram")}
            </a>
          )}
        </Details>
      )}
    </div>
  );
}

export default function OverviewPage() {
  const { t } = useI18n();
  const { accountId } = useProfileScope();
  const [count, change] = useState("50");
  const [data, setData] = useState<OverviewResponse | null>(null);
  const [error, setError] = useState(false);
  useEffect(() => {
    if (!accountId) return;
    const ctl = new AbortController();
    const params = new URLSearchParams({ instagramAccountId: accountId, count });
    fetch("/api/instagram/overview?" + params, { signal: ctl.signal })
      .then((r) => r.json())
      .then((res) => {
        if (ctl.signal.aborted) return;
        if (res.success) setData(res.data);
        else setError(true);
      })
      .catch(() => {
        if (!ctl.signal.aborted) setError(true);
      });
    return () => ctl.abort();
  }, [count, accountId]);
  const range = (
    <select
      aria-label={t("Range")}
      className="control"
      value={count}
      onChange={(e) => {
        change(e.target.value);
        setData(null);
        setError(false);
      }}
    >
      {limits.map(([v, k]) => (
        <option key={v} value={v}>
          {t(k)}
        </option>
      ))}
    </select>
  );
  if (!accountId)
    return (
      <div className="card or-empty">
        <a className="action" href="/api/instagram/connect">
          {t("Connect Instagram")}
        </a>
      </div>
    );
  if (error)
    return (
      <div className="card or-empty" role="alert">
        {t("Failed to load overview")} {range}{" "}
        <button className="action" onClick={() => location.reload()}>
          {t("Refresh")}
        </button>
      </div>
    );
  if (!data)
    return (
      <div className="or-page">
        <div className="page-heading">
          <h1>{t("Overview")}</h1>
          {range}
        </div>
        <div className="card or-empty" role="status">
          {t("Loading…")}
        </div>
      </div>
    );
  return <Content data={data} range={range} />;
}
