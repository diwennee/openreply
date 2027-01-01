"use client";

import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { ArrowRight, ChatText, WarningCircle } from "@phosphor-icons/react";
import { useI18n } from "@/lib/i18n/provider";
import StatusBadge from "@/components/status-badge";
import { useProfileScope } from "@/components/dashboard-shell";
import { DateFilter, Details, ExportCsv, Pagination } from "@/components/workspace-controls";
import { allDates, logDates } from "@/lib/workspace-views";

interface Log {
  id: string;
  automationId: string;
  automation: { name: string };
  instagramAccount: { username: string };
  commenterId: string;
  commenterName: string | null;
  commentText: string;
  matchedKeyword: string | null;
  status: string;
  attempts: number;
  createdAt: string;
  dmSentAt: string | null;
  dmDeliveryUnconfirmed: boolean;
  publicReplyDeliveryUnconfirmed: boolean;
  errorMessage: string | null;
  publicReplySentAt: string | null;
  publicReplyError: string | null;
}
interface Result {
  logs: Log[];
  counts: Record<string, number>;
  campaigns: { name: string; id: string }[];
  pagination: { page: number; total: number; totalPages: number };
}
const statuses = [
  "ALL",
  "SENT",
  "FAILED",
  "PENDING",
  "SKIPPED_RATE_LIMIT",
  "SKIPPED_PLAN_LIMIT",
  "SKIPPED_DEDUP",
  "SKIPPED_NO_MATCH",
];

function LogDetails({ log, close }: { log: Log; close: () => void }) {
  const { t, locale } = useI18n();
  const date = (s: string) => new Date(s).toLocaleString(locale);
  return (
    <Details title={t("Delivery details")} close={close}>
      <div className="or-actions mb-4">
        <i className="or-tile">
          <ChatText size={18} />
        </i>
        <b>@{log.commenterName || log.commenterId}</b>
        <StatusBadge status={log.status} />
      </div>
      <p className="rounded-xl bg-surface p-4 whitespace-pre-wrap">
        {log.commentText || t("(no text)")}
      </p>
      <div className="pair">
        <span>{t("Campaign")}</span>
        <Link href={"/campaigns/" + log.automationId} className="text-accent text-right">
          {log.automation.name}
        </Link>
      </div>
      <div className="pair">
        <span>{t("Instagram account")}</span>
        <strong>@{log.instagramAccount.username}</strong>
      </div>
      <div className="pair">
        <span>{t("Keyword")}</span>
        <strong>{log.matchedKeyword || "—"}</strong>
      </div>
      <div className="pair">
        <span>{t("Date created")}</span>
        <strong>{date(log.createdAt)}</strong>
      </div>
      <div className="pair">
        <span>{t("Attempts")}</span>
        <strong>{log.attempts}</strong>
      </div>
      {log.dmSentAt && (
        <div className="pair">
          <span>{t("DM sent")}</span>
          <strong>{date(log.dmSentAt)}</strong>
        </div>
      )}
      {log.dmDeliveryUnconfirmed && <p className="mt-3 text-warning">{t("Delivery unconfirmed")}</p>}
      {log.errorMessage && (
        <p className="mt-3 rounded-lg bg-red-50 p-3 text-error">{log.errorMessage}</p>
      )}
      {(log.publicReplySentAt || log.publicReplyError || log.publicReplyDeliveryUnconfirmed) && (
        <>
          <h3 className="mt-5 font-semibold">{t("Public reply")}</h3>
          {log.publicReplySentAt && <p>{date(log.publicReplySentAt)}</p>}
          {log.publicReplyDeliveryUnconfirmed && (
            <p className="text-warning">{t("Delivery unconfirmed")}</p>
          )}
          {log.publicReplyError && <p className="text-error">{log.publicReplyError}</p>}
        </>
      )}
      {log.status === "FAILED" && (
        <Link href="/diagnostics" className="action mt-6">
          {t("Diagnostics")}
          <ArrowRight size={15} />
        </Link>
      )}
    </Details>
  );
}

function LogList() {
  const { t, label, locale } = useI18n();
  const { accountId } = useProfileScope();
  const search = useSearchParams();
  const preset = search.get("status");
  const [status, setStatus] = useState(preset && statuses.includes(preset) ? preset : "ALL");
  const [query, setQuery] = useState("");
  const [dates, setDates] = useState(allDates);
  // A campaign link only applies to the profile it came from.
  const [campaign, setCampaign] = useState(
    !search.has("account") || search.get("account") === accountId || accountId === "all"
      ? (search.get("campaign") ?? "")
      : ""
  );
  const [page, setPage] = useState(1);
  const [response, setResponse] = useState<{ key: string; data: Result | null } | null>(null);
  const [selected, select] = useState<Log | null>(null);
  const params = logDates(dates);
  params.set("page", String(page));
  if (accountId) params.set("instagramAccountId", accountId);
  if (query.trim()) params.set("q", query.trim());
  if (campaign) params.set("campaign", campaign);
  if (status !== "ALL") params.set("status", status);
  const key = params.toString();
  const data = response?.key === key ? response.data : undefined;
  useEffect(() => {
    const ctrl = new AbortController();
    const timer = setTimeout(
      async () => {
        try {
          const result = await fetch("/api/logs?" + key, { signal: ctrl.signal }).then((r) => r.json());
          if (!ctrl.signal.aborted) setResponse({ key, data: result.success ? result.data : null });
        } catch {
          if (!ctrl.signal.aborted) setResponse({ key, data: null });
        }
      },
      query ? 240 : 0
    );
    return () => {
      clearTimeout(timer);
      ctrl.abort();
    };
  }, [key, query]);
  const headers = [t("Contact"), t("Campaign"), t("Keyword"), t("Status"), t("Date")];
  return (
    <div className="or-page">
      <div className="page-heading">
        <div>
          <h1>{t("DM Logs")}</h1>
          <p>{t("Delivery details")}</p>
        </div>
        <ExportCsv
          file={"dm-logs-" + page}
          label={t("Export page")}
          rows={[
            [...headers, t("Instagram account"), t("Comment"), t("Attempts")],
            ...(data?.logs ?? []).map((l) => [
              l.commenterName || l.commenterId,
              l.automation.name,
              l.matchedKeyword,
              label(l.status),
              l.createdAt,
              l.instagramAccount.username,
              l.commentText,
              l.attempts,
            ]),
          ]}
        />
      </div>
      <section className="card">
        <div className="row-tools">
          <input
            type="search"
            aria-label={t("Search")}
            className="control w-72"
            placeholder={t("Search contacts and comments")}
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setPage(1);
            }}
          />
          <div className="or-actions">
            <select
              className="control w-52"
              aria-label={t("Campaign")}
              value={campaign}
              onChange={(e) => {
                setCampaign(e.target.value);
                setPage(1);
              }}
            >
              <option value="">{t("All campaigns")}</option>
              {response?.data?.campaigns.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
            <DateFilter
              label={t("Date")}
              value={dates}
              change={(d) => {
                setDates(d);
                setPage(1);
              }}
            />
          </div>
        </div>
        <div className="or-tabs mx-5">
          {statuses.map((s) => (
            <button
              key={s}
              aria-pressed={status === s}
              onClick={() => {
                setStatus(s);
                setPage(1);
              }}
            >
              {label(s)} <span>{data ? (data.counts[s] ?? 0) : ""}</span>
            </button>
          ))}
        </div>
        {data === undefined ? (
          <p className="or-empty">{t("Loading…")}</p>
        ) : data === null ? (
          <p className="or-empty" role="alert">
            {t("Could not load data")}{" "}
            <button className="action" onClick={() => location.reload()}>
              {t("Refresh")}
            </button>
          </p>
        ) : !data.logs.length ? (
          <div className="or-empty">
            <p>{t("No results")}</p>
            <button
              className="action mt-4"
              onClick={() => {
                setPage(1);
                setQuery("");
                setStatus("ALL");
                setDates(allDates);
                setCampaign("");
              }}
            >
              {t("Reset filters")}
            </button>
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="or-table">
                <thead>
                  <tr>
                    {headers.map((h) => (
                      <th key={h}>{h}</th>
                    ))}
                    <th aria-label={t("Delivery details")} />
                  </tr>
                </thead>
                <tbody>
                  {data.logs.map((l) => (
                    <tr key={l.id} className="cursor-pointer" onClick={() => select(l)}>
                      <td>
                        <button className="post-title" onClick={() => select(l)}>
                          <i className="or-tile">
                            <ChatText size={17} />
                          </i>
                          <span className="min-w-0">
                            <strong>@{l.commenterName || l.commenterId}</strong>
                            <span className="block or-truncate text-muted">
                              {l.commentText || t("(no text)")}
                            </span>
                          </span>
                        </button>
                      </td>
                      <td className="max-w-56 truncate">
                        {l.automation.name}
                        <small className="block text-muted">@{l.instagramAccount.username}</small>
                      </td>
                      <td className="max-w-36 truncate">{l.matchedKeyword || "—"}</td>
                      <td>
                        <StatusBadge status={l.status} />
                      </td>
                      <td>
                        {new Date(l.createdAt).toLocaleString(locale, {
                          month: "short",
                          day: "numeric",
                          year: "numeric",
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </td>
                      <td>
                        {l.errorMessage || l.publicReplyError ? (
                          <WarningCircle size={18} className="text-error" />
                        ) : (
                          <ArrowRight size={17} />
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="table-footer">
              <span>
                {data.pagination.total.toLocaleString(locale)} · {label(status)}
              </span>
              <Pagination page={page} change={setPage} total={data.pagination.totalPages} />
            </div>
          </>
        )}
      </section>
      {selected && <LogDetails log={selected} close={() => select(null)} />}
    </div>
  );
}
export default function LogsPage() {
  return (
    <Suspense>
      <LogList />
    </Suspense>
  );
}
